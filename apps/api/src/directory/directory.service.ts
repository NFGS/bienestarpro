import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import { hasValidConsent, type ConsentSubjectType } from '../common/consent';
import { normalizeEmail } from '../common/email';
import { taughtGroupIds } from '../common/instructor-scope';
import { linkableUserId } from '../common/learner-account';
import { isUniqueViolation, uniqueViolationConstraint } from '../db/db-errors';
import { DbService, type Database } from '../db/db.module';
import {
  consents,
  groupInstructors,
  groups,
  learners,
  programs,
  users,
} from '../db/schema';
import { NOTIFICATION_REASON } from '../notifications/notification-states';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AssignInstructorDto,
  CreateGroupDto,
  GroupQueryDto,
  UpdateGroupDto,
} from './dto/groups.dto';
import {
  CreateLearnerDto,
  GrantConsentDto,
  LearnerQueryDto,
  UpdateLearnerDto,
} from './dto/learners.dto';
import { CreateProgramDto, UpdateProgramDto } from './dto/programs.dto';

/**
 * Columnas de un consentimiento que salen por la API (RF-11). Quedan fuera los datos del
 * representante legal (nombre y documento de un tercero) y la referencia a la evidencia: se guardan
 * como prueba de la autorización, no para mostrarlos a todo el que lee el directorio (minimización,
 * Ley 1581; D1b).
 */
const PUBLIC_CONSENT_COLUMNS = {
  id: consents.id,
  centerId: consents.centerId,
  learnerId: consents.learnerId,
  policyVersion: consents.policyVersion,
  subjectType: consents.subjectType,
  grantedAt: consents.grantedAt,
  revokedAt: consents.revokedAt,
};

/** 409 que dice qué dato del aprendiz se repite dentro del centro. */
function learnerConflict(error: unknown): ConflictException | undefined {
  if (!isUniqueViolation(error)) {
    return undefined;
  }
  switch (uniqueViolationConstraint(error)) {
    case 'learners_center_email_unique':
      return new ConflictException('Ya existe un aprendiz con ese correo en el centro');
    case 'learners_user_id_unique':
      return new ConflictException(
        'La cuenta con ese correo ya está vinculada a otro aprendiz del centro',
      );
    default:
      return new ConflictException('Ya existe un aprendiz con ese documento en el centro');
  }
}

/**
 * CU-06 a CU-09 / RF-06 a RF-11 — Directorio maestro (M9).
 * Todas las operaciones pasan por `DbService.withTenant` (contexto RLS).
 */
@Injectable()
export class DirectoryService {
  constructor(
    private readonly dbService: DbService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private tenant(actor: AuthenticatedUser): string {
    if (!actor.centerId) {
      throw new ForbiddenException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }

  private async auditChange(
    actor: AuthenticatedUser,
    action: string,
    entity: string,
    entityId: string,
    centerId: string,
    detail?: Record<string, unknown>,
  ): Promise<void> {
    await this.audit.record({
      action,
      entity,
      entityId,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: detail ?? null,
    });
  }

  // ---------- Programas (RF-06) ----------

  async listPrograms(actor: AuthenticatedUser) {
    return this.dbService.withTenant(this.tenant(actor), (db) =>
      db.select().from(programs).orderBy(asc(programs.name)),
    );
  }

  async createProgram(dto: CreateProgramDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const created = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .insert(programs)
        .values({ centerId, name: dto.name })
        .returning();
      return row;
    });
    await this.auditChange(actor, 'program.created', 'program', created.id, centerId, {
      name: created.name,
    });
    return created;
  }

