import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { and, count, desc, eq, gte, lte } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DbService, type Database } from '../db/db.module';
import { auditLog } from '../db/schema';
import { serializeError } from '../logging/sanitize';

export interface AuditEntry {
  action: string;
  centerId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  entity?: string | null;
  entityId?: string | null;
  detail?: Record<string, unknown> | null;
}

/** Filtros que puede enviar quien consulta; el alcance por centro lo fija el actor, no el cliente. */
export interface AuditFilters {
  action?: string;
  actorId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

function toRow(entry: AuditEntry): typeof auditLog.$inferInsert {
  return {
    action: entry.action,
    centerId: entry.centerId ?? null,
    actorId: entry.actorId ?? null,
    actorEmail: entry.actorEmail ?? null,
    entity: entry.entity ?? null,
    entityId: entry.entityId ?? null,
    detail: entry.detail ?? null,
  };
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly dbService: DbService) {}

  /**
   * Registra una acción crítica. Nunca interrumpe la operación de negocio:
   * si la bitácora falla, se reporta en el registro de eventos y se continúa (RF-04).
   * Para accesos a datos sensibles que NO deben ocurrir sin rastro usar `recordIn`.
   */
  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.dbService.identityDb.insert(auditLog).values(toRow(entry));
    } catch (error) {
      // El mensaje y la pila no incluyen los parámetros de la consulta (logging/sanitize.ts).
      this.logger.error(
        `No se pudo registrar la auditoría (${entry.action}).`,
        serializeError(error).stack,
      );
    }
  }

  /**
   * Registra dentro de la MISMA transacción del llamador (`withTenant`), SEG-09 / L9.
   * A diferencia de `record`, si no se puede escribir lanza una excepción: la transacción
   * se revierte y la operación (p. ej. la lectura de contactos de emergencia) no devuelve
   * nada. Úsala solo con el `db` que recibe el callback de `withTenant`.
   */
  async recordIn(db: Database, entry: AuditEntry): Promise<void> {
    try {
      await db.insert(auditLog).values(toRow(entry));
    } catch (error) {
      this.logger.error(
        `No se pudo registrar la auditoría dentro de la transacción (${entry.action}).`,
        serializeError(error).stack,
      );
      throw new InternalServerErrorException(
        'No se pudo registrar la auditoría del acceso: por seguridad la operación se canceló.',
      );
    }
  }

  /**
   * Consulta de la bitácora (RF-04). El alcance sale del actor, nunca del cliente:
   * el superadmin ve todos los centros; cualquier otro rol ve solo su centro y, si no
   * tiene uno asignado, la consulta se rechaza (SEG-15, antes quedaba sin filtro).
   */
  async list(
    actor: AuthenticatedUser,
    filters: AuditFilters,
  ): Promise<{
    items: (typeof auditLog.$inferSelect)[];
    total: number;
  }> {
    const scopeCenterId = this.scopeCenterId(actor);
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 25));

    const conditions: SQL[] = [];
    if (scopeCenterId) {
      conditions.push(eq(auditLog.centerId, scopeCenterId));
    }
    if (filters.action) {
      conditions.push(eq(auditLog.action, filters.action));
    }
    if (filters.actorId) {
      conditions.push(eq(auditLog.actorId, filters.actorId));
    }
    if (filters.from) {
      conditions.push(gte(auditLog.createdAt, new Date(filters.from)));
    }
    if (filters.to) {
      conditions.push(lte(auditLog.createdAt, new Date(filters.to)));
    }
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const run = async (db: Database) => {
      const [items, [totalRow]] = await Promise.all([
        db
          .select()
          .from(auditLog)
          .where(where)
          .orderBy(desc(auditLog.createdAt))
          .limit(limit)
          .offset((page - 1) * limit),
        db.select({ value: count() }).from(auditLog).where(where),
      ]);
      return { items, total: totalRow?.value ?? 0 };
    };
    return scopeCenterId
      ? this.dbService.withTenant(scopeCenterId, run)
      : run(this.dbService.identityDb);
  }

  /** `undefined` = sin límite de centro (solo superadmin). */
  private scopeCenterId(actor: AuthenticatedUser): string | undefined {
    if (actor.role === 'superadmin') {
      return undefined;
    }
    if (!actor.centerId) {
      throw new ForbiddenException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }
}
