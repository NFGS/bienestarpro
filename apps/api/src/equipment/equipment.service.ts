import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import { isUniqueViolation } from '../db/db-errors';
import { DbService } from '../db/db.module';
import { equipment as equipmentTable, equipmentLoans } from '../db/schema';
import type {
  CreateEquipmentDto,
  CreateLoanDto,
  UpdateEquipmentStatusDto,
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

  async list(actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const items = await db
        .select()
        .from(equipmentTable)
        .where(eq(equipmentTable.centerId, centerId))
        .orderBy(equipmentTable.code);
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
}
