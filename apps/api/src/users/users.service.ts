import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'argon2';
import { randomBytes } from 'node:crypto';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import { SessionsService } from '../auth/sessions.service';
import { CenterModulesService } from '../center-modules/center-modules.service';
import { modulesRequiredForRole } from '../center-modules/role-module-requirements';
import { isUniqueViolation } from '../db/db-errors';
import { DbService } from '../db/db.module';
import { centers, learners, users } from '../db/schema';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

export interface PublicUser {
  id: string;
  centerId: string | null;
  document: string;
  email: string;
  name: string;
  role: string;
  status: string;
  createdAt: Date;
}

function toPublic(row: typeof users.$inferSelect): PublicUser {
  return {
    id: row.id,
    centerId: row.centerId,
    document: row.document,
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt,
  };
}

/** CU-02 / RF-02: gestión de usuarios y roles (ámbito por centro). */
@Injectable()
export class UsersService {
  constructor(
    private readonly dbService: DbService,
    private readonly audit: AuditService,
    private readonly modules: CenterModulesService,
    private readonly sessions: SessionsService,
  ) {}

  /**
   * Roles ligados a módulos (ADR-0019, regla 7): `cafeteria` exige `snacks` activo en el centro del
   * usuario y `porteria`, `snacks` o `equipment`. Solo se aplica al ASIGNAR el rol; apagar el módulo
   * después no retira roles ya asignados. 409 con `code: 'ROLE_REQUIRES_MODULE'` y los módulos que
   * lo habilitarían (`modules`), para que la interfaz pueda ofrecer ir a «Centros».
   */
  private async assertRoleAllowedInCenter(role: string, centerId: string | null): Promise<void> {
    const required = modulesRequiredForRole(role);
    if (required === undefined) {
      return;
    }
    if (centerId !== null) {
      const states = await this.modules.getStates(centerId);
      if (required.some((key) => states[key]?.enabled === true)) {
        return;
      }
    }
    const names = required.map((key) => `«${this.modules.moduleName(key)}»`).join(' o ');
    const reason =
      centerId === null
        ? 'la cuenta no pertenece a ningún centro'
        : required.length === 1
          ? `el módulo ${names} no está activo en este centro`
          : `ninguno de los módulos que lo usan está activo en este centro (${names})`;
    throw new ConflictException({
      statusCode: 409,
      code: 'ROLE_REQUIRES_MODULE',
      role,
      modules: required,
      message: `No se puede asignar el rol «${role}» porque ${reason}. Actívalo primero en «Centros».`,
    });
  }

