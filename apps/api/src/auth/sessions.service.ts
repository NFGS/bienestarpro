/**
 * Familias de tokens de renovación (ADR-0021, servidor §1-§7 y §12). ÚNICO punto del código que lee
 * o escribe `refresh_tokens`: cada operación corre en una transacción con
 * `app.auth_scope = 'sessions'`, sin el cual la política RLS de la tabla no deja ver ni escribir
 * nada (migración 0027). Nunca registra tokens ni hashes en la auditoría ni en los logs.
 *
 * Rotación atómica (como el contador de SEG-04): un UPDATE condicional marca el token como rotado
 * solo si sigue vigente; si dos renovaciones llegan a la vez con el mismo token, PostgreSQL serializa
 * los UPDATE sobre la fila, una gana y la otra encuentra el token ya rotado: eso es una
 * reutilización y revoca la familia entera (RFC 9700 §4.14), también el sucesor recién emitido.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DbService, type Database } from '../db/db.module';
import { refreshTokens, users } from '../db/schema';
import { serializeError } from '../logging/sanitize';
import {
  generateRefreshToken,
  hashRefreshToken,
  isWellFormedRefreshToken,
} from './refresh-cookie';
import {
  REFRESH_ROW_RETENTION_DAYS,
  SESSION_CLOCK,
  SESSION_CONFIG,
} from './session-config';
import type { SessionClock, SessionConfig } from './session-config';

export type RevocationReason =
  | 'logout'
  | 'reuse_detected'
  | 'password_changed'
  | 'password_reset'
  | 'account_disabled'
  | 'totp_reset';

type UserRow = typeof users.$inferSelect;

/** Token recién emitido. `token` solo existe en memoria y en la cookie de la respuesta. */
export interface IssuedRefresh {
  token: string;
  familyId: string;
  expiresAt: Date;
  absoluteExpiresAt: Date;
  totpVerified: boolean;
  sharedDevice: boolean;
  /** Vida restante para `Max-Age`; `null` = cookie de sesión (computador compartido). */
  maxAgeSeconds: number | null;
}

export type RotationOutcome =
  | { kind: 'rotated'; account: UserRow; issued: IssuedRefresh }
  | { kind: 'reuse'; userId: string; familyId: string }
  | { kind: 'invalid'; reason: 'unknown' | 'expired' | 'revoked' | 'account_disabled' };

