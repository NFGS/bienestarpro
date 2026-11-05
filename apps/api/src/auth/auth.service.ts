import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash, verify } from 'argon2';
import { eq, or } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DbService } from '../db/db.module';
import { users } from '../db/schema';
import { AccountLockedException } from './account-locked.exception';
import { getDummyPasswordHash } from './dummy-hash';
import {
  commitSuccessfulLogin,
  isLockActive,
  lockRetryAfterSeconds,
  registerFailedAttempt,
} from './login-attempts';
import { describeLoginIdentifier } from './login-identifier';
import type { LoginIdentifierDescription } from './login-identifier';
import {
  createOtpSecret,
  otpauthUrl,
  verifyOtpCode,
  verifyOtpCodeOnce,
} from './otp';
import type { OtpStepResult } from './otp';
import { personPasswordProblem } from './password-policy';
import type { AppRole } from './roles.constants';
import { TOTP_REQUIRED_ROLES } from './roles.constants';
import { SESSION_CONFIG } from './session-config';
import type { SessionConfig } from './session-config';
import { SessionsService } from './sessions.service';
import type { IssuedRefresh } from './sessions.service';
import { decryptSecret, encryptSecret } from './totp-crypto';

/**
 * Mensaje genérico: nunca revela si la cuenta existe ni si está bloqueada (SEG-19).
 * Lo reciben por igual el usuario inexistente, el inactivo, la contraseña errónea y la
 * cuenta bloqueada con contraseña errónea.
 */
const INVALID_CREDENTIALS = 'Credenciales inválidas';

type UserRow = typeof users.$inferSelect;

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: string;
  centerId: string | null;
}

/**
 * Respuesta de ingreso, renovación y cambio de contraseña (ADR-0021; contrato en
 * `packages/contracts`, `AuthSessionResponse`). El token de renovación NUNCA va en el cuerpo:
 * viaja en la cookie `httpOnly`.
 */
export interface SessionResponse {
  accessToken: string;
  /** Segundos de vida del token de acceso (JWT_ACCESS_TTL). */
  expiresIn: number;
  user: AuthenticatedUser;
  /** true cuando el rol exige TOTP y aún no está configurado (RF-05). */
  totpEnrollmentRequired: boolean;
  /** Contraseña temporal: la interfaz debe pedir el cambio antes de seguir (SEG-12). */
  mustChangePassword: boolean;
  /** Sesión abierta como «computador compartido». */
  sharedDevice: boolean;
  /** Inactividad tras la cual la interfaz cierra la sesión (solo en computador compartido). */
  idleTimeoutSeconds: number | null;
}

/** Nombre anterior de la respuesta de ingreso (se conserva para no romper importaciones). */
export type LoginResult = SessionResponse;

/** Sesión concedida: la respuesta y el token de renovación que el controlador pone en la cookie. */
export interface SessionGrant {
  session: SessionResponse;
  refresh: IssuedRefresh;
}

const SESSION_EXPIRED_MESSAGE = 'Tu sesión venció. Ingresa de nuevo.';