  /**
   * `users` tiene RLS por centro; la administración regional usa la conexión de identidad.
   * El superadmin es regional; cualquier otro rol necesita un centro asignado y solo opera
   * sobre él. Sin centro se rechaza (antes quedaba sin filtro o con `centerId` nulo).
   */
  private requireCenter(actor: AuthenticatedUser): string {
    if (!actor.centerId) {
      throw new ForbiddenException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }

  async list(
    actor: AuthenticatedUser,
    query: { limit?: number; offset?: number } = {},
  ): Promise<PublicUser[]> {
    const limit = Math.min(100, Math.max(1, query.limit ?? 100));
    const offset = Math.max(0, query.offset ?? 0);
    const rows =
      actor.role === 'superadmin'
        ? await this.dbService.identityDb.select().from(users).orderBy(asc(users.name)).limit(limit).offset(offset)
        : await this.dbService.identityDb
            .select()
            .from(users)
            .where(eq(users.centerId, this.requireCenter(actor)))
            .orderBy(asc(users.name))
            .limit(limit)
            .offset(offset);
    return rows.map(toPublic);
  }

  async create(
    dto: CreateUserDto,
    actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    if (actor.role !== 'superadmin' && dto.role === 'superadmin') {
      throw new ForbiddenException(
        'Solo un superadmin puede asignar el rol superadmin',
      );
    }
    const centerId =
      actor.role === 'superadmin'
        ? (dto.centerId ?? actor.centerId)
        : this.requireCenter(actor);
    if (!centerId && dto.role !== 'superadmin') {
      throw new BadRequestException('Indica el centro del usuario');
    }
    if (centerId && actor.role === 'superadmin') {
      const [center] = await this.dbService.identityDb
        .select({ id: centers.id })
        .from(centers)
        .where(eq(centers.id, centerId))
        .limit(1);
      if (!center) {
        throw new BadRequestException('El centro indicado no existe');
      }
    }

    await this.assertRoleAllowedInCenter(dto.role, centerId ?? null);

    const passwordHash = await hash(dto.password);
    const values = {
      centerId,
      document: dto.document,
      email: dto.email.toLowerCase(),
      name: dto.name,
      passwordHash,
      role: dto.role,
      // La clave la eligió quien administra: es temporal y se cambia en el primer ingreso (SEG-12).
      mustChangePassword: true,
    };
    try {
      // Con centro, la cuenta y su vínculo con el aprendiz se escriben juntos (D1b, hallazgo L4):
      // el aprendiz del centro con ese correo que aún no tiene cuenta queda vinculado a esta. El
      // correo del aprendiz es único por centro, así que es a lo sumo uno; RLS limita el UPDATE al
      // centro. Sin centro (superadmin regional) no hay aprendiz que vincular.
      const { created, linkedLearners } = centerId
        ? await this.dbService.identityDb.transaction(async (tx) => {
            await tx.execute(sql`select set_config('app.centro_id', ${centerId}, true)`);
            const db = tx as unknown as Parameters<Parameters<typeof this.dbService.withTenant>[1]>[0];
            const [row] = await db.insert(users).values(values).returning();
            const linked = await db
              .update(learners)
              .set({ userId: row.id })
              .where(and(eq(learners.email, row.email), isNull(learners.userId)))
              .returning({ id: learners.id });
            return { created: row, linkedLearners: linked.length };
          })
        : {
            created: (await this.dbService.identityDb.insert(users).values(values).returning())[0],
            linkedLearners: 0,
          };

      await this.audit.record({
        action: 'user.created',
        entity: 'user',
        entityId: created.id,
        actorId: actor.id,
        actorEmail: actor.email,
        centerId: created.centerId,
        detail: { role: created.role, linkedLearner: linkedLearners > 0 },
      });
      return toPublic(created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Ya existe un usuario con ese documento o correo',
        );
      }
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    const [target] = await this.dbService.identityDb
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!target) {
      throw new NotFoundException('Usuario no encontrado');
    }
    if (target.id === actor.id) {
      throw new BadRequestException(
        'No puedes modificar tu propio rol o estado',
      );
    }
    if (actor.role !== 'superadmin') {
      const centerId = this.requireCenter(actor);
      // Un superadmin (regional) solo lo administra otro superadmin: coordinación no puede
      // desactivarlo ni degradarlo aunque comparta centro con él (SEG-15).
      if (target.role === 'superadmin') {
        throw new ForbiddenException(
          'Solo un superadmin puede administrar a otro superadmin',
        );
      }
      if (target.centerId !== centerId) {
        throw new ForbiddenException(
          'No puedes administrar usuarios de otro centro',
        );
      }
      if (dto.role === 'superadmin') {
        throw new ForbiddenException(
          'Solo un superadmin puede asignar el rol superadmin',
        );
      }
    }

    // Solo cuando el rol CAMBIA: quien ya lo tiene lo conserva aunque el módulo se haya apagado.
    if (dto.role !== undefined && dto.role !== target.role) {
      await this.assertRoleAllowedInCenter(dto.role, target.centerId);
    }

    const changes: Partial<typeof users.$inferInsert> = {};
    if (dto.name !== undefined) {
      changes.name = dto.name;
    }
    if (dto.role !== undefined) {
      changes.role = dto.role;
    }
    if (dto.status !== undefined) {
      changes.status = dto.status;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No hay cambios por aplicar');
    }

    // Desactivar corta también la renovación (ADR-0021 §7): la cuenta y sus sesiones cambian en la
    // misma transacción. El token de acceso ya emitido deja de servir de inmediato, porque
    // JwtAuthGuard revisa el estado en cada petición.
    const disabling = dto.status === 'inactivo' && target.status !== 'inactivo';
    const { updated, sessionsRevoked } = await this.sessions.runInScope(async (tx) => {
      const [row] = await tx.update(users).set(changes).where(eq(users.id, id)).returning();
      const revoked = disabling
        ? await this.sessions.revokeAllForUserIn(tx, id, 'account_disabled')
        : 0;
      return { updated: row, sessionsRevoked: revoked };
    });

    await this.audit.record({
      action: 'user.updated',
      entity: 'user',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId: updated.centerId,
      detail: disabling ? { changes: dto, sesionesRevocadas: sessionsRevoked } : { changes: dto },
    });
    return toPublic(updated);
  }

