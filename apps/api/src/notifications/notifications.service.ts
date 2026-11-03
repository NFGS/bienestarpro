import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { and, count, desc, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import { hasValidConsent } from '../common/consent';
import { DbService, type Database } from '../db/db.module';
import {
  learners,
  notificationPreferences,
  notificationTemplates,
  notifications,
  outbox,
  pushSubscriptions,
} from '../db/schema';
import {
  NOTIFICATION_CHANNELS,
  type NotificationAckDto,
  type NotificationSourceType,
  type PreferencesDto,
} from './dto/notifications.dto';
import {
  DEFAULT_SUBJECTS,
  DEFAULT_TEMPLATES,
  renderContent,
} from './default-templates';
import { NOTIFICATION_ADAPTERS, buildAdapters } from './adapters';
import type { NotificationChannelAdapter } from './adapters';
import { NOTIFICATIONS_CLOCK, SystemClock } from './clock';
import type { Clock } from './clock';
import { NOTIFICATIONS_CONFIG, loadNotificationsConfig } from './notifications.config';
import type { NotificationsConfig } from './notifications.config';
import {
  DELIVERED_STATUSES,
  NOTIFICATION_REASON,
  NOTIFICATION_STATUS,
  isDeliveredStatus,
  retryDelayMs,
  toColombiaWallClock,
  type NotificationReason,
} from './notification-states';
import { resolveRecipients, type EnqueueRecipient } from './recipient-resolution';

export type { EnqueueRecipient } from './recipient-resolution';

export interface EnqueueParams {
  centerId: string;
  eventType: string;
  /** Evento de refrigerios (M1) que originó el aviso; implica `source = { type: 'event', id }`. */
  eventId?: string | null;
  /**
   * Recurso de negocio que originó el aviso (publicación, encuesta, reunión, evento). Permite
   * consultar su estado con `GET /notifications?sourceType=&sourceId=` sin depender de M1.
   */
  source?: { type: NotificationSourceType; id: string };
  recipients: EnqueueRecipient[];
  payload: Record<string, unknown>;
}

/**
 * Resultado de una pasada del despachador sobre una notificación:
 *   - `sent`: salió (o ya había salido: la llamada repetida no reenvía).
 *   - `deferred`: no toca todavía (horario silencioso, límite por hora o la tiene otra instancia);
 *     `until` es la próxima hora razonable para volver a intentarlo.
 *   - `retry`: la ronda falló y quedan rondas; `until` es la hora del reintento (retroceso exponencial).
 *   - `failed`: terminal (se agotaron las rondas, la fila no existe o ya estaba `failed`).
 *   - `skipped`: terminal sin envío por las preferencias de la persona (D1b); `reason` lo explica.
 *   - `cancelled`: terminal sin envío por consentimiento o retiro del aprendiz (D1b); `reason` lo explica.
 */
export interface ProcessResult {
  outcome: 'sent' | 'failed' | 'deferred' | 'retry' | 'skipped' | 'cancelled';
  channel?: string;
  until?: string;
  reason?: string;
}

const QUIET_DEFAULT: [string | null, string | null] = [null, null];

/** Notificación reclamada para enviar: todo lo que el envío necesita, sin tocar la base de datos. */
interface ClaimedDelivery {
  kind: 'claimed';
  id: string;
  centerId: string;
  /** Ficha única del reclamo: solo quien la tiene escribe el resultado. */
  token: string;
  type: string;
  attempts: number;
  retryCount: number;
  recipientName: string | null;
  recipientUserId: string | null;
  recipientEmail: string | null;
  recipientPhone: string | null;
  payload: Record<string, unknown>;
  /** Canales en orden de cascada. */
  order: string[];
  /** Plantillas vigentes de los canales de la cascada, de la versión más reciente a la más antigua. */
  templates: { channel: string; content: string; version: number }[];
  /** Excepción que se registra si el envío sale (aviso crítico en horario silencioso), o `null`. */
  exceptionReason: NotificationReason | null;
}

interface SettledDispatch {
  kind: 'settled';
  result: ProcessResult;
}

type DeliveryAttempt =
  | { ok: true; channel: string; templateVersion: number; attempts: number }
  | { ok: false; attempts: number; lastError: string | null };

/** CU-18 a CU-21 / RF-22 a RF-26 — Hub de notificaciones (M2). */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly adapters: Map<string, NotificationChannelAdapter>;
  private readonly clock: Clock;
  private readonly config: NotificationsConfig;

  constructor(
    private readonly dbService: DbService,
    private readonly audit: AuditService,
    @Optional()
    @Inject(NOTIFICATION_ADAPTERS)
    adapters?: NotificationChannelAdapter[],
    @Optional() @Inject(NOTIFICATIONS_CLOCK) clock?: Clock,
    @Optional() @Inject(NOTIFICATIONS_CONFIG) config?: NotificationsConfig,
  ) {
    this.adapters = new Map(
      (adapters ?? buildAdapters()).map((adapter) => [adapter.channel, adapter]),
    );
    this.clock = clock ?? new SystemClock();
    this.config = config ?? loadNotificationsConfig();
  }

  // ---------- RF-23: plantillas versionadas ----------

  async listTemplates(actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, (db) =>
      db
        .select()
        .from(notificationTemplates)
        .orderBy(
          notificationTemplates.type,
          notificationTemplates.channel,
          desc(notificationTemplates.version),
        ),
    );
  }

  async createTemplate(
    dto: { type: string; channel: string; content: string },
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const created = await this.dbService.withTenant(centerId, async (db) => {
      const [existing] = await db
        .select({ max: sql<number>`coalesce(max(${notificationTemplates.version}), 0)` })
        .from(notificationTemplates)
        .where(
          and(
            eq(notificationTemplates.type, dto.type),
            eq(notificationTemplates.channel, dto.channel),
          ),
        );
      const [row] = await db
        .insert(notificationTemplates)
        .values({
          centerId,
          type: dto.type,
          channel: dto.channel,
          version: (existing?.max ?? 0) + 1,
          content: dto.content,
        })
        .returning();
      return row;
    });
    await this.audit.record({
      action: 'notification_template.created',
      entity: 'notification_template',
      entityId: created.id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { type: created.type, channel: created.channel, version: created.version },
    });
    return created;
  }

  async updateTemplate(
    id: string,
    dto: { content: string },
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const created = await this.dbService.withTenant(centerId, async (db) => {
      const [current] = await db
        .select()
        .from(notificationTemplates)
        .where(eq(notificationTemplates.id, id))
        .limit(1);
      if (!current) {
        throw new NotFoundException('Plantilla no encontrada');
      }
      await db
        .update(notificationTemplates)
        .set({ status: 'historica' })
        .where(eq(notificationTemplates.id, id));
      const [row] = await db
        .insert(notificationTemplates)
        .values({
          centerId,
          type: current.type,
          channel: current.channel,
          version: current.version + 1,
          content: dto.content,
        })
        .returning();
      return row;
    });
    await this.audit.record({
      action: 'notification_template.updated',
      entity: 'notification_template',
      entityId: created.id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { version: created.version },
    });
    return created;
  }

  // ---------- RF-24: preferencias ----------

  async getMyPreferences(actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .select()
        .from(notificationPreferences)
        .where(eq(notificationPreferences.userId, actor.id))
        .limit(1);
      return (
        row ?? {
          channels: null,
          quietHoursStart: QUIET_DEFAULT[0],
          quietHoursEnd: QUIET_DEFAULT[1],
        }
      );
    });
  }

  async updateMyPreferences(dto: PreferencesDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    if (
      (dto.quietHoursStart && !dto.quietHoursEnd) ||
      (!dto.quietHoursStart && dto.quietHoursEnd)
    ) {
      throw new BadRequestException(
        'Indica el inicio y el fin del horario silencioso',
      );
    }
    const updated = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .insert(notificationPreferences)
        .values({
          centerId,
          userId: actor.id,
          channels: dto.channels ?? null,
          quietHoursStart: dto.quietHoursStart ?? null,
          quietHoursEnd: dto.quietHoursEnd ?? null,
        })
        .onConflictDoUpdate({
          target: notificationPreferences.userId,
          set: {
            channels: dto.channels ?? null,
            quietHoursStart: dto.quietHoursStart ?? null,
            quietHoursEnd: dto.quietHoursEnd ?? null,
            updatedAt: new Date(),
          },
        })
        .returning();
      return row;
    });
    await this.audit.record({
      action: 'notification_preferences.updated',
      entity: 'user',
      entityId: actor.id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { channels: dto.channels ?? null },
    });
    return updated;
  }

  // ---------- RF-22: encolar (outbox) ----------

  /**
   * Escribe el aviso en el outbox (ADR-0004 D1).
   *
   * Con `tx` (la transacción de negocio del productor, abierta con `withTenant` para este mismo
   * centro) el outbox y las notificaciones se confirman o se revierten CON la acción de negocio: si
   * la publicación falla no hay avisos, y si se confirma, los avisos están garantizados (L7). No
   * abre una segunda transacción, así que tampoco retiene una segunda conexión del pool.
   *
   * Sin `tx` abre la suya (uso suelto: pruebas y scripts); un productor de negocio no debe llamarlo
   * así, porque un corte entre su commit y esta llamada dejaría la acción hecha sin avisos.
   *
   * DESTINATARIOS (D1b, L4 y SEG-07): antes de escribir, `resolveRecipients` resuelve en lote, en la
   * misma transacción, la cuenta de cada destinatario que no la trae (vínculo explícito del aprendiz
   * o cuenta del mismo centro con su correo normalizado) y descarta a los aprendices sin
   * consentimiento vigente. Con la cuenta, el despachador aplica preferencias y horario silencioso.
   * `excluded` cuenta los descartados.
   */
  async enqueue(
    params: EnqueueParams,
    tx?: Database,
  ): Promise<{ outboxId: string; queued: number; excluded: number }> {
    if (tx) {
      return this.writeOutbox(tx, params);
    }
    return this.dbService.withTenant(params.centerId, (db) =>
      this.writeOutbox(db, params),
    );
  }

  private async writeOutbox(
    db: Database,
    params: EnqueueParams,
  ): Promise<{ outboxId: string; queued: number; excluded: number }> {
    const resolution = await resolveRecipients(db, params.centerId, params.recipients);
    const [box] = await db
      .insert(outbox)
      .values({
        centerId: params.centerId,
        eventType: params.eventType,
        payload: params.payload,
      })
      .returning();
    const source =
      params.source ??
      (params.eventId ? { type: 'event' as const, id: params.eventId } : undefined);
    const rows = resolution.recipients
      .filter((recipient) => recipient.email || recipient.phone || recipient.userId)
      .map((recipient) => ({
        centerId: params.centerId,
        outboxId: box.id,
        eventId: params.eventId ?? null,
        sourceType: source?.type ?? null,
        sourceId: source?.id ?? null,
        type: params.eventType,
        recipientUserId: recipient.userId,
        recipientLearnerId: recipient.learnerId,
        recipientName: recipient.name,
        recipientEmail: recipient.email,
        recipientPhone: recipient.phone,
        payload: { ...params.payload, ...recipient.payload },
      }));
    if (rows.length > 0) {
      await db.insert(notifications).values(rows);
    }
    return {
      outboxId: box.id,
      queued: rows.length,
      excluded: resolution.excludedWithoutConsent,
    };
  }

  /**
   * Cancela los avisos de un aprendiz que aún no salieron (D1b; RF-11, ADR-0011 D1 y D3): al revocar
   * su consentimiento (si no le queda otro vigente) y al retirarlo. Debe correr en la MISMA
   * transacción de la revocación o del retiro (`db` de `withTenant`, RLS del centro): o cambian los
   * dos, o ninguno. Solo toca lo reclamable (`pendiente`, o `enviando` con el arrendamiento vencido);
   * un envío en curso ya no se puede detener. Devuelve cuántos canceló.
   */
  async cancelPendingForLearner(
    db: Database,
    learnerId: string,
    reason: NotificationReason,
  ): Promise<number> {
    const now = this.clock.now();
    const cancelled = await db
      .update(notifications)
      .set({
        status: NOTIFICATION_STATUS.CANCELLED,
        statusReason: reason,
        nextAttemptAt: null,
        lockedUntil: null,
        lockedBy: null,
        updatedAt: now,
      })
      .where(and(eq(notifications.recipientLearnerId, learnerId), this.claimable(now)))
      .returning({ id: notifications.id });
    return cancelled.length;
  }

  /**
   * Acuses de los avisos de un origen (RF-26): publicación, encuesta, reunión o evento. Devuelve
   * `NotificationAckDto`: las columnas se eligen una por una para que `payload` (con el token de
   * confirmación de cada aprendiz) no salga nunca por esta ruta (SEG-21). El aislamiento entre
   * centros lo da RLS: el origen de otro centro responde lista vacía, igual que uno inexistente.
   */
  /** RF-26: registra un acuse de entrega o lectura de una notificación ya enviada. */
  async registerReceipt(id: string, status: 'delivered' | 'read', actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const result = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .select({ id: notifications.id, status: notifications.status })
        .from(notifications)
        .where(and(eq(notifications.id, id), eq(notifications.centerId, centerId)))
        .limit(1);
      if (!row) throw new NotFoundException('Notificación no encontrada');
      if (!['sent', 'delivered', 'read'].includes(row.status)) {
        throw new BadRequestException('La notificación aún no fue enviada');
      }
      const [updated] = await db
        .update(notifications)
        .set({ status, updatedAt: new Date() })
        .where(eq(notifications.id, id))
        .returning({ id: notifications.id, status: notifications.status });
      return updated;
    });
    await this.audit.record({
      action: 'notification.receipt',
      entity: 'notification',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { status },
    });
    return result;
  }

  async listBySource(
    actor: AuthenticatedUser,
    sourceType: NotificationSourceType,
    sourceId: string,
    query: { limit?: number; offset?: number } = {},
  ): Promise<NotificationAckDto[]> {
    const limit = Math.min(100, Math.max(1, query.limit ?? 100));
    const offset = Math.max(0, query.offset ?? 0);
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, (db) =>
      db
        .select({
          id: notifications.id,
          eventId: notifications.eventId,
          type: notifications.type,
          recipientName: notifications.recipientName,
          recipientEmail: notifications.recipientEmail,
          channelAttempted: notifications.channelAttempted,
          channelEffective: notifications.channelEffective,
          status: notifications.status,
          statusReason: notifications.statusReason,
          templateVersion: notifications.templateVersion,
          attempts: notifications.attempts,
          lastError: notifications.lastError,
          createdAt: notifications.createdAt,
          updatedAt: notifications.updatedAt,
        })
        .from(notifications)
        .where(
          and(
            eq(notifications.sourceType, sourceType),
            eq(notifications.sourceId, sourceId),
          ),
        )
        .orderBy(desc(notifications.createdAt))
        .limit(limit)
        .offset(offset),
    );
  }

  /** Acuses de un evento de refrigerios: es `listBySource` con el origen `event` (la compuerta `snacks` la pone el controlador). */
  async listEventNotifications(
    actor: AuthenticatedUser,
    eventId: string,
  ): Promise<NotificationAckDto[]> {
    return this.listBySource(actor, 'event', eventId);
  }

  // ---------- Procesamiento (despachador) ----------

  /**
   * Procesa una notificación: consentimiento vigente del aprendiz destinatario (si no, `cancelled`)
   * → canales habilitados por la persona (si no queda ninguno posible, `skipped`) → horario
   * silencioso (salvo críticos, con la excepción registrada) → límite anti-saturación → cascada de
   * canales con adaptadores → acuse (RF-22/26; D1b). Público para las pruebas, el worker de la cola
   * y el barrido del modo directo.
   *
   * TRES FASES, y la conexión del pool NO se retiene mientras el adaptador envía (L2):
   *   1. Transacción corta: lee, decide si toca (si no, la difiere con hora persistida) y la
   *      reclama (`pendiente → enviando` con arrendamiento y ficha). La condición del UPDATE es el
   *      cerrojo: dos despachadores simultáneos no la reclaman a la vez.
   *   2. SIN transacción: recorre la cascada y envía por los adaptadores (puede tardar: SMTP lento).
   *   3. Transacción corta: escribe el resultado (`sent`, reintento con retroceso o `failed`) solo
   *      si la ficha sigue siendo suya.
   *
   * Entrega AL MENOS UNA VEZ: si el proceso muere entre (2) y (3), el arrendamiento de `enviando`
   * vence y otra pasada la reintenta; el identificador de la notificación viaja como clave de
   * idempotencia (en el correo, `Message-ID`) para que el receptor pueda deduplicar. Estados y
   * transiciones: `notification-states.ts`.
   */
  async processNotification(
    notificationId: string,
    centerId: string,
  ): Promise<ProcessResult> {
    const startedAt = this.clock.now();
    const claim = await this.dbService.withTenant(centerId, (db) =>
      this.claimForDelivery(db, notificationId, centerId, startedAt),
    );
    if (claim.kind === 'settled') {
      return claim.result;
    }
    const attempt = await this.deliver(claim);
    return this.dbService.withTenant(centerId, (db) =>
      this.recordDelivery(db, claim, attempt),
    );
  }

  /** Condición de «se puede reclamar»: pendiente, o enviando con el arrendamiento vencido. */
  private claimable(now: Date) {
    return or(
      eq(notifications.status, NOTIFICATION_STATUS.PENDING),
      and(
        eq(notifications.status, NOTIFICATION_STATUS.SENDING),
        or(isNull(notifications.lockedUntil), lte(notifications.lockedUntil, now)),
      ),
    );
  }

  /** Resultado inmediato según el estado de la fila, o `undefined` si hay que despacharla. */
  private settledFromRow(
    row: {
      status: string;
      statusReason: string | null;
      channelEffective: string | null;
      lockedUntil: Date | null;
    },
    now: Date,
  ): SettledDispatch | undefined {
    if (isDeliveredStatus(row.status)) {
      return {
        kind: 'settled',
        result: { outcome: 'sent', channel: row.channelEffective ?? undefined },
      };
    }
    if (row.status === NOTIFICATION_STATUS.FAILED) {
      return { kind: 'settled', result: { outcome: 'failed' } };
    }
    if (
      row.status === NOTIFICATION_STATUS.SKIPPED ||
      row.status === NOTIFICATION_STATUS.CANCELLED
    ) {
      return {
        kind: 'settled',
        result: {
          outcome: row.status === NOTIFICATION_STATUS.SKIPPED ? 'skipped' : 'cancelled',
          reason: row.statusReason ?? undefined,
        },
      };
    }
    if (
      row.status === NOTIFICATION_STATUS.SENDING &&
      row.lockedUntil !== null &&
      row.lockedUntil.getTime() > now.getTime()
    ) {
      // La sostiene otra instancia: que vuelvan a mirarla cuando venza su arrendamiento.
      return {
        kind: 'settled',
        result: { outcome: 'deferred', until: row.lockedUntil.toISOString() },
      };
    }
    if (
      row.status !== NOTIFICATION_STATUS.PENDING &&
      row.status !== NOTIFICATION_STATUS.SENDING
    ) {
      return { kind: 'settled', result: { outcome: 'failed' } };
    }
    return undefined;
  }

  /** Fase 1: decide y reclama dentro de una transacción corta. */
  private async claimForDelivery(
    db: Database,
    notificationId: string,
    centerId: string,
    now: Date,
  ): Promise<ClaimedDelivery | SettledDispatch> {
    const [item] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, notificationId))
      .limit(1);
    if (!item) {
      return { kind: 'settled', result: { outcome: 'failed' } };
    }
    const settled = this.settledFromRow(item, now);
    if (settled) {
      return settled;
    }

    // Consentimiento AL DESPACHAR (D1b, SEG-07): cierra la carrera entre encolar y revocar (la
    // revocación no ve los avisos de una transacción que aún no confirmó) y cubre cualquier otra
    // pérdida de vigencia (p. ej. un aprendiz marcado después como menor de edad).
    if (item.recipientLearnerId) {
      const [learner] = await db
        .select({ consented: hasValidConsent() })
        .from(learners)
        .where(eq(learners.id, item.recipientLearnerId))
        .limit(1);
      if (!learner?.consented) {
        return this.finishWithoutSending(
          db,
          item.id,
          NOTIFICATION_STATUS.CANCELLED,
          NOTIFICATION_REASON.NO_VALID_CONSENT,
          now,
        );
      }
    }

    const payload = (item.payload ?? {}) as Record<string, unknown>;
    const critical = payload.critical === true;

    const [preference] = item.recipientUserId
      ? await db
          .select()
          .from(notificationPreferences)
          .where(eq(notificationPreferences.userId, item.recipientUserId))
          .limit(1)
      : [];

    // Preferencias de canal (RF-24, RN-11): se usan SOLO los canales que la persona habilitó, en su
    // orden; sin preferencia (o una lista vacía heredada), la cascada completa de RN-06. Rigen también
    // para los avisos críticos. Si con sus canales no hay por dónde avisarle (p. ej. dejó solo
    // WhatsApp y no hay teléfono) pero la cascada completa sí podría, se respeta su decisión: termina
    // `skipped` con motivo `preferencias`, en vez de agotar reintentos que nunca saldrían.
    const configuredChannels = Array.isArray(preference?.channels)
      ? (preference?.channels as string[])
      : null;
    const preferred =
      configuredChannels && configuredChannels.length > 0 ? configuredChannels : null;
    const [pushSubscription] = item.recipientUserId
      ? await db
          .select({ id: pushSubscriptions.id })
          .from(pushSubscriptions)
          .where(
            and(
              eq(pushSubscriptions.centerId, item.centerId),
              eq(pushSubscriptions.userId, item.recipientUserId),
            ),
          )
          .limit(1)
      : [];
    const pushReady = Boolean(pushSubscription);
    const possible = (channel: string): boolean => this.canAttempt(channel, item, pushReady);
    const order = (preferred ?? [...NOTIFICATION_CHANNELS]).filter(possible);
    if (
      preferred &&
      !preferred.some(possible) &&
      NOTIFICATION_CHANNELS.some(possible)
    ) {
      return this.finishWithoutSending(
        db,
        item.id,
        NOTIFICATION_STATUS.SKIPPED,
        NOTIFICATION_REASON.PREFERENCES,
        now,
      );
    }

    // Horario silencioso (RN-05): difiere lo no crítico; un aviso crítico sale igual y la excepción
    // queda registrada en la fila (`critico_ignora_silencio`; RF-24 y RNF-09).
    const wallClock = toColombiaWallClock(now);
    const inQuietHours = Boolean(
      preference?.quietHoursStart &&
        preference.quietHoursEnd &&
        isWithinQuietHours(preference.quietHoursStart, preference.quietHoursEnd, wallClock),
    );
    if (inQuietHours && !critical) {
      return this.defer(
        db,
        item.id,
        nextQuietWindowEnd(preference?.quietHoursEnd as string, wallClock),
        now,
      );
    }
    const exceptionReason = inQuietHours
      ? NOTIFICATION_REASON.CRITICAL_DURING_QUIET_HOURS
      : null;

    if (item.recipientEmail) {
      const [usage] = await db
        .select({ total: count() })
        .from(notifications)
        .where(
          and(
            eq(notifications.recipientEmail, item.recipientEmail),
            inArray(notifications.status, [...DELIVERED_STATUSES]),
            gte(notifications.updatedAt, new Date(now.getTime() - 3600_000)),
          ),
        );
      if ((usage?.total ?? 0) >= this.config.rateLimitPerHour) {
        return this.defer(db, item.id, new Date(now.getTime() + 3600_000), now);
      }
    }

    const token = randomUUID();
    const [claimed] = await db
      .update(notifications)
      .set({
        status: NOTIFICATION_STATUS.SENDING,
        lockedUntil: new Date(now.getTime() + this.config.sendLeaseSeconds * 1000),
        lockedBy: token,
        updatedAt: now,
      })
      .where(and(eq(notifications.id, item.id), this.claimable(now)))
      .returning();
    if (!claimed) {
      // Otra pasada la reclamó entre la lectura y el UPDATE: se informa según su estado actual.
      const [current] = await db
        .select()
        .from(notifications)
        .where(eq(notifications.id, item.id))
        .limit(1);
      return (
        (current ? this.settledFromRow(current, now) : undefined) ?? {
          kind: 'settled',
          result: {
            outcome: 'deferred',
            until: new Date(now.getTime() + 1000).toISOString(),
          },
        }
      );
    }

    const templates = await db
      .select({
        channel: notificationTemplates.channel,
        content: notificationTemplates.content,
        version: notificationTemplates.version,
      })
      .from(notificationTemplates)
      .where(
        and(
          eq(notificationTemplates.centerId, centerId),
          eq(notificationTemplates.type, claimed.type),
          inArray(notificationTemplates.channel, order),
          eq(notificationTemplates.status, 'vigente'),
        ),
      )
      .orderBy(desc(notificationTemplates.version));

    return {
      kind: 'claimed',
      id: claimed.id,
      centerId,
      token,
      type: claimed.type,
      attempts: claimed.attempts,
      retryCount: claimed.retryCount,
      recipientName: claimed.recipientName,
      recipientUserId: claimed.recipientUserId,
      recipientEmail: claimed.recipientEmail,
      recipientPhone: claimed.recipientPhone,
      payload,
      order,
      templates,
      exceptionReason,
    };
  }

  /** ¿Hay adaptador y destino para ese canal? (el correo usa el correo; los demás, el teléfono). */
  private canAttempt(
    channel: string,
    item: {
      recipientUserId: string | null;
      recipientEmail: string | null;
      recipientPhone: string | null;
    },
    pushReady: boolean,
  ): boolean {
    if (channel === 'push' && !pushReady) return false;
    return this.adapters.has(channel) && destinationFor(channel, item) !== null;
  }

  /**
   * Final sin envío (D1b): `skipped` (preferencias) o `cancelled` (consentimiento). Solo si la fila
   * sigue siendo reclamable: si otra pasada la tomó entretanto, decide ella.
   */
  private async finishWithoutSending(
    db: Database,
    notificationId: string,
    status: typeof NOTIFICATION_STATUS.SKIPPED | typeof NOTIFICATION_STATUS.CANCELLED,
    reason: NotificationReason,
    now: Date,
  ): Promise<SettledDispatch> {
    await db
      .update(notifications)
      .set({
        status,
        statusReason: reason,
        nextAttemptAt: null,
        lockedUntil: null,
        lockedBy: null,
        updatedAt: now,
      })
      .where(and(eq(notifications.id, notificationId), this.claimable(now)));
    return {
      kind: 'settled',
      result: {
        outcome: status === NOTIFICATION_STATUS.SKIPPED ? 'skipped' : 'cancelled',
        reason,
      },
    };
  }

  /** Aviso diferido: la hora del próximo intento queda en la base de datos (no en memoria). */
  private async defer(
    db: Database,
    notificationId: string,
    until: Date,
    now: Date,
  ): Promise<SettledDispatch> {
    await db
      .update(notifications)
      .set({
        status: NOTIFICATION_STATUS.PENDING,
        nextAttemptAt: until,
        lockedUntil: null,
        lockedBy: null,
        updatedAt: now,
      })
      .where(and(eq(notifications.id, notificationId), this.claimable(now)));
    return {
      kind: 'settled',
      result: { outcome: 'deferred', until: until.toISOString() },
    };
  }

  /** Fase 2: recorre la cascada SIN transacción ni acceso a la base de datos. */
  private async deliver(claim: ClaimedDelivery): Promise<DeliveryAttempt> {
    let attempts = claim.attempts;
    let lastError: string | null = null;

    for (const channel of claim.order) {
      const adapter = this.adapters.get(channel);
      const to = destinationFor(channel, claim);
      if (!adapter || !to) {
        lastError = `Canal ${channel} sin destino o sin adaptador`;
        continue;
      }
      attempts += 1;
      try {
        const rendered = this.render(claim, channel);
        await adapter.send({
          to,
          subject: rendered.subject,
          body: rendered.body,
          idempotencyKey: claim.id,
          centerId: claim.centerId,
          userId: claim.recipientUserId ?? undefined,
        });
        return { ok: true, channel, templateVersion: rendered.version, attempts };
      } catch (error) {
        lastError = `${channel}: ${error instanceof Error ? error.message : 'error'}`;
      }
    }
    return { ok: false, attempts, lastError };
  }

  /** Fase 3: escribe el resultado en una transacción corta, solo si la ficha sigue siendo nuestra. */
  private async recordDelivery(
    db: Database,
    claim: ClaimedDelivery,
    attempt: DeliveryAttempt,
  ): Promise<ProcessResult> {
    const finishedAt = this.clock.now();
    const stillOurs = and(
      eq(notifications.id, claim.id),
      eq(notifications.status, NOTIFICATION_STATUS.SENDING),
      eq(notifications.lockedBy, claim.token),
    );

    if (attempt.ok) {
      const written = await db
        .update(notifications)
        .set({
          status: NOTIFICATION_STATUS.SENT,
          statusReason: claim.exceptionReason,
          channelAttempted: attempt.channel,
          channelEffective: attempt.channel,
          templateVersion: attempt.templateVersion,
          attempts: attempt.attempts,
          lastError: null,
          lockedUntil: null,
          lockedBy: null,
          nextAttemptAt: null,
          updatedAt: finishedAt,
        })
        .where(stillOurs)
        .returning({ id: notifications.id });
      if (written.length === 0) {
        this.logger.warn(
          `La notificación ${claim.id} se envió pero su arrendamiento ya no era nuestro; otra pasada decide el estado final.`,
        );
      }
      return { outcome: 'sent', channel: attempt.channel };
    }

    const retryCount = claim.retryCount + 1;
    const exhausted = retryCount >= this.config.maxDeliveryRounds;
    const retryAt = exhausted
      ? null
      : new Date(
          finishedAt.getTime() + retryDelayMs(retryCount, this.config.retryBaseDelayMs),
        );
    const written = await db
      .update(notifications)
      .set({
        status: exhausted ? NOTIFICATION_STATUS.FAILED : NOTIFICATION_STATUS.PENDING,
        attempts: attempt.attempts,
        lastError: attempt.lastError,
        retryCount,
        nextAttemptAt: retryAt,
        lockedUntil: null,
        lockedBy: null,
        updatedAt: finishedAt,
      })
      .where(stillOurs)
      .returning({ id: notifications.id });
    if (written.length === 0) {
      this.logger.warn(
        `La notificación ${claim.id} falló pero su arrendamiento ya no era nuestro; otra pasada decide el estado final.`,
      );
      return {
        outcome: 'deferred',
        until: new Date(finishedAt.getTime() + this.config.sendLeaseSeconds * 1000).toISOString(),
      };
    }
    if (exhausted || retryAt === null) {
      return { outcome: 'failed' };
    }
    return { outcome: 'retry', until: retryAt.toISOString() };
  }

  private render(
    claim: ClaimedDelivery,
    channel: string,
  ): { subject: string; body: string; version: number } {
    const template = claim.templates.find((candidate) => candidate.channel === channel);
    const content =
      template?.content ?? DEFAULT_TEMPLATES[claim.type] ?? DEFAULT_TEMPLATES.generico;
    return {
      subject: DEFAULT_SUBJECTS[claim.type] ?? DEFAULT_SUBJECTS.generico,
      body: renderContent(content, { ...claim.payload, name: claim.recipientName ?? '' }),
      version: template?.version ?? 0,
    };
  }

  private tenant(actor: AuthenticatedUser): string {
    if (!actor.centerId) {
      throw new BadRequestException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }
}

/** Destino de un canal: el correo para `email`; el teléfono para los demás. `null` si no hay. */
function destinationFor(
  channel: string,
  recipient: {
    recipientUserId: string | null;
    recipientEmail: string | null;
    recipientPhone: string | null;
  },
): string | null {
  if (channel === 'push') return recipient.recipientUserId;
  return channel === 'email' ? recipient.recipientEmail : recipient.recipientPhone;
}

/** Horario silencioso en formato HH:MM (hora de Colombia, UTC-5). */
export function isWithinQuietHours(
  start: string,
  end: string,
  now: Date = toColombiaWallClock(new Date()),
): boolean {
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (startMin === endMin) {
    return false;
  }
  if (startMin < endMin) {
    return minutes >= startMin && minutes < endMin;
  }
  return minutes >= startMin || minutes < endMin;
}

/** Próximo fin del horario silencioso (instante real) a partir de una hora ya desplazada a UTC-5. */
export function nextQuietWindowEnd(
  end: string,
  now: Date = toColombiaWallClock(new Date()),
): Date {
  const [eh, em] = end.split(':').map(Number);
  const target = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), eh, em),
  );
  if (target.getTime() <= now.getTime()) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return new Date(target.getTime() + 5 * 3600 * 1000);
}
