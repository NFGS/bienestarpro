import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import {
  DelayedError,
  Queue,
  UnrecoverableError,
  Worker,
  type Job,
  type JobsOptions,
} from 'bullmq';
import { and, asc, eq, isNull, lte, or, sql } from 'drizzle-orm';
import IORedis from 'ioredis';
import { isProductionEnv } from '../config/env.validation';
import { DbService } from '../db/db.module';
import { notifications } from '../db/schema';
import { errorSummary, serializeError } from '../logging/sanitize';
import { NOTIFICATIONS_CLOCK, SystemClock } from './clock';
import type { Clock } from './clock';
import { NOTIFICATION_STATUS } from './notification-states';
import { NOTIFICATIONS_CONFIG, loadNotificationsConfig } from './notifications.config';
import type { NotificationsConfig } from './notifications.config';
import { NotificationsService } from './notifications.service';

export interface NotificationJobData {
  notificationId: string;
  centerId: string;
}

/**
 * Lo único que el relay necesita de la cola. `Queue` de BullMQ lo cumple tal cual; las pruebas
 * lo sustituyen con `NotificationsRelay.useQueue` (cola falsa o una cola real con otro nombre).
 */
export interface NotificationJobQueue {
  add(name: string, data: NotificationJobData, opts?: JobsOptions): Promise<unknown>;
}

interface ClaimedOutbox {
  id: string;
  center_id: string;
}