  /**
   * CU-45 / ADR-0021 §10: reinicio del segundo factor (solo superadmin, con motivo). Borra el
   * secreto, revoca todas las sesiones del usuario y lo audita en la misma transacción; en el
   * siguiente ingreso la persona enrola de nuevo. El superadmin es regional: puede hacerlo en
   * cualquier centro (el controlador ya restringe el rol).
   */
  /**
   * SEG-12: un superadmin genera una clave temporal para otra cuenta. Se muestra una sola vez,
   * se marca el cambio obligatorio y se revocan todas las sesiones.
   */
  async resetPassword(
    id: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<{ userId: string; temporaryPassword: string; sessionsRevoked: number }> {
    if (actor.role !== 'superadmin') {
      throw new ForbiddenException('Solo un superadmin puede resetear contraseñas');
    }
    if (id === actor.id) {
      throw new BadRequestException('No puedes resetear tu propia contraseña por esta vía');
    }
    const [target] = await this.dbService.identityDb
      .select({ id: users.id, centerId: users.centerId, email: users.email })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!target) {
      throw new NotFoundException('Usuario no encontrado');
    }
    const temporaryPassword = `Bp-${randomBytes(12).toString('base64url')}`;
    const passwordHash = await hash(temporaryPassword);
    const sessionsRevoked = await this.sessions.runInScope(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash, mustChangePassword: true })
        .where(eq(users.id, id));
      const revoked = await this.sessions.revokeAllForUserIn(tx, id, 'password_reset');
      await this.audit.recordIn(tx, {
        action: 'user.password_reset_admin',
        entity: 'user',
        entityId: id,
        actorId: actor.id,
        actorEmail: actor.email,
        centerId: target.centerId,
        detail: { motivo: reason.trim(), sesionesRevocadas: revoked },
      });
      return revoked;
    });
    return { userId: id, temporaryPassword, sessionsRevoked };
  }

  async resetTotp(
    id: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<{ userId: string; totpReset: true; sessionsRevoked: number }> {
    if (actor.role !== 'superadmin') {
      throw new ForbiddenException('Solo un superadmin puede reiniciar el segundo factor');
    }
    if (id === actor.id) {
      throw new BadRequestException('No puedes reiniciar tu propio segundo factor');
    }
    const [target] = await this.dbService.identityDb
      .select({ id: users.id, centerId: users.centerId, email: users.email })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!target) {
      throw new NotFoundException('Usuario no encontrado');
    }
    const sessionsRevoked = await this.sessions.runInScope(async (tx) => {
      await tx
        .update(users)
        .set({ totpSecret: null, totpEnabledAt: null, totpLastStep: null })
        .where(eq(users.id, id));
      const revoked = await this.sessions.revokeAllForUserIn(tx, id, 'totp_reset');
      await this.audit.recordIn(tx, {
        action: 'user.totp_reset',
        entity: 'user',
        entityId: id,
        actorId: actor.id,
        actorEmail: actor.email,
        centerId: target.centerId,
        detail: { motivo: reason.trim(), sesionesRevocadas: revoked },
      });
      return revoked;
    });
    return { userId: id, totpReset: true, sessionsRevoked };
  }
}
