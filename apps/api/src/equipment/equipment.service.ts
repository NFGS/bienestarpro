import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import { isUniqueViolation } from '../db/db-errors';
import { pageOf, type PaginationQueryDto } from '../common/pagination.dto';
import { DbService } from '../db/db.module';
import {
  equipment as equipmentTable,
  equipmentLoans,
  equipmentVisits,
  visitors,
} from '../db/schema';
import type {
  ChangeEquipmentOwnerDto,
  CreateEquipmentDto,
  CreateKioskEntryDto,
  CreateKioskExitDto,
  CreateLoanDto,
  UpdateEquipmentStatusDto,
  UpsertVisitorDto,
} from './dto/equipment.dto';

/**
 * M3 — Control de equipos portátiles (portería). Inventario y préstamos con una sola salida
 * activa por equipo; todas las operaciones quedan auditadas y aisladas por centro con RLS.
 */
@Injectable()
export class EquipmentService {
  constructor(
    private readonly dbService: DbService,
    private readonly audit: AuditService,
  ) {}

  private tenant(actor: AuthenticatedUser): string {
    if (!actor.centerId) {
      throw new BadRequestException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }

  async list(actor: AuthenticatedUser, query?: PaginationQueryDto) {
    const centerId = this.tenant(actor);
    const page = pageOf(query);
    return this.dbService.withTenant(centerId, async (db) => {
      const items = await db
        .select()
        .from(equipmentTable)
        .where(eq(equipmentTable.centerId, centerId))
        .orderBy(equipmentTable.code)
        .limit(page.limit)
        .offset(page.offset);
      if (items.length === 0) return [];
      const active = await db
        .select()
        .from(equipmentLoans)
        .where(
          and(
            eq(equipmentLoans.centerId, centerId),
            isNull(equipmentLoans.returnedAt),
            inArray(
              equipmentLoans.equipmentId,
              items.map((item) => item.id),
            ),
          ),
        );
      return items.map((item) => {
        const loan = active.find((row) => row.equipmentId === item.id);
        return {
          ...item,
          loan: loan
            ? {
                id: loan.id,
                borrowerName: loan.borrowerName,
                borrowerDocument: loan.borrowerDocument,
                borrowerType: loan.borrowerType,
                loanedAt: loan.loanedAt,
                dueAt: loan.dueAt,
                overdue: loan.dueAt !== null && loan.dueAt.getTime() < Date.now(),
              }
            : null,
        };
      });
    });
  }

  async create(dto: CreateEquipmentDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    try {
      const created = await this.dbService.withTenant(centerId, async (db) => {
        const [row] = await db
          .insert(equipmentTable)
          .values({
            centerId,
            code: dto.code.trim().toUpperCase(),
            name: dto.name.trim(),
            description: dto.description?.trim() ?? '',
            serial: dto.serial?.trim() ?? null,
            ownerName: dto.ownerName?.trim() ?? null,
            ownerDocument: dto.ownerDocument?.trim() ?? null,
            ownerType: dto.ownerType ?? 'aprendiz',
          })
          .returning();
        return row;
      });
      await this.audit.record({
        action: 'equipment.created',
        entity: 'equipment',
        entityId: created?.id ?? null,
        actorId: actor.id,
        actorEmail: actor.email,
        centerId,
        detail: { code: created?.code },
      });
      return created;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Ya existe un equipo con ese código en el centro.');
      }
      throw error;
    }
  }

  async updateStatus(
    id: string,
    dto: UpdateEquipmentStatusDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const updated = await this.dbService.withTenant(centerId, async (db) => {
      const [item] = await db
        .select()
        .from(equipmentTable)
        .where(and(eq(equipmentTable.id, id), eq(equipmentTable.centerId, centerId)))
        .limit(1);
      if (!item) throw new NotFoundException('Equipo no encontrado');
      const [active] = await db
        .select({ id: equipmentLoans.id })
        .from(equipmentLoans)
        .where(
          and(
            eq(equipmentLoans.equipmentId, id),
            isNull(equipmentLoans.returnedAt),
          ),
        )
        .limit(1);
      if (active && dto.status !== 'disponible') {
        throw new ConflictException('El equipo tiene un préstamo activo: regístralo primero.');
      }
      if (dto.status === 'disponible' && active) {
        throw new ConflictException('El equipo está prestado; usa la devolución del préstamo.');
      }
      const [row] = await db
        .update(equipmentTable)
        .set({ status: dto.status, updatedAt: new Date() })
        .where(eq(equipmentTable.id, id))
        .returning();
      return row;
    });
    await this.audit.record({
      action: 'equipment.status_changed',
      entity: 'equipment',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { status: dto.status },
    });
    return updated;
  }