  async updateProgram(
    id: string,
    dto: UpdateProgramDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const changes: Partial<typeof programs.$inferInsert> = {};
    if (dto.name !== undefined) {
      changes.name = dto.name;
    }
    if (dto.status !== undefined) {
      changes.status = dto.status;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No hay cambios por aplicar');
    }
    const updated = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .update(programs)
        .set(changes)
        .where(eq(programs.id, id))
        .returning();
      return row;
    });
    if (!updated) {
      throw new NotFoundException('Programa no encontrado');
    }
    await this.auditChange(actor, 'program.updated', 'program', id, centerId, {
      changes: dto,
    });
    return updated;
  }

  // ---------- Fichas (RF-07, RF-10) ----------

  async listGroups(actor: AuthenticatedUser, query: GroupQueryDto) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const conditions = [];
      if (query.journey) {
        conditions.push(eq(groups.journey, query.journey));
      }
      if (query.programId) {
        conditions.push(eq(groups.programId, query.programId));
      }
      if (actor.role === 'instructor') {
        conditions.push(eq(groupInstructors.instructorId, actor.id));
        const rows = await db
          .select({ group: groups, programName: programs.name })
          .from(groups)
          .innerJoin(programs, eq(groups.programId, programs.id))
          .innerJoin(
            groupInstructors,
            eq(groupInstructors.groupId, groups.id),
          )
          .where(and(...conditions))
          .orderBy(asc(groups.code));
        return rows.map((row) => ({
          ...row.group,
          programName: row.programName,
        }));
      }
      const rows = await db
        .select({ group: groups, programName: programs.name })
        .from(groups)
        .innerJoin(programs, eq(groups.programId, programs.id))
        .where(and(...conditions))
        .orderBy(asc(groups.code));
      return rows.map((row) => ({ ...row.group, programName: row.programName }));
    });
  }

  async getGroupDetail(actor: AuthenticatedUser, id: string) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const [group] = await db
        .select()
        .from(groups)
        .where(eq(groups.id, id))
        .limit(1);
      if (!group) {
        throw new NotFoundException('Ficha no encontrada');
      }
      if (actor.role === 'instructor') {
        const [assignment] = await db
          .select()
          .from(groupInstructors)
          .where(
            and(
              eq(groupInstructors.groupId, id),
              eq(groupInstructors.instructorId, actor.id),
            ),
          )
          .limit(1);
        if (!assignment) {
          throw new NotFoundException('Ficha no encontrada');
        }
      }
      const [program] = await db
        .select()
        .from(programs)
        .where(eq(programs.id, group.programId))
        .limit(1);
      const groupLearners = await db
        .select()
        .from(learners)
        .where(eq(learners.groupId, id))
        .orderBy(asc(learners.fullName));
      const instructorRows = await db
        .select({
          assignment: groupInstructors,
          name: users.name,
          email: users.email,
        })
        .from(groupInstructors)
        .innerJoin(users, eq(groupInstructors.instructorId, users.id))
        .where(eq(groupInstructors.groupId, id));
      const learnerIds = groupLearners.map((learner) => learner.id);
      const consentRows =
        learnerIds.length > 0
          ? await db
              .select(PUBLIC_CONSENT_COLUMNS)
              .from(consents)
              .where(inArray(consents.learnerId, learnerIds))
          : [];
      return {
        ...group,
        programName: program?.name ?? null,
        learners: groupLearners,
        instructors: instructorRows.map((row) => ({
          id: row.assignment.id,
          instructorId: row.assignment.instructorId,
          roleInGroup: row.assignment.roleInGroup,
          name: row.name,
          email: row.email,
        })),
        consents: consentRows,
      };
    });
  }

  async createGroup(dto: CreateGroupDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    try {
      const created = await this.dbService.withTenant(centerId, async (db) => {
        const [program] = await db
          .select()
          .from(programs)
          .where(eq(programs.id, dto.programId))
          .limit(1);
        if (!program) {
          throw new BadRequestException('El programa indicado no existe');
        }
        if (program.status !== 'activo') {
          throw new BadRequestException('El programa indicado está inactivo');
        }
        const [row] = await db
          .insert(groups)
          .values({
            centerId,
            programId: dto.programId,
            code: dto.code,
            journey: dto.journey,
            startDate: dto.startDate ?? null,
            endDate: dto.endDate ?? null,
          })
          .returning();
        return row;
      });
      await this.auditChange(actor, 'group.created', 'group', created.id, centerId, {
        code: created.code,
        journey: created.journey,
      });
      return created;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Ya existe una ficha con ese código en el centro',
        );
      }
      throw error;
    }
  }

  async updateGroup(
    id: string,
    dto: UpdateGroupDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const changes: Partial<typeof groups.$inferInsert> = {};
    if (dto.status !== undefined) {
      changes.status = dto.status;
    }
    if (dto.journey !== undefined) {
      changes.journey = dto.journey;
    }
    if (dto.startDate !== undefined) {
      changes.startDate = dto.startDate;
    }
    if (dto.endDate !== undefined) {
      changes.endDate = dto.endDate;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No hay cambios por aplicar');
    }
    const updated = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .update(groups)
        .set(changes)
        .where(eq(groups.id, id))
        .returning();
      return row;
    });
    if (!updated) {
      throw new NotFoundException('Ficha no encontrada');
    }
    await this.auditChange(actor, 'group.updated', 'group', id, centerId, {
      changes: dto,
    });
    return updated;
  }

  // ---------- Aprendices (RF-08) ----------

  async listLearners(actor: AuthenticatedUser, query: LearnerQueryDto) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const conditions = [];
      if (query.groupId) {
        conditions.push(eq(learners.groupId, query.groupId));
      }
      // SEG-05 / L8: el instructor solo ve a los aprendices de las fichas que imparte
      // (mismo criterio que listGroups); una ficha ajena en ?groupId= devuelve lista vacía.
      if (actor.role === 'instructor') {
        conditions.push(inArray(learners.groupId, taughtGroupIds(db, actor.id)));
      }
      return db
        .select()
        .from(learners)
        .where(and(...conditions))
        .orderBy(asc(learners.fullName));
    });
  }

  /**
   * RF-08. El correo se guarda NORMALIZADO y es único por centro; si una cuenta del centro tiene ese
   * correo (y no está vinculada a otro aprendiz), queda vinculada (`user_id`; D1b, hallazgo L4).
   */
  async createLearner(dto: CreateLearnerDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const email = normalizeEmail(dto.email);
    try {
      const created = await this.dbService.withTenant(centerId, async (db) => {
        const [group] = await db
          .select()
          .from(groups)
          .where(eq(groups.id, dto.groupId))
          .limit(1);
        if (!group) {
          throw new BadRequestException('La ficha indicada no existe');
        }
        const [row] = await db
          .insert(learners)
          .values({
            centerId,
            groupId: dto.groupId,
            document: dto.document,
            fullName: dto.fullName,
            email,
            userId: await linkableUserId(db, centerId, email),
            isMinor: dto.isMinor ?? false,
          })
          .returning();
        return row;
      });
      await this.auditChange(
        actor,
        'learner.created',
        'learner',
        created.id,
        centerId,
        { groupId: created.groupId, linkedAccount: created.userId !== null },
      );
      return created;
    } catch (error) {
      throw learnerConflict(error) ?? error;
    }
  }

  /**
   * RF-08. El correo se normaliza y el vínculo con la cuenta SIGUE al correo: al cambiarlo se
   * recalcula (D1b, L4). Al RETIRAR al aprendiz, sus avisos que aún no salieron se cancelan en la
   * misma transacción (motivo `aprendiz_retirado`; ADR-0011 D1). Sus datos NO se borran: el borrado
   * o la anonimización por retención es una decisión jurídica pendiente (R-02).
   */
  async updateLearner(
    id: string,
    dto: UpdateLearnerDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const changes: Partial<typeof learners.$inferInsert> = {};
    if (dto.fullName !== undefined) {
      changes.fullName = dto.fullName;
    }
    const emailChanged = dto.email !== undefined;
    if (emailChanged) {
      changes.email = normalizeEmail(dto.email);
    }
    if (dto.isMinor !== undefined) {
      changes.isMinor = dto.isMinor;
    }
    if (dto.status !== undefined) {
      changes.status = dto.status;
      changes.retiredAt = dto.status === 'retirado' ? new Date() : null;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No hay cambios por aplicar');
    }
    let result: { row: typeof learners.$inferSelect; cancelled: number } | undefined;
    try {
      result = await this.dbService.withTenant(centerId, async (db) => {
        if (emailChanged) {
          changes.userId = await linkableUserId(db, centerId, changes.email ?? null, id);
        }
        const [row] = await db
          .update(learners)
          .set(changes)
          .where(eq(learners.id, id))
          .returning();
        if (!row) {
          return undefined;
        }
        const cancelled =
          dto.status === 'retirado'
            ? await this.notifications.cancelPendingForLearner(
                db,
                id,
                NOTIFICATION_REASON.LEARNER_RETIRED,
              )
            : 0;
        return { row, cancelled };
      });
    } catch (error) {
      throw learnerConflict(error) ?? error;
    }
    if (!result) {
      throw new NotFoundException('Aprendiz no encontrado');
    }
    await this.auditChange(actor, 'learner.updated', 'learner', id, centerId, {
      changes: dto,
      ...(dto.status === 'retirado' ? { notificationsCancelled: result.cancelled } : {}),
    });
    return result.row;
  }

  // ---------- Instructores por ficha (RF-09) ----------

  async assignInstructor(
    groupId: string,
    dto: AssignInstructorDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    try {
      const created = await this.dbService.withTenant(centerId, async (db) => {
        const [group] = await db
          .select()
          .from(groups)
          .where(eq(groups.id, groupId))
          .limit(1);
        if (!group) {
          throw new NotFoundException('Ficha no encontrada');
        }
        const [instructor] = await db
          .select()
          .from(users)
          .where(eq(users.id, dto.instructorId))
          .limit(1);
        if (
          !instructor ||
          instructor.role !== 'instructor' ||
          instructor.centerId !== centerId ||
          instructor.status !== 'activo'
        ) {
          throw new BadRequestException(
            'El instructor indicado no es válido para este centro',
          );
        }
        const [row] = await db
          .insert(groupInstructors)
          .values({
            centerId,
            groupId,
            instructorId: dto.instructorId,
            roleInGroup: dto.roleInGroup,
          })
          .returning();
        return row;
      });
      await this.auditChange(
        actor,
        'group.instructor_assigned',
        'group',
        groupId,
        centerId,
        { instructorId: dto.instructorId, roleInGroup: dto.roleInGroup },
      );
      return created;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'El instructor ya está asignado a esta ficha',
        );
      }
      throw error;
    }
  }

  async removeInstructor(
    groupId: string,
    assignmentId: string,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const removed = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .delete(groupInstructors)
        .where(
          and(
            eq(groupInstructors.id, assignmentId),
            eq(groupInstructors.groupId, groupId),
          ),
        )
        .returning();
      return row;
    });
    if (!removed) {
      throw new NotFoundException('Asignación no encontrada');
    }
    await this.auditChange(
      actor,
      'group.instructor_removed',
      'group',
      groupId,
      centerId,
      { instructorId: removed.instructorId },
    );
    return { ok: true };
  }

  // ---------- Consentimientos (RF-11) ----------

  /**
   * Registra la autorización (RF-11; D1b, SEG-07). La versión del aviso ya la validó el DTO contra
   * `KNOWN_POLICY_VERSIONS`. Si el aprendiz está marcado como menor de edad, solo vale la del
   * representante legal, con su nombre y su documento (ADR-0011 D4); si no, 400 con el motivo. Los
   * datos del representante solo se guardan cuando autoriza él (minimización). La política de
   * tratamiento y el aviso de privacidad son documentos jurídicos: aquí solo se registra cuál se aceptó.
   */
  async grantConsent(
    learnerId: string,
    dto: GrantConsentDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const subjectType: ConsentSubjectType = dto.subjectType ?? 'titular';
    const byGuardian = subjectType === 'representante_legal';
    if (byGuardian && (!dto.guardianName || !dto.guardianDocument)) {
      throw new BadRequestException(
        'Para registrar la autorización del representante legal indica su nombre y su documento.',
      );
    }
    const created = await this.dbService.withTenant(centerId, async (db) => {
      const [learner] = await db
        .select()
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learner) {
        throw new NotFoundException('Aprendiz no encontrado');
      }
      if (learner.isMinor && !byGuardian) {
        throw new BadRequestException(
          'El aprendiz es menor de edad: la autorización debe darla su representante legal. Registra el consentimiento como «representante_legal» con el nombre y el documento del representante.',
        );
      }
      const [row] = await db
        .insert(consents)
        .values({
          centerId,
          learnerId,
          policyVersion: dto.policyVersion,
          subjectType,
          guardianName: byGuardian ? (dto.guardianName ?? null) : null,
          guardianDocument: byGuardian ? (dto.guardianDocument ?? null) : null,
          evidenceRef: dto.evidenceRef ?? null,
        })
        .returning(PUBLIC_CONSENT_COLUMNS);
      return row;
    });
    await this.auditChange(
      actor,
      'consent.granted',
      'learner',
      learnerId,
      centerId,
      { policyVersion: dto.policyVersion, subjectType },
    );
    return created;
  }

  /**
   * Revoca un consentimiento (RF-11; D1b, ADR-0011 D3). Si al aprendiz no le queda otro vigente, en
   * la MISMA transacción se cancelan sus avisos que aún no salieron (motivo `consentimiento_revocado`);
   * desde ese momento no entra en ninguna difusión (`resolveSegmentLearners`, `enqueue` y el
   * despachador exigen consentimiento vigente) y la lectura de sus contactos de emergencia queda
   * bloqueada (409). No se borra ningún dato: el borrado o la anonimización por retención es una
   * decisión jurídica pendiente (R-02).
   */
  async revokeConsent(consentId: string, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const result = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .update(consents)
        .set({ revokedAt: new Date() })
        .where(and(eq(consents.id, consentId), isNull(consents.revokedAt)))
        .returning(PUBLIC_CONSENT_COLUMNS);
      if (!row) {
        return undefined;
      }
      const cancelled = (await this.stillConsented(db, row.learnerId))
        ? 0
        : await this.notifications.cancelPendingForLearner(
            db,
            row.learnerId,
            NOTIFICATION_REASON.CONSENT_REVOKED,
          );
      return { consent: row, cancelled };
    });
    if (!result) {
      throw new NotFoundException('Consentimiento no encontrado o ya revocado');
    }
    await this.auditChange(
      actor,
      'consent.revoked',
      'learner',
      result.consent.learnerId,
      centerId,
      { consentId, notificationsCancelled: result.cancelled },
    );
    return result.consent;
  }

  /** ¿Le queda al aprendiz algún consentimiento vigente? (`common/consent.ts`). */
  private async stillConsented(db: Database, learnerId: string): Promise<boolean> {
    const [learner] = await db
      .select({ consented: hasValidConsent() })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    return learner?.consented === true;
  }
}
