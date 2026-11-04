import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import {
  findSegmentReader,
  resolveSegmentLearners,
  segmentsIncludeReader,
  validateSegment,
} from '../common/segments';
import { pageOf, type PaginationQueryDto } from '../common/pagination.dto';
import { DbService } from '../db/db.module';
import {
  publicationMetrics,
  publicationSegments,
  publications,
} from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreatePublicationDto,
  PublicationMetricDto,
  UpdatePublicationDto,
} from './dto/publications.dto';

const MANAGER_ROLES: readonly string[] = ['superadmin', 'coordinacion'];

/** Fecha de hoy en hora de Colombia (UTC-5) para las métricas por día. */
function todayInColombia(): string {
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * CU-25 / CU-26 — RF-30 a RF-32: noticias y campañas (M6).
 * Publicación segmentada; la difusión usa el hub de notificaciones; la
 * analítica es AGREGADA por día (jamás registra lectores individuales).
 */
@Injectable()
export class PublicationsService {
  constructor(
    private readonly dbService: DbService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private tenant(actor: AuthenticatedUser): string {
    if (!actor.centerId) {
      throw new BadRequestException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }

  private isManager(actor: AuthenticatedUser): boolean {
    return MANAGER_ROLES.includes(actor.role);
  }

  /**
   * Gestión (superadmin y coordinación): todas las publicaciones del centro, con segmentos
   * y totales agregados. Cualquier otro rol (SEG-16 / L8): solo las publicadas cuyo público
   * lo incluye (sin segmentos = todo el centro; con segmentos, ser aprendiz de ese
   * segmento), sin borradores ni conteos.
   */
  async list(actor: AuthenticatedUser, query?: PaginationQueryDto) {
    const centerId = this.tenant(actor);
    const page = pageOf(query);
    const manager = this.isManager(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const rows = await db
        .select()
        .from(publications)
        .where(manager ? undefined : eq(publications.status, 'publicada'))
        .orderBy(desc(publications.createdAt))
        .limit(page.limit)
        .offset(page.offset);
      if (rows.length === 0) {
        return [];
      }
      const ids = rows.map((row) => row.id);
      const segments = await db
        .select()
        .from(publicationSegments)
        .where(inArray(publicationSegments.publicationId, ids));
      const segmentsOf = (publicationId: string) =>
        segments
          .filter((segment) => segment.publicationId === publicationId)
          .map((segment) => ({
            segmentType: segment.segmentType,
            segmentValue: segment.segmentValue,
          }));

      if (!manager) {
        const reader = await findSegmentReader(db, actor);
        return rows
          .filter((publication) =>
            segmentsIncludeReader(segmentsOf(publication.id), reader),
          )
          .map((publication) => ({
            id: publication.id,
            type: publication.type,
            title: publication.title,
            content: publication.content,
            status: publication.status,
            publishedAt: publication.publishedAt,
            createdAt: publication.createdAt,
            segments: segmentsOf(publication.id),
          }));
      }

      const totals = await db
        .select({
          publicationId: publicationMetrics.publicationId,
          views: sql<number>`coalesce(sum(${publicationMetrics.views}), 0)::int`,
          reads: sql<number>`coalesce(sum(${publicationMetrics.reads}), 0)::int`,
          clicks: sql<number>`coalesce(sum(${publicationMetrics.clicks}), 0)::int`,
        })
        .from(publicationMetrics)
        .where(inArray(publicationMetrics.publicationId, ids))
        .groupBy(publicationMetrics.publicationId);
      return rows.map((publication) => ({
        ...publication,
        segments: segmentsOf(publication.id),
        totals: totals.find((total) => total.publicationId === publication.id) ?? {
          views: 0,
          reads: 0,
          clicks: 0,
        },
      }));
    });
  }

  async create(dto: CreatePublicationDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const created = await this.dbService.withTenant(centerId, async (db) => {
      for (const segment of dto.segments ?? []) {
        await validateSegment(db, segment);
      }
      const [row] = await db
        .insert(publications)
        .values({
          centerId,
          type: dto.type,
          title: dto.title,
          content: dto.content,
          authorId: actor.id,
        })
        .returning();
      if (dto.segments && dto.segments.length > 0) {
        await db.insert(publicationSegments).values(
          dto.segments.map((segment) => ({
            centerId,
            publicationId: row.id,
            segmentType: segment.segmentType,
            segmentValue: segment.segmentValue,
          })),
        );
      }
      return row;
    });
    await this.audit.record({
      action: 'publication.created',
      entity: 'publication',
      entityId: created.id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { type: created.type, segments: dto.segments?.length ?? 0 },
    });
    return created;
  }

  async update(
    id: string,
    dto: UpdatePublicationDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const updated = await this.dbService.withTenant(centerId, async (db) => {
      const [current] = await db
        .select()
        .from(publications)
        .where(eq(publications.id, id))
        .limit(1);
      if (!current) {
        throw new NotFoundException('Publicación no encontrada');
      }
      if (current.status !== 'borrador') {
        throw new ConflictException(
          'Solo se puede editar una publicación en borrador',
        );
      }
      if (dto.title === undefined && dto.content === undefined) {
        throw new BadRequestException('No hay cambios por aplicar');
      }
      const [row] = await db
        .update(publications)
        .set({
          title: dto.title ?? current.title,
          content: dto.content ?? current.content,
        })
        .where(eq(publications.id, id))
        .returning();
      return row;
    });
    await this.audit.record({
      action: 'publication.updated',
      entity: 'publication',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
    });
    return updated;
  }

  /** RF-31: programa una campaña para que el planificador la publique a su hora. */
  async schedule(id: string, scheduledAt: string, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const when = new Date(scheduledAt);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
      throw new BadRequestException('La fecha de programación debe ser futura.');
    }
    const [updated] = await this.dbService.withTenant(centerId, (db) =>
      db
        .update(publications)
        .set({ status: 'programada', scheduledAt: when })
        .where(and(eq(publications.id, id), eq(publications.status, 'borrador')))
        .returning(),
    );
    if (!updated) {
      throw new ConflictException('Solo una publicación en borrador se puede programar.');
    }
    await this.audit.record({
      action: 'publication.scheduled',
      entity: 'publication',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { scheduledAt: when.toISOString() },
    });
    return updated;
  }

  async publish(
    id: string,
    actor: AuthenticatedUser,
    options: { fromScheduler?: boolean } = {},
  ) {
    const centerId = this.tenant(actor);
    const result = await this.dbService.withTenant(centerId, async (db) => {
      const [publication] = await db
        .select()
        .from(publications)
        .where(eq(publications.id, id))
        .limit(1);
      if (!publication) {
        throw new NotFoundException('Publicación no encontrada');
      }
      const allowed = publication.status === 'borrador' ||
        (options.fromScheduler === true && publication.status === 'programada');
      if (!allowed) {
        throw new ConflictException('La publicación ya fue publicada');
      }
      const segments = await db
        .select()
        .from(publicationSegments)
        .where(eq(publicationSegments.publicationId, id));
      // Solo aprendices con consentimiento vigente (D1b); `enqueue` resuelve su cuenta (L4).
      const recipients = (await resolveSegmentLearners(db, segments)).map(
        (learner) => ({ learnerId: learner.id, name: learner.fullName, email: learner.email }),
      );
      // El UPDATE condicional es el cerrojo (L7): con un doble clic, la segunda petición espera a la
      // primera, vuelve a evaluar `status = 'borrador'`, no encuentra fila y recibe 409. Solo una
      // difunde.
      const [updated] = await db
        .update(publications)
        .set({ status: 'publicada', publishedAt: new Date() })
        .where(and(eq(publications.id, id), inArray(publications.status, options.fromScheduler ? ['borrador', 'programada'] : ['borrador'])))
        .returning();
      if (!updated) {
        throw new ConflictException('La publicación ya fue publicada');
      }
      // Los avisos entran al outbox en esta MISMA transacción (ADR-0004 D1): si algo falla, la
      // publicación se revierte y no hay avisos; si se confirma, los avisos están garantizados.
      const enqueued = await this.notifications.enqueue(
        {
          centerId,
          eventType: 'generico',
          source: { type: 'publication', id },
          recipients,
          payload: {
            detail: `${updated.title} — ${updated.content.slice(0, 140)}`,
            critical: false,
          },
        },
        db,
      );
      return { publication: updated, recipients, queued: enqueued.queued };
    });

    await this.audit.record({
      action: 'publication.published',
      entity: 'publication',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: {
        recipients: result.recipients.length,
        queued: result.queued,
      },
    });
    return {
      ...result.publication,
      recipients: result.recipients.length,
      notificationsQueued: result.queued,
    };
  }

  /** CU-26: métrica agregada por día (sin identidad del lector). */
  async addMetric(
    id: string,
    dto: PublicationMetricDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const [publication] = await db
        .select()
        .from(publications)
        .where(eq(publications.id, id))
        .limit(1);
      if (!publication) {
        throw new NotFoundException('Publicación no encontrada');
      }
      if (!this.isManager(actor)) {
        // SEG-16: solo quien puede leer la publicación (publicada y dirigida a su
        // segmento) puede registrar una interacción; para el resto "no existe".
        const segments = await db
          .select()
          .from(publicationSegments)
          .where(eq(publicationSegments.publicationId, id));
        const reader = await findSegmentReader(db, actor);
        if (
          publication.status !== 'publicada' ||
          !segmentsIncludeReader(segments, reader)
        ) {
          throw new NotFoundException('Publicación no encontrada');
        }
      }
      if (publication.status !== 'publicada') {
        throw new ConflictException('La publicación no está activa');
      }
      const viewDelta = dto.event === 'view' ? 1 : 0;
      const readDelta = dto.event === 'read' ? 1 : 0;
      const clickDelta = dto.event === 'click' ? 1 : 0;
      await db
        .insert(publicationMetrics)
        .values({
          centerId,
          publicationId: id,
          day: todayInColombia(),
          views: viewDelta,
          reads: readDelta,
          clicks: clickDelta,
        })
        .onConflictDoUpdate({
          target: [publicationMetrics.publicationId, publicationMetrics.day],
          set: {
            views: sql`${publicationMetrics.views} + ${viewDelta}`,
            reads: sql`${publicationMetrics.reads} + ${readDelta}`,
            clicks: sql`${publicationMetrics.clicks} + ${clickDelta}`,
          },
        });
      return { ok: true, event: dto.event };
    });
  }

  /** Serie diaria agregada: solo gestión (la ruta lo exige con @Roles; SEG-16). */
  async metrics(id: string, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const [publication] = await db
        .select()
        .from(publications)
        .where(eq(publications.id, id))
        .limit(1);
      if (!publication) {
        throw new NotFoundException('Publicación no encontrada');
      }
      return db
        .select()
        .from(publicationMetrics)
        .where(eq(publicationMetrics.publicationId, id))
        .orderBy(asc(publicationMetrics.day));
    });
  }
}