  async loan(id: string, dto: CreateLoanDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    try {
      const created = await this.dbService.withTenant(centerId, async (db) => {
        const [item] = await db
          .select()
          .from(equipmentTable)
          .where(
            and(eq(equipmentTable.id, id), eq(equipmentTable.centerId, centerId)),
          )
          .limit(1);
        if (!item) throw new NotFoundException('Equipo no encontrado');
        if (item.status !== 'disponible') {
          throw new ConflictException('El equipo no está disponible para préstamo.');
        }
        const [loan] = await db
          .insert(equipmentLoans)
          .values({
            centerId,
            equipmentId: id,
            borrowerName: dto.borrowerName.trim(),
            borrowerDocument: dto.borrowerDocument.trim(),
            borrowerType: dto.borrowerType,
            dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
            notes: dto.notes?.trim() ?? null,
            createdBy: actor.id,
          })
          .returning();
        await db
          .update(equipmentTable)
          .set({ status: 'prestado', updatedAt: new Date() })
          .where(eq(equipmentTable.id, id));
        return loan;
      });
      await this.audit.record({
        action: 'equipment.loaned',
        entity: 'equipment',
        entityId: id,
        actorId: actor.id,
        actorEmail: actor.email,
        centerId,
        detail: {
          loanId: created?.id,
          borrowerType: dto.borrowerType,
          dueAt: dto.dueAt ?? null,
        },
      });
      return created;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('El equipo ya tiene un préstamo activo.');
      }
      throw error;
    }
  }

  async returnLoan(loanId: string, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const result = await this.dbService.withTenant(centerId, async (db) => {
      const [loan] = await db
        .select()
        .from(equipmentLoans)
        .where(
          and(
            eq(equipmentLoans.id, loanId),
            eq(equipmentLoans.centerId, centerId),
            isNull(equipmentLoans.returnedAt),
          ),
        )
        .limit(1);
      if (!loan) throw new NotFoundException('Préstamo activo no encontrado');
      const [updated] = await db
        .update(equipmentLoans)
        .set({ returnedAt: new Date(), status: 'devuelto' })
        .where(eq(equipmentLoans.id, loanId))
        .returning();
      await db
        .update(equipmentTable)
        .set({ status: 'disponible', updatedAt: new Date() })
        .where(eq(equipmentTable.id, loan.equipmentId));
      return updated;
    });
    await this.audit.record({
      action: 'equipment.returned',
      entity: 'equipment',
      entityId: result?.equipmentId ?? null,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { loanId },
    });
    return result;
  }

  async loans(actor: AuthenticatedUser, status?: string) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const rows = await db
        .select({
          id: equipmentLoans.id,
          equipmentId: equipmentLoans.equipmentId,
          equipmentCode: equipmentTable.code,
          equipmentName: equipmentTable.name,
          borrowerName: equipmentLoans.borrowerName,
          borrowerDocument: equipmentLoans.borrowerDocument,
          borrowerType: equipmentLoans.borrowerType,
          loanedAt: equipmentLoans.loanedAt,
          dueAt: equipmentLoans.dueAt,
          returnedAt: equipmentLoans.returnedAt,
          status: equipmentLoans.status,
          notes: equipmentLoans.notes,
        })
        .from(equipmentLoans)
        .innerJoin(
          equipmentTable,
          eq(equipmentTable.id, equipmentLoans.equipmentId),
        )
        .where(
          status === 'activo'
            ? and(
                eq(equipmentLoans.centerId, centerId),
                eq(equipmentLoans.status, 'activo'),
              )
            : eq(equipmentLoans.centerId, centerId),
        )
        .orderBy(desc(equipmentLoans.createdAt));
      return rows.map((row) => ({
        ...row,
        overdue:
          row.status === 'activo' &&
          row.dueAt !== null &&
          row.dueAt.getTime() < Date.now(),
      }));
    });
  }

  // ---------- Kiosco de portería (RF-49/50/55) ----------

  private async equipmentFor(
    db: Parameters<Parameters<DbService['withTenant']>[1]>[0],
    centerId: string,
    id?: string,
    serial?: string,
  ) {
    if (!id && !serial) {
      throw new BadRequestException('Indica el equipo por id o por serial');
    }
    const [item] = await db
      .select()
      .from(equipmentTable)
      .where(
        and(
          eq(equipmentTable.centerId, centerId),
          id ? eq(equipmentTable.id, id) : eq(equipmentTable.serial, serial!),
        ),
      )
      .limit(1);
    if (!item) throw new NotFoundException('Equipo no encontrado');
    return item;
  }

  async kioskEntry(dto: CreateKioskEntryDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    try {
      const result = await this.dbService.withTenant(centerId, async (db) => {
        const [previous] = await db
          .select()
          .from(equipmentVisits)
          .where(eq(equipmentVisits.entryClientUuid, dto.entryClientUuid))
          .limit(1);
        if (previous) return { visit: previous, idempotent: true };
        const item = await this.equipmentFor(db, centerId, dto.equipmentId, dto.serial);
        const [open] = await db
          .select()
          .from(equipmentVisits)
          .where(
            and(
              eq(equipmentVisits.equipmentId, item.id),
              isNull(equipmentVisits.exitedAt),
            ),
          )
          .limit(1);
        if (open) {
          throw new ConflictException({
            message: 'El equipo ya figura dentro del centro.',
            code: 'equipment_already_inside',
          });
        }
        const [visit] = await db
          .insert(equipmentVisits)
          .values({
            centerId,
            equipmentId: item.id,
            ownerName: dto.ownerName.trim(),
            ownerDocument: dto.ownerDocument.trim(),
            ownerType: dto.ownerType,
            enteredAt: dto.enteredAt ? new Date(dto.enteredAt) : new Date(),
            entryClientUuid: dto.entryClientUuid,
            registeredByEntry: actor.id,
          })
          .returning();
        await db
          .update(equipmentTable)
          .set({ status: 'prestado', updatedAt: new Date() })
          .where(eq(equipmentTable.id, item.id));
        return { visit, idempotent: false };
      });
      if (!result.idempotent) {
        await this.audit.record({
          action: 'equipment.kiosk_entry',
          entity: 'equipment',
          entityId: result.visit?.equipmentId ?? null,
          actorId: actor.id,
          actorEmail: actor.email,
          centerId,
          detail: { visitId: result.visit?.id },
        });
      }
      return result;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          message: 'El equipo ya figura dentro del centro.',
          code: 'equipment_already_inside',
        });
      }
      throw error;
    }
  }

  async kioskExit(dto: CreateKioskExitDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const result = await this.dbService.withTenant(centerId, async (db) => {
      const [previous] = await db
        .select()
        .from(equipmentVisits)
        .where(eq(equipmentVisits.exitClientUuid, dto.exitClientUuid))
        .limit(1);
      if (previous) return { visit: previous, idempotent: true };
      const item = await this.equipmentFor(db, centerId, dto.equipmentId, dto.serial);
      const [open] = await db
        .select()
        .from(equipmentVisits)
        .where(
          and(
            eq(equipmentVisits.equipmentId, item.id),
            isNull(equipmentVisits.exitedAt),
          ),
        )
        .limit(1);
      if (!open) {
        throw new NotFoundException('No hay un ingreso abierto para ese equipo');
      }
      const mismatch =
        dto.ownerDocument !== undefined &&
        dto.ownerDocument.trim() !== open.ownerDocument;
      if (mismatch && !dto.reason?.trim()) {
        throw new ConflictException({
          message: 'La salida la registra otra persona: indica el motivo.',
          code: 'owner_mismatch',
        });
      }
      const [visit] = await db
        .update(equipmentVisits)
        .set({
          exitedAt: dto.exitedAt ? new Date(dto.exitedAt) : new Date(),
          exitClientUuid: dto.exitClientUuid,
          exitReason: dto.reason?.trim() ?? null,
          anomaly: mismatch,
          anomalyReason: mismatch ? dto.reason?.trim() ?? null : null,
          registeredByExit: actor.id,
        })
        .where(eq(equipmentVisits.id, open.id))
        .returning();
      await db
        .update(equipmentTable)
        .set({ status: 'disponible', updatedAt: new Date() })
        .where(eq(equipmentTable.id, item.id));
      return { visit, idempotent: false };
    });
    if (!result.idempotent) {
      await this.audit.record({
        action: 'equipment.kiosk_exit',
        entity: 'equipment',
        entityId: result.visit?.equipmentId ?? null,
        actorId: actor.id,
        actorEmail: actor.email,
        centerId,
        detail: { visitId: result.visit?.id, anomaly: result.visit?.anomaly ?? false },
      });
    }
    return result;
  }

  async inside(actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) =>
      db
        .select({
          visit: equipmentVisits,
          equipmentCode: equipmentTable.code,
          equipmentName: equipmentTable.name,
          serial: equipmentTable.serial,
        })
        .from(equipmentVisits)
        .innerJoin(equipmentTable, eq(equipmentTable.id, equipmentVisits.equipmentId))
        .where(
          and(
            eq(equipmentVisits.centerId, centerId),
            isNull(equipmentVisits.exitedAt),
          ),
        )
        .orderBy(equipmentVisits.enteredAt),
    );
  }

  async history(
    actor: AuthenticatedUser,
    filters: { from?: string; to?: string; owner?: string; serial?: string; status?: string } = {},
  ) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const conditions = [eq(equipmentVisits.centerId, centerId)];
      if (filters.from) conditions.push(gte(equipmentVisits.enteredAt, new Date(filters.from)));
      if (filters.to) conditions.push(lte(equipmentVisits.enteredAt, new Date(filters.to)));
      if (filters.owner) conditions.push(eq(equipmentVisits.ownerDocument, filters.owner));
      if (filters.serial) conditions.push(eq(equipmentTable.serial, filters.serial));
      if (filters.status === 'abierto') conditions.push(isNull(equipmentVisits.exitedAt));
      if (filters.status === 'cerrado') conditions.push(sql`${equipmentVisits.exitedAt} is not null`);
      if (filters.status === 'anomalia') conditions.push(eq(equipmentVisits.anomaly, true));
      return db
        .select({
          visit: equipmentVisits,
          equipmentCode: equipmentTable.code,
          equipmentName: equipmentTable.name,
          serial: equipmentTable.serial,
        })
        .from(equipmentVisits)
        .innerJoin(equipmentTable, eq(equipmentTable.id, equipmentVisits.equipmentId))
        .where(and(...conditions))
        .orderBy(desc(equipmentVisits.enteredAt))
        .limit(500);
    });
  }

  async reportCsv(actor: AuthenticatedUser, from?: string, to?: string) {
    const rows = await this.history(actor, { from, to });
    const cell = (value: string | number | null): string => {
      const text = String(value ?? '');
      return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const lines = ['Fecha,Equipo,Serial,Propietario,Documento,Salida,Anomalia,Motivo'];
    for (const row of rows) {
      lines.push([
        cell(row.visit.enteredAt.toISOString()),
        cell(row.equipmentCode),
        cell(row.serial),
        cell(row.visit.ownerName),
        cell(row.visit.ownerDocument),
        cell(row.visit.exitedAt?.toISOString() ?? ''),
        cell(row.visit.anomaly ? 'si' : 'no'),
        cell(row.visit.anomalyReason),
      ].join(','));
    }
    await this.audit.record({
      action: 'equipment.report_exported',
      entity: 'equipment',
      actorId: actor.id,
      actorEmail: actor.email,
      centerId: this.tenant(actor),
      detail: { from: from ?? null, to: to ?? null, rows: rows.length },
    });
    return { filename: 'porteria.csv', csv: `\uFEFF${lines.join('\n')}` };
  }

  async upsertVisitor(dto: UpsertVisitorDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const [row] = await this.dbService.withTenant(centerId, async (db) =>
      db
        .insert(visitors)
        .values({
          centerId,
          document: dto.document.trim(),
          name: dto.name.trim(),
          phone: dto.phone?.trim() ?? null,
          consentAt: new Date(dto.consentAt),
        })
        .onConflictDoUpdate({
          target: [visitors.centerId, visitors.document],
          set: {
            name: dto.name.trim(),
            phone: dto.phone?.trim() ?? null,
            consentAt: new Date(dto.consentAt),
          },
        })
        .returning(),
    );
    await this.audit.record({
      action: 'equipment.visitor_registered',
      entity: 'visitor',
      entityId: row?.id ?? null,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
    });
    return row;
  }

  async listVisitors(actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) =>
      db.select().from(visitors).orderBy(desc(visitors.createdAt)),
    );
  }


  async changeOwner(
    id: string,
    dto: ChangeEquipmentOwnerDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const updated = await this.dbService.withTenant(centerId, async (db) => {
      const [item] = await db
        .select()
        .from(equipmentTable)
        .where(and(eq(equipmentTable.id, id), eq(equipmentTable.centerId, centerId)))
        .limit(1);
      if (!item) throw new NotFoundException('Equipo no encontrado');
      const [loan] = await db
        .select({ id: equipmentLoans.id })
        .from(equipmentLoans)
        .where(and(eq(equipmentLoans.equipmentId, id), isNull(equipmentLoans.returnedAt)))
        .limit(1);
      const [visit] = await db
        .select({ id: equipmentVisits.id })
        .from(equipmentVisits)
        .where(and(eq(equipmentVisits.equipmentId, id), isNull(equipmentVisits.exitedAt)))
        .limit(1);
      if (loan || visit) {
        throw new ConflictException(
          'No se puede cambiar el propietario con un préstamo o ingreso activo.',
        );
      }
      const [row] = await db
        .update(equipmentTable)
        .set({
          ownerName: dto.ownerName.trim(),
          ownerDocument: dto.ownerDocument.trim(),
          ownerType: dto.ownerType,
          updatedAt: new Date(),
        })
        .where(eq(equipmentTable.id, id))
        .returning();
      return row;
    });
    await this.audit.record({
      action: 'equipment.owner_changed',
      entity: 'equipment',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { ownerType: dto.ownerType, reason: dto.reason.trim() },
    });
    return updated;
  }

  /** Purga visitantes de un centro; la usa el endpoint y el planificador. */
  async purgeForCenter(
    centerId: string,
    actor?: AuthenticatedUser,
  ): Promise<{ deleted: number; retentionDays: number }> {
    const days = Number(process.env.VISITOR_RETENTION_DAYS ?? '180');
    if (!Number.isInteger(days) || days < 30) {
      throw new BadRequestException('VISITOR_RETENTION_DAYS debe ser un entero >= 30.');
    }
    const cutoff = new Date(Date.now() - days * 86_400_000);
    const deleted = await this.dbService.withTenant(centerId, async (db) =>
      db
        .delete(visitors)
        .where(
          and(
            eq(visitors.centerId, centerId),
            lt(visitors.createdAt, cutoff),
          ),
        )
        .returning({ id: visitors.id }),
    );
    await this.audit.record({
      action: 'equipment.visitors_purged',
      entity: 'visitor',
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      centerId,
      detail: { days, count: deleted.length },
    });
    return { deleted: deleted.length, retentionDays: days };
  }

  /** Purga visitantes más antiguos que la retención configurada (política E8). */
  async purgeExpiredVisitors(actor: AuthenticatedUser) {
    return this.purgeForCenter(this.tenant(actor), actor);
  }

}