/** 401 de renovación: un solo mensaje para token ausente, vencido, revocado o reutilizado. */
export function sessionExpired(): UnauthorizedException {
  return new UnauthorizedException({
    statusCode: 401,
    error: 'Unauthorized',
    code: 'session_expired',
    message: SESSION_EXPIRED_MESSAGE,
  });
}

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    private readonly dbService: DbService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    private readonly sessions: SessionsService,
    @Inject(SESSION_CONFIG) private readonly sessionConfig: SessionConfig,
  ) {}

  /** Calcula el hash ficticio al arrancar: la primera petición con usuario inexistente no paga el doble. */
  async onModuleInit(): Promise<void> {
    await getDummyPasswordHash();
  }

  /**
   * CU-01 / RF-01 / RF-05. Cada intento ejecuta exactamente una verificación Argon2 (contra
   * el hash real o uno ficticio) para que el tiempo de respuesta no distinga los casos.
   */
  async login(
    identifier: string,
    password: string,
    totpCode?: string,
    options: { sharedDevice?: boolean } = {},
  ): Promise<SessionGrant> {
    const [user] = await this.dbService.identityDb
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, identifier.toLowerCase()),
          eq(users.document, identifier),
        ),
      )
      .limit(1);
    const identifierInfo = describeLoginIdentifier(identifier);

    const account = user && user.status === 'activo' ? user : undefined;
    const passwordMatches = await verifyPassword(
      account?.passwordHash ?? (await getDummyPasswordHash()),
      password,
    );

    if (!account) {
      await this.audit.record({
        action: 'login.failed',
        entity: 'session',
        actorEmail: user?.email ?? null,
        centerId: user?.centerId ?? null,
        detail: { ...identifierInfo, reason: 'usuario_no_encontrado_o_inactivo' },
      });
      throw invalidCredentials();
    }

    if (!passwordMatches) {
      const state = await registerFailedAttempt(this.dbService.identityDb, account.id);
      await this.recordFailure(account, identifierInfo, 'credenciales_invalidas', {
        bloqueada: isLockActive(state.lockedUntil),
      });
      throw invalidCredentials();
    }

    // Contraseña correcta: solo ahora se puede decir que la cuenta está bloqueada.
    if (isLockActive(account.lockedUntil)) {
      await this.rejectLockedAccount(account, identifierInfo, account.lockedUntil);
    }

    const totpRequired = TOTP_REQUIRED_ROLES.includes(account.role as AppRole);
    let totpVerified = !totpRequired;
    let totpStep: number | null = null;
    if (totpRequired && account.totpEnabledAt) {
      if (!totpCode) {
        throw new UnauthorizedException({
          message: 'Se requiere el código de verificación',
          code: 'totp_required',
        });
      }
      const otp = this.verifyTotpCode(
        account.totpSecret,
        totpCode,
        account.totpLastStep,
      );
      if (!otp.valid) {
        await this.rejectTotp(
          account,
          identifierInfo,
          otp.reused ? 'totp_reutilizado' : 'totp_invalido',
        );
      } else {
        totpVerified = true;
        totpStep = otp.timeStep;
      }
    }

    // Éxito completo (contraseña y, si el rol lo exige, TOTP): recién ahora se reinicia el
    // contador. Es condicional: no pisa un bloqueo concurrente ni acepta el mismo código dos veces.
    const committed = await commitSuccessfulLogin(
      this.dbService.identityDb,
      account.id,
      totpStep,
    );
    if (!committed) {
      const [fresh] = await this.dbService.identityDb
        .select({ lockedUntil: users.lockedUntil })
        .from(users)
        .where(eq(users.id, account.id))
        .limit(1);
      if (fresh && isLockActive(fresh.lockedUntil)) {
        await this.rejectLockedAccount(account, identifierInfo, fresh.lockedUntil);
      }
      if (totpStep === null) {
        // Sin TOTP de por medio, solo falla la escritura si la cuenta dejó de existir.
        throw invalidCredentials();
      }
      // Otra petición con el mismo código llegó primero: el código ya fue usado.
      await this.rejectTotp(account, identifierInfo, 'totp_reutilizado');
    }

    await this.audit.record({
      action: 'login.success',
      entity: 'session',
      actorId: account.id,
      actorEmail: account.email,
      centerId: account.centerId,
      detail: totpRequired ? { totp: totpVerified } : null,
    });

    // Familia nueva de tokens de renovación (ADR-0021 §4). Un rol con TOTP obligatorio que aún no
    // lo enroló recibe una familia con `totp_verified = false`: la renovación nunca lo eleva y
    // RequireTotpGuard le sigue cerrando las funciones administrativas.
    await this.sessions.purgeExpiredIfDue();
    const refresh = await this.sessions.openFamily({
      userId: account.id,
      totpVerified,
      sharedDevice: options.sharedDevice === true,
    });
    return { session: await this.toSession(account, totpVerified, refresh), refresh };
  }

  /**
   * ADR-0021 §5: renueva con el token de la cookie. Rol, centro y estado se leen de la base en la
   * misma transacción de la rotación; el claim `totp` sale de la familia (nunca se eleva).
   */
  async refresh(rawToken: string | undefined): Promise<SessionGrant> {
    const outcome = await this.sessions.rotate(rawToken);
    if (outcome.kind !== 'rotated') {
      throw sessionExpired();
    }
    return {
      session: await this.toSession(outcome.account, outcome.issued.totpVerified, outcome.issued),
      refresh: outcome.issued,
    };
  }

  /** ADR-0021 §6: cierre de sesión idempotente (sin cookie o con una ya revocada no hace nada). */
  async logout(rawToken: string | undefined): Promise<void> {
    await this.sessions.logout(rawToken);
  }

  /**
   * CU-44 / SEG-12: cambio de contraseña (también el obligatorio del primer ingreso). Verifica la
   * actual, aplica la política de contraseñas de personas, exige que la nueva sea distinta, revoca
   * TODAS las familias del usuario y abre una nueva para este dispositivo, en una sola
   * transacción. Los fallos de la clave actual cuentan para el bloqueo, como en el ingreso.
   */
  async changePassword(
    actor: AuthenticatedUser,
    currentPassword: string,
    newPassword: string,
    context: { totpVerified: boolean; currentRefreshToken?: string },
  ): Promise<SessionGrant> {
    const [account] = await this.dbService.identityDb
      .select()
      .from(users)
      .where(eq(users.id, actor.id))
      .limit(1);
    if (!account || account.status !== 'activo') {
      throw new UnauthorizedException('Token inválido o expirado');
    }
    if (isLockActive(account.lockedUntil)) {
      throw new AccountLockedException(lockRetryAfterSeconds(account.lockedUntil));
    }
    if (!(await verifyPassword(account.passwordHash, currentPassword))) {
      const state = await registerFailedAttempt(this.dbService.identityDb, account.id);
      await this.audit.record({
        action: 'user.password_change_failed',
        entity: 'user',
        entityId: account.id,
        actorId: account.id,
        actorEmail: account.email,
        centerId: account.centerId,
        detail: { reason: 'clave_actual_incorrecta', bloqueada: isLockActive(state.lockedUntil) },
      });
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        code: 'current_password_invalid',
        message: 'La contraseña actual no es correcta.',
      });
    }
    const policyProblem = personPasswordProblem(newPassword, account);
    if (policyProblem !== undefined) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        code: 'password_policy',
        message: policyProblem,
      });
    }
    if (newPassword === currentPassword) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        code: 'password_reused',
        message: 'La nueva contraseña debe ser distinta de la actual.',
      });
    }

    const passwordHash = await hash(newPassword);
    const wasTemporary = account.mustChangePassword;
    const { updated, refresh } = await this.sessions.runInScope(async (tx) => {
      const current = await this.sessions.activeFamily(context.currentRefreshToken, tx);
      const [row] = await tx
        .update(users)
        .set({
          passwordHash,
          mustChangePassword: false,
          passwordChangedAt: this.sessions.now(),
          failedAttempts: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, account.id))
        .returning();
      const revoked = await this.sessions.revokeAllForUserIn(tx, account.id, 'password_changed');
      // La familia nueva hereda el máximo absoluto de la actual: cambiar la contraseña no
      // prolonga la verificación del segundo factor. El claim `totp` nunca se eleva.
      const issued = await this.sessions.openFamily(
        {
          userId: account.id,
          totpVerified: context.totpVerified && (current?.totpVerified ?? true),
          sharedDevice: current?.sharedDevice ?? false,
          ...(current ? { absoluteExpiresAt: current.absoluteExpiresAt } : {}),
        },
        tx,
      );
      await this.audit.recordIn(tx, {
        action: 'user.password_changed',
        entity: 'user',
        entityId: account.id,
        actorId: account.id,
        actorEmail: account.email,
        centerId: account.centerId,
        detail: { temporal: wasTemporary, sesionesRevocadas: revoked },
      });
      return { updated: row, refresh: issued };
    });
    return {
      session: await this.toSession(updated, refresh.totpVerified, refresh),
      refresh,
    };
  }

  /** Firma el acceso y arma la respuesta con el estado de la cuenta leído de la base. */
  private async toSession(
    account: UserRow,
    totpVerified: boolean,
    refresh: IssuedRefresh,
  ): Promise<SessionResponse> {
    const accessToken = await this.jwt.signAsync({
      sub: account.id,
      role: account.role,
      centerId: account.centerId,
      totp: totpVerified,
    });
    const totpRequired = TOTP_REQUIRED_ROLES.includes(account.role as AppRole);
    return {
      accessToken,
      expiresIn: this.sessionConfig.accessTtlSeconds,
      user: {
        id: account.id,
        name: account.name,
        email: account.email,
        role: account.role,
        centerId: account.centerId,
      },
      totpEnrollmentRequired: totpRequired && !account.totpEnabledAt,
      mustChangePassword: account.mustChangePassword,
      sharedDevice: refresh.sharedDevice,
      idleTimeoutSeconds: refresh.sharedDevice
        ? this.sessionConfig.sharedDeviceIdleTtlSeconds
        : null,
    };
  }

  /** Audita un ingreso fallido sin guardar el identificador tecleado (solo tipo y HMAC). */
  private async recordFailure(
    account: UserRow,
    identifierInfo: LoginIdentifierDescription,
    reason: string,
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    await this.audit.record({
      action: 'login.failed',
      entity: 'session',
      actorId: account.id,
      actorEmail: account.email,
      centerId: account.centerId,
      detail: { ...identifierInfo, reason, ...extra },
    });
  }

  /** Fallo de TOTP: cuenta para el bloqueo igual que una contraseña errónea. */
  private async rejectTotp(
    account: UserRow,
    identifierInfo: LoginIdentifierDescription,
    reason: 'totp_invalido' | 'totp_reutilizado',
  ): Promise<never> {
    const state = await registerFailedAttempt(this.dbService.identityDb, account.id);
    await this.recordFailure(account, identifierInfo, reason, {
      bloqueada: isLockActive(state.lockedUntil),
    });
    throw new UnauthorizedException({
      message: 'Código de verificación inválido',
      code: 'totp_invalid',
    });
  }

  private async rejectLockedAccount(
    account: UserRow,
    identifierInfo: LoginIdentifierDescription,
    lockedUntil: Date,
  ): Promise<never> {
    await this.audit.record({
      action: 'login.locked',
      entity: 'session',
      actorId: account.id,
      actorEmail: account.email,
      centerId: account.centerId,
      detail: { ...identifierInfo },
    });
    throw new AccountLockedException(lockRetryAfterSeconds(lockedUntil));
  }

  /** CU-05 / RF-05: inicia el enrolamiento del segundo factor (secreto pendiente). */
  async startTotpEnrollment(
    actor: AuthenticatedUser,
  ): Promise<{ otpauthUrl: string; secret: string }> {
    const [row] = await this.dbService.identityDb
      .select()
      .from(users)
      .where(eq(users.id, actor.id))
      .limit(1);
    if (!row || row.status !== 'activo') {
      throw new UnauthorizedException('Usuario no disponible');
    }
    if (row.totpEnabledAt) {
      throw new ConflictException('El segundo factor ya está configurado');
    }
    const secret = createOtpSecret();
    await this.dbService.identityDb
      .update(users)
      .set({ totpSecret: encryptSecret(secret) })
      .where(eq(users.id, actor.id));
    await this.audit.record({
      action: 'totp.enrollment_started',
      entity: 'user',
      entityId: actor.id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId: actor.centerId,
    });
    return {
      otpauthUrl: otpauthUrl(actor.email, secret),
      secret,
    };
  }

  /** CU-05 / RF-05: activa el segundo factor verificando un código real. */
  async activateTotp(actor: AuthenticatedUser, code: string): Promise<{ ok: true }> {
    const [row] = await this.dbService.identityDb
      .select()
      .from(users)
      .where(eq(users.id, actor.id))
      .limit(1);
    if (!row?.totpSecret) {
      throw new BadRequestException(
        'Primero inicia el enrolamiento del segundo factor',
      );
    }
    if (row.totpEnabledAt) {
      throw new ConflictException('El segundo factor ya está activo');
    }
    const secret = decryptSecret(row.totpSecret);
    if (!verifyOtpCode(code, secret)) {
      throw new UnauthorizedException('Código de verificación inválido');
    }
    await this.dbService.identityDb
      .update(users)
      .set({ totpEnabledAt: new Date() })
      .where(eq(users.id, actor.id));
    await this.audit.record({
      action: 'totp.activated',
      entity: 'user',
      entityId: actor.id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId: actor.centerId,
    });
    return { ok: true };
  }

  private verifyTotpCode(
    encrypted: string | null,
    code: string,
    lastAcceptedStep: number | null,
  ): OtpStepResult {
    if (!encrypted) {
      return { valid: false, reused: false };
    }
    try {
      return verifyOtpCodeOnce(code, decryptSecret(encrypted), lastAcceptedStep);
    } catch {
      return { valid: false, reused: false };
    }
  }

  async findById(id: string): Promise<AuthenticatedUser | null> {
    const [user] = await this.dbService.identityDb
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!user || user.status !== 'activo') {
      return null;
    }
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      centerId: user.centerId,
    };
  }
}

function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException(INVALID_CREDENTIALS);
}

/** Una clave guardada con formato inválido cuenta como contraseña errónea, no como error interno. */
async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await verify(hash, password);
  } catch {
    return false;
  }
}