/** Familia vigente a la que pertenece un token (para abrir la siguiente al cambiar la contraseña). */
export interface ActiveFamily {
  familyId: string;
  sharedDevice: boolean;
  totpVerified: boolean;
  absoluteExpiresAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** La purga corre a lo sumo una vez por hora y por proceso (se dispara al iniciar sesión). */
const PURGE_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);
  private lastPurgeAt: number | null = null;

  constructor(
    private readonly dbService: DbService,
    private readonly audit: AuditService,
    @Inject(SESSION_CONFIG) private readonly config: SessionConfig,
    @Inject(SESSION_CLOCK) private readonly clock: SessionClock,
  ) {}

  /**
   * Transacción con el ajuste que exige la política RLS de `refresh_tokens`. Quien necesite
   * cambiar `users` y revocar sesiones de forma atómica (desactivar una cuenta, reiniciar su
   * TOTP) hace las dos cosas dentro de `fn`.
   */
  runInScope<T>(fn: (tx: Database) => Promise<T>): Promise<T> {
    return this.dbService.identityDb.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.auth_scope', 'sessions', true)`);
      return fn(tx as unknown as Database);
    });
  }

  now(): Date {
    return this.clock.now();
  }

  /** Abre una familia nueva (ingreso o cambio de contraseña). `tx` debe venir de `runInScope`. */
  async openFamily(
    input: {
      userId: string;
      totpVerified: boolean;
      sharedDevice: boolean;
      /** Por defecto, ahora + REFRESH_ABSOLUTE_TTL. */
      absoluteExpiresAt?: Date;
    },
    tx?: Database,
  ): Promise<IssuedRefresh> {
    const now = this.clock.now();
    const absoluteExpiresAt =
      input.absoluteExpiresAt ?? new Date(now.getTime() + this.config.absoluteTtlSeconds * 1000);
    const write = (db: Database) =>
      this.insertToken(
        db,
        {
          userId: input.userId,
          familyId: randomUUID(),
          totpVerified: input.totpVerified,
          sharedDevice: input.sharedDevice,
          absoluteExpiresAt,
        },
        now,
      );
    return tx === undefined ? this.runInScope(write) : write(tx);
  }

  /**
   * Renueva: marca el token presentado como rotado y emite su sucesor en la misma transacción.
   * Lee la cuenta en esa misma transacción: una cuenta inactiva no renueva (y su familia cae).
   */
  async rotate(rawToken: string | undefined): Promise<RotationOutcome> {
    if (!isWellFormedRefreshToken(rawToken)) {
      return { kind: 'invalid', reason: 'unknown' };
    }
    const tokenHash = hashRefreshToken(rawToken);
    const now = this.clock.now();
    return this.runInScope(async (tx) => {
      const [current] = await tx
        .update(refreshTokens)
        .set({ rotatedAt: now })
        .where(
          and(
            eq(refreshTokens.tokenHash, tokenHash),
            isNull(refreshTokens.rotatedAt),
            isNull(refreshTokens.revokedAt),
            gt(refreshTokens.expiresAt, now),
            gt(refreshTokens.absoluteExpiresAt, now),
          ),
        )
        .returning();
      if (!current) {
        return this.classifyRejected(tx, tokenHash, now);
      }
      const [account] = await tx
        .select()
        .from(users)
        .where(eq(users.id, current.userId))
        .limit(1);
      if (!account || account.status !== 'activo') {
        await this.revokeFamilyIn(tx, current.familyId, 'account_disabled', now);
        return { kind: 'invalid', reason: 'account_disabled' };
      }
      const issued = await this.insertToken(
        tx,
        {
          userId: current.userId,
          familyId: current.familyId,
          totpVerified: current.totpVerified,
          sharedDevice: current.sharedDevice,
          absoluteExpiresAt: current.absoluteExpiresAt,
        },
        now,
      );
      return { kind: 'rotated', account, issued };
    });
  }

  /** Cierre de sesión: revoca la familia del token (idempotente) y lo audita si revocó algo. */
  async logout(rawToken: string | undefined): Promise<{ userId: string; familyId: string } | null> {
    if (!isWellFormedRefreshToken(rawToken)) {
      return null;
    }
    const tokenHash = hashRefreshToken(rawToken);
    const now = this.clock.now();
    return this.runInScope(async (tx) => {
      const [row] = await tx
        .select({ userId: refreshTokens.userId, familyId: refreshTokens.familyId })
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash))
        .limit(1);
      if (!row) {
        return null;
      }
      const revoked = await this.revokeFamilyIn(tx, row.familyId, 'logout', now);
      if (revoked > 0) {
        const owner = await this.ownerOf(tx, row.userId);
        await this.audit.recordIn(tx, {
          action: 'session.logout',
          entity: 'session',
          entityId: row.familyId,
          actorId: row.userId,
          actorEmail: owner?.email ?? null,
          centerId: owner?.centerId ?? null,
        });
      }
      return row;
    });
  }

  /** Familia vigente del token (sin rotarlo), o `null` si no hay ninguna. */
  async activeFamily(rawToken: string | undefined, tx: Database): Promise<ActiveFamily | null> {
    if (!isWellFormedRefreshToken(rawToken)) {
      return null;
    }
    const now = this.clock.now();
    const [row] = await tx
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, hashRefreshToken(rawToken)),
          isNull(refreshTokens.rotatedAt),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, now),
        ),
      )
      .limit(1);
    return row
      ? {
          familyId: row.familyId,
          sharedDevice: row.sharedDevice,
          totpVerified: row.totpVerified,
          absoluteExpiresAt: row.absoluteExpiresAt,
        }
      : null;
  }

  /**
   * Revoca TODAS las familias vigentes del usuario (cambio de contraseña, cuenta desactivada,
   * reinicio del TOTP). Devuelve cuántas familias cayeron; la auditoría la escribe quien llama,
   * con el motivo y el actor de la operación.
   */
  async revokeAllForUserIn(tx: Database, userId: string, reason: RevocationReason): Promise<number> {
    const rows = await tx
      .update(refreshTokens)
      .set({ revokedAt: this.clock.now(), revokedReason: reason })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)))
      .returning({ familyId: refreshTokens.familyId });
    return new Set(rows.map((row) => row.familyId)).size;
  }

  /** Borra las filas cuyo máximo absoluto pasó hace más de 30 días. Devuelve cuántas borró. */
  async purgeExpired(now: Date = this.clock.now()): Promise<number> {
    const cutoff = new Date(now.getTime() - REFRESH_ROW_RETENTION_DAYS * DAY_MS);
    const deleted = await this.runInScope((tx) =>
      tx
        .delete(refreshTokens)
        .where(lt(refreshTokens.absoluteExpiresAt, cutoff))
        .returning({ id: refreshTokens.id }),
    );
    return deleted.length;
  }

  /** Purga oportunista (al iniciar sesión), a lo sumo una vez por hora; un fallo no impide ingresar. */
  async purgeExpiredIfDue(): Promise<void> {
    const now = this.clock.now();
    if (this.lastPurgeAt !== null && now.getTime() - this.lastPurgeAt < PURGE_INTERVAL_MS) {
      return;
    }
    this.lastPurgeAt = now.getTime();
    try {
      const deleted = await this.purgeExpired(now);
      if (deleted > 0) {
        this.logger.log(`Purga de sesiones vencidas: ${deleted} fila(s) borrada(s).`);
      }
    } catch (error) {
      this.logger.warn(
        `No se pudo purgar las sesiones vencidas: ${serializeError(error).message}`,
      );
    }
  }

  private idleWindowMs(sharedDevice: boolean): number {
    return (
      (sharedDevice ? this.config.sharedDeviceIdleTtlSeconds : this.config.idleTtlSeconds) * 1000
    );
  }

  private async insertToken(
    tx: Database,
    family: {
      userId: string;
      familyId: string;
      totpVerified: boolean;
      sharedDevice: boolean;
      absoluteExpiresAt: Date;
    },
    now: Date,
  ): Promise<IssuedRefresh> {
    const expiresAt = new Date(
      Math.min(now.getTime() + this.idleWindowMs(family.sharedDevice), family.absoluteExpiresAt.getTime()),
    );
    const token = generateRefreshToken();
    await tx.insert(refreshTokens).values({
      userId: family.userId,
      familyId: family.familyId,
      tokenHash: hashRefreshToken(token),
      totpVerified: family.totpVerified,
      sharedDevice: family.sharedDevice,
      createdAt: now,
      expiresAt,
      absoluteExpiresAt: family.absoluteExpiresAt,
    });
    return {
      token,
      familyId: family.familyId,
      expiresAt,
      absoluteExpiresAt: family.absoluteExpiresAt,
      totpVerified: family.totpVerified,
      sharedDevice: family.sharedDevice,
      maxAgeSeconds: family.sharedDevice
        ? null
        : Math.floor((expiresAt.getTime() - now.getTime()) / 1000),
    };
  }

  /** El UPDATE no rotó nada: token desconocido, vencido, revocado o YA ROTADO (reutilización). */
  private async classifyRejected(
    tx: Database,
    tokenHash: string,
    now: Date,
  ): Promise<RotationOutcome> {
    const [row] = await tx
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);
    if (!row) {
      return { kind: 'invalid', reason: 'unknown' };
    }
    if (row.rotatedAt !== null) {
      const revoked = await this.revokeFamilyIn(tx, row.familyId, 'reuse_detected', now);
      const owner = await this.ownerOf(tx, row.userId);
      await this.audit.recordIn(tx, {
        action: 'session.reuse_detected',
        entity: 'session',
        entityId: row.familyId,
        actorId: row.userId,
        actorEmail: owner?.email ?? null,
        centerId: owner?.centerId ?? null,
        detail: { tokensRevoked: revoked },
      });
      this.logger.warn(
        `Reutilización de un token de renovación ya rotado: se revocó la familia ${row.familyId}.`,
      );
      return { kind: 'reuse', userId: row.userId, familyId: row.familyId };
    }
    if (row.revokedAt !== null) {
      // Revocar es siempre por familia: la familia entera ya está revocada.
      return { kind: 'invalid', reason: 'revoked' };
    }
    return { kind: 'invalid', reason: 'expired' };
  }

  private async revokeFamilyIn(
    tx: Database,
    familyId: string,
    reason: RevocationReason,
    now: Date,
  ): Promise<number> {
    const rows = await tx
      .update(refreshTokens)
      .set({ revokedAt: now, revokedReason: reason })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return rows.length;
  }

  private async ownerOf(
    tx: Database,
    userId: string,
  ): Promise<{ email: string; centerId: string | null } | undefined> {
    const [owner] = await tx
      .select({ email: users.email, centerId: users.centerId })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return owner;
  }
}