/** Opciones de una pasada. Sin ellas el relay trabaja con todos los centros (producción). */
export interface RelayTickOptions {
  /**
   * Limita la pasada a esos centros. Sirve a las pruebas, que comparten base de datos y no deben
   * reclamar el outbox de otro archivo; el temporizador de producción nunca lo usa.
   */
  centerIds?: readonly string[];
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `NULL` (todos) o un literal `'{id,id}'::uuid[]`; solo acepta UUID, así que no hay nada que escapar. */
function uuidArray(ids?: readonly string[]) {
  if (ids === undefined) {
    return sql`null::uuid[]`;
  }
  for (const id of ids) {
    if (!UUID_PATTERN.test(id)) {
      throw new Error('Identificador de centro inválido');
    }
  }
  return sql`${`{${ids.join(',')}}`}::uuid[]`;
}

const JOB_NAME = 'send';
const TICK_INTERVAL_MS = 10_000;
const FIRST_TICK_DELAY_MS = 1_500;
/** Un mismo error de conexión se escribe como mucho una vez cada tanto (Redis caído repite el error cada ~2 s). */
const ERROR_LOG_INTERVAL_MS = 30_000;

/**
 * Relay del outbox (ADR-0004; D1a, hallazgo L2): reclama filas de `outbox` de todos los centros
 * y entrega cada notificación al mecanismo de envío. Con REDIS_URL, publica un trabajo BullMQ por
 * notificación; sin ella, el modo directo (solo desarrollo) usa la base de datos como cola.
 *
 * ARRENDAMIENTO, NO MARCA DEFINITIVA
 *   El reclamo (`claim_pending_outbox`, SECURITY DEFINER con SKIP LOCKED) pone la fila en
 *   `reclamado` con `claimed_until` y la instancia que la sostiene. `publicado` solo se marca
 *   DESPUÉS de encolar TODAS sus notificaciones (`mark_outbox_published`, que exige seguir siendo
 *   la dueña). Si el proceso muere, o `queue.add` falla, la fila sigue `reclamado`: al vencer el
 *   arrendamiento (o al liberarla, si la instancia sigue viva) otra pasada la reclama. Nada se
 *   pierde ni se queda colgado.
 *
 * SIN DUPLICADOS
 *   El trabajo se encola con `jobId` = id de la notificación: BullMQ ignora los ids repetidos,
 *   así que volver a encolar (reclamo repetido tras un corte) no duplica el trabajo. El worker
 *   conserva además la comprobación de estado del despachador, porque `removeOnComplete` libera
 *   ids con el tiempo.
 *
 * REINTENTOS Y AVISOS DIFERIDOS
 *   Los decide el despachador (`NotificationsService.processNotification`) y quedan en la base de
 *   datos (`next_attempt_at`, `retry_count`): el worker mueve el trabajo a «demorado» hasta esa
 *   hora y el modo directo lo vuelve a tomar cuando vence. Misma semántica de estados en ambos modos.
 *
 * RESCATE
 *   Con cola, una notificación pendiente que lleva `rescueAfterSeconds` vencida sin avanzar (p. ej.
 *   Redis perdió el trabajo, o falló 3 veces por una caída de la base de datos) se vuelve a encolar.
 *
 * REGLA DE MÓDULOS (ADR-0019, regla 3: «los avisos ya encolados se entregan»): este relay NO
 * consulta `center_modules` a propósito. Un aviso entra al outbox cuando una persona actúa
 * (convoca, publica, invita) con el módulo activo; si el módulo se apaga después, el aviso ya
 * comprometido se entrega igual, porque frenarlo dejaría convocatorias a medias y avisos que el
 * centro creyó enviados. Apagar un módulo detiene lo NUEVO, no lo ya encolado:
 *   - HTTP: lo detiene `ModuleEnabledGuard` antes de que nadie pueda encolar más.
 *   - Trabajos que generan avisos por sí solos (`MeetingsScheduler`): comprueban el módulo antes
 *     de encolar, ver `MeetingsService.runReminders`.
 * Quien agregue un trabajo periódico nuevo debe elegir uno de los dos caminos, y
 * `module-gate.architecture.spec.ts` obliga a registrarlo. La prueba de esta regla es
 * `notifications.modules.integration.spec.ts`.
 */
@Injectable()
export class NotificationsRelay implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsRelay.name);
  private readonly clock: Clock;
  private readonly config: NotificationsConfig;
  /** Identifica a esta instancia como dueña de sus reclamos (`outbox.claimed_by`). */
  readonly instanceId = `${hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
  private connection?: IORedis;
  private queue?: NotificationJobQueue;
  private bullQueue?: Queue<NotificationJobData>;
  private worker?: Worker<NotificationJobData>;
  private timer?: NodeJS.Timeout;
  private firstTick?: NodeJS.Timeout;
  private inFlight?: Promise<number>;
  private readonly lastErrorLogAt = new Map<string, number>();

  constructor(
    private readonly dbService: DbService,
    private readonly notifications: NotificationsService,
    @Optional() @Inject(NOTIFICATIONS_CLOCK) clock?: Clock,
    @Optional() @Inject(NOTIFICATIONS_CONFIG) config?: NotificationsConfig,
  ) {
    this.clock = clock ?? new SystemClock();
    this.config = config ?? loadNotificationsConfig();
  }

  onModuleInit(): void {
    const url = process.env.REDIS_URL;
    if (url) {
      this.startQueue(url);
    } else if (isProductionEnv(process.env)) {
      // La validación de arranque (`validateEnv`) ya exige REDIS_URL en producción; esto es el
      // seguro de última línea: sin cola el hub no tiene reintentos distribuidos ni rescate.
      throw new Error(
        'REDIS_URL es obligatoria en producción: sin ella el relay de notificaciones trabajaría en modo directo (solo para desarrollo).',
      );
    } else {
      this.logger.warn('REDIS_URL no configurada: modo directo');
    }

    const autoStart = process.env.NOTIFICATIONS_RELAY_ENABLED !== 'false';
    if (autoStart) {
      this.timer = setInterval(() => this.tickSafely(), TICK_INTERVAL_MS);
      this.firstTick = setTimeout(() => this.tickSafely(), FIRST_TICK_DELAY_MS);
    }
  }

  /**
   * Apagado ordenado: detiene el temporizador, espera la pasada en curso, libera las filas que esta
   * instancia aún sostiene (no quedan colgadas hasta que venza el arrendamiento) y cierra la cola.
   */
  async onModuleDestroy(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
    }
    if (this.firstTick) {
      clearTimeout(this.firstTick);
    }
    await this.inFlight?.catch(() => undefined);
    await this.release().catch((error) => {
      this.logger.warn(
        `No se pudieron liberar las filas del outbox al apagar: ${serializeError(error).message}`,
      );
    });
    await this.worker?.close().catch(() => undefined);
    await this.bullQueue?.close().catch(() => undefined);
    await this.connection?.quit().catch(() => undefined);
  }

  /** Solo pruebas: sustituye la cola de BullMQ (o la ausencia de cola) por otra implementación. */
  useQueue(queue: NotificationJobQueue | undefined): void {
    this.queue = queue;
  }

  private startQueue(url: string): void {
    try {
      this.connection = new IORedis(url, { maxRetriesPerRequest: null });
      this.bullQueue = new Queue<NotificationJobData>(this.config.queueName, {
        connection: this.connection,
      });
      this.queue = this.bullQueue;
      this.worker = new Worker<NotificationJobData>(
        this.config.queueName,
        async (job) => this.handleJob(job),
        { connection: this.connection, concurrency: 4 },
      );
      // Sin 'error' en un EventEmitter Node lanza la excepción y tumba el proceso: los tres
      // listeners son obligatorios. Los mensajes llevan identificadores, nunca destinatarios.
      this.bullQueue.on('error', (error) => this.logThrottled('queue', 'La cola de notificaciones reportó un error', error));
      this.worker.on('error', (error) => this.logThrottled('worker', 'El worker de notificaciones reportó un error', error));
      this.worker.on('failed', (job, error) => {
        this.logger.error(`El trabajo ${job?.id ?? '?'} falló: ${serializeError(error).message}`);
      });
    } catch (error) {
      this.logger.warn(
        `BullMQ no disponible, se usa el modo directo: ${serializeError(error).message}`,
      );
      this.queue = undefined;
      this.bullQueue = undefined;
      this.worker = undefined;
    }
  }

  private logThrottled(key: string, message: string, error: unknown): void {
    const now = Date.now();
    const last = this.lastErrorLogAt.get(key) ?? 0;
    if (now - last < ERROR_LOG_INTERVAL_MS) {
      return;
    }
    this.lastErrorLogAt.set(key, now);
    this.logger.error(`${message}: ${errorSummary(error)}`);
  }

  private tickSafely(): void {
    void this.tick().catch((error) => {
      const failure = serializeError(error);
      this.logger.error(`Falló el ciclo del relay: ${errorSummary(error)}`, failure.stack);
    });
  }

  /**
   * Una pasada del relay: reclama, entrega y publica el outbox y, según el modo, barre lo que
   * toca (modo directo) o rescata lo que se perdió (con cola). Público para pruebas. Una sola
   * pasada a la vez por instancia (el temporizador no se solapa consigo mismo); entre instancias
   * lo garantiza el reclamo en la base de datos. Devuelve cuántas notificaciones manejó.
   */
  async tick(options: RelayTickOptions = {}): Promise<number> {
    if (this.inFlight) {
      return 0;
    }
    this.inFlight = this.runCycle(options.centerIds);
    try {
      return await this.inFlight;
    } finally {
      this.inFlight = undefined;
    }
  }

  private async runCycle(centerIds?: readonly string[]): Promise<number> {
    let handled = 0;
    const claimed = await this.claimOutbox(centerIds);
    const unpublished = new Set(claimed.map((box) => box.id));
    try {
      for (const box of claimed) {
        handled += await this.publishRow(box);
        unpublished.delete(box.id);
      }
    } catch (error) {
      // La fila que falló y las que ni se intentaron vuelven a `pendiente` de inmediato; si ni
      // siquiera se pueden liberar, las recupera el vencimiento del arrendamiento.
      this.logger.error(
        `No se pudo encolar el outbox: ${serializeError(error).message}. Se reintentará en la próxima pasada.`,
      );
      await this.release([...unpublished]).catch(() => undefined);
    }
    handled += this.queue
      ? await this.rescueStale(centerIds)
      : await this.sweepDue(centerIds);
    return handled;
  }

  // ---------- outbox ----------

  private async claimOutbox(centerIds?: readonly string[]): Promise<ClaimedOutbox[]> {
    const now = this.clock.now().toISOString();
    const rows = (await this.dbService.db.execute(
      sql`select * from claim_pending_outbox(
        ${this.config.relayBatchSize}::integer,
        ${this.config.outboxLeaseSeconds}::integer,
        ${this.instanceId}::text,
        ${now}::timestamptz,
        ${uuidArray(centerIds)})`,
    )) as unknown as ClaimedOutbox[];
    return Array.isArray(rows) ? rows : [];
  }

  /**
   * Entrega al mecanismo de envío TODAS las notificaciones de la fila y solo entonces la marca
   * `publicado`. Si algo lanza, la fila queda `reclamado` y la llamadora la libera.
   */
  private async publishRow(box: ClaimedOutbox): Promise<number> {
    let handled = 0;
    if (this.queue) {
      const now = this.clock.now();
      const pending = await this.dbService.withTenant(box.center_id, (db) =>
        db
          .select({ id: notifications.id, nextAttemptAt: notifications.nextAttemptAt })
          .from(notifications)
          .where(
            and(
              eq(notifications.outboxId, box.id),
              or(
                eq(notifications.status, NOTIFICATION_STATUS.PENDING),
                // Una pasada anterior murió enviando: su arrendamiento ya venció.
                and(
                  eq(notifications.status, NOTIFICATION_STATUS.SENDING),
                  or(isNull(notifications.lockedUntil), lte(notifications.lockedUntil, now)),
                ),
              ),
            ),
          )
          .orderBy(asc(notifications.createdAt)),
      );
      for (const row of pending) {
        await this.enqueueJob(row.id, box.center_id, row.nextAttemptAt);
        handled += 1;
      }
    }
    // Sin cola (modo directo) la base de datos es la cola: las notificaciones ya están `pendiente`
    // y las toma el barrido; no hay nada que encolar antes de publicar.
    await this.markPublished(box.id);
    return handled;
  }

  /** `jobId` = id de la notificación: BullMQ ignora los ids repetidos, así que reencolar no duplica. */
  private async enqueueJob(
    notificationId: string,
    centerId: string,
    notBefore: Date | null,
  ): Promise<void> {
    const queue = this.queue;
    if (!queue) {
      return;
    }
    const delay = notBefore ? Math.max(0, notBefore.getTime() - this.clock.now().getTime()) : 0;
    await this.withTimeout(
      queue.add(
        JOB_NAME,
        { notificationId, centerId },
        {
          jobId: notificationId,
          ...(delay > 0 ? { delay } : {}),
          // Solo para fallos de infraestructura (p. ej. base de datos caída): los reintentos de
          // entrega y los avisos diferidos los decide el despachador y quedan en la base de datos.
          attempts: 3,
          backoff: { type: 'exponential', delay: 5_000 },
          removeOnComplete: 200,
          // Un trabajo agotado libera su id: el rescate puede volver a encolarlo.
          removeOnFail: true,
        },
      ),
      this.config.enqueueTimeoutMs,
    );
  }

  private async withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Tiempo de espera agotado al encolar (${ms} ms)`)),
        ms,
      );
    });
    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async markPublished(outboxId: string): Promise<void> {
    const rows = (await this.dbService.db.execute(
      sql`select mark_outbox_published(
        ${outboxId}::uuid,
        ${this.instanceId}::text,
        ${this.clock.now().toISOString()}::timestamptz) as published`,
    )) as unknown as { published: boolean }[];
    if (rows[0]?.published !== true) {
      // Otra instancia la reclamó tras vencer nuestro arrendamiento: ella la publicará.
      this.logger.warn(
        `La fila ${outboxId} del outbox ya no era de esta instancia al publicarla; la publica quien la reclamó.`,
      );
    }
  }

  /** Libera las filas que esta instancia sostiene (todas, o solo `ids`). Devuelve cuántas liberó. */
  async release(ids?: readonly string[]): Promise<number> {
    if (ids !== undefined && ids.length === 0) {
      return 0;
    }
    const rows = (await this.dbService.db.execute(
      sql`select release_outbox(${this.instanceId}::text, ${uuidArray(ids)}) as released`,
    )) as unknown as { released: number }[];
    return rows[0]?.released ?? 0;
  }

  // ---------- notificaciones que ya tocan ----------

  /**
   * `staleBefore` solo se usa para el rescate (ver `list_due_notifications`): sin él, las
   * notificaciones sin hora de intento están disponibles ya.
   */
  private async listDue(
    dueBefore: Date,
    limit: number,
    centerIds?: readonly string[],
    staleBefore?: Date,
  ): Promise<{ id: string; center_id: string }[]> {
    const rows = (await this.dbService.db.execute(
      sql`select * from list_due_notifications(
        ${limit}::integer,
        ${dueBefore.toISOString()}::timestamptz,
        ${uuidArray(centerIds)},
        ${staleBefore ? staleBefore.toISOString() : null}::timestamptz)`,
    )) as unknown as { id: string; center_id: string }[];
    return Array.isArray(rows) ? rows : [];
  }

  /**
   * MODO DIRECTO (sin Redis): despacha lo que ya toca. La base de datos es la cola: las
   * notificaciones nuevas, los avisos diferidos cuya hora llegó, los reintentos vencidos y los
   * `enviando` con el arrendamiento vencido. Misma semántica de estados que con cola.
   */
  private async sweepDue(centerIds?: readonly string[]): Promise<number> {
    const seen = new Set<string>();
    let handled = 0;
    for (let batch = 0; batch < this.config.sweepMaxBatches; batch += 1) {
      const due = (
        await this.listDue(this.clock.now(), this.config.sweepBatchSize, centerIds)
      ).filter((item) => !seen.has(item.id));
      if (due.length === 0) {
        break;
      }
      for (const item of due) {
        seen.add(item.id);
        try {
          await this.notifications.processNotification(item.id, item.center_id);
          handled += 1;
        } catch (error) {
          this.logger.error(
            `No se pudo despachar la notificación ${item.id}: ${serializeError(error).message}`,
          );
        }
      }
    }
    return handled;
  }

  /**
   * CON COLA: vuelve a encolar lo pendiente que lleva `rescueAfterSeconds` vencido sin avanzar. Si
   * el trabajo sigue vivo en Redis el `jobId` hace que el reencolado se ignore.
   */
  private async rescueStale(centerIds?: readonly string[]): Promise<number> {
    const cutoff = new Date(this.clock.now().getTime() - this.config.rescueAfterSeconds * 1000);
    const stale = await this.listDue(cutoff, this.config.sweepBatchSize, centerIds, cutoff);
    let handled = 0;
    for (const item of stale) {
      try {
        await this.enqueueJob(item.id, item.center_id, null);
        handled += 1;
      } catch (error) {
        this.logger.error(
          `No se pudo rescatar la notificación ${item.id}: ${serializeError(error).message}`,
        );
        break;
      }
    }
    return handled;
  }

  // ---------- worker ----------

  private async handleJob(job: Job<NotificationJobData>): Promise<void> {
    const result = await this.notifications.processNotification(
      job.data.notificationId,
      job.data.centerId,
    );
    if ((result.outcome === 'deferred' || result.outcome === 'retry') && result.until && job.token) {
      // Hora persistida por el despachador en `next_attempt_at`; no gasta un intento del trabajo.
      await job.moveToDelayed(new Date(result.until).getTime(), job.token);
      throw new DelayedError();
    }
    if (result.outcome === 'failed') {
      // Terminal: reintentar el trabajo no cambiaría nada.
      throw new UnrecoverableError('La notificación agotó los canales disponibles');
    }
  }
}
