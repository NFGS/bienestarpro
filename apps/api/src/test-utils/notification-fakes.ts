/**
 * Dobles de prueba del hub de notificaciones (paquete D1a). Sin dependencias del código de la
 * aplicación salvo sus tipos: un reloj manual, una cola falsa que imita el `jobId` de BullMQ y un
 * adaptador de correo programable. Permiten probar arrendamientos, reintentos y avisos diferidos
 * sin esperar ni fijar fechas.
 */
import { randomUUID } from 'node:crypto';
import type { JobsOptions } from 'bullmq';
import type {
  NotificationChannelAdapter,
  OutgoingMessage,
} from '../notifications/adapters';
import type { Clock } from '../notifications/clock';
import type {
  NotificationJobData,
  NotificationJobQueue,
} from '../notifications/notifications.relay';

/**
 * Reloj que solo avanza cuando la prueba lo manda. Arranca en la hora real del momento de la prueba
 * (no en una fecha fija): las filas que la base de datos fecha con `now()` quedan en el pasado del
 * reloj, como en producción.
 */
export class ManualClock implements Clock {
  private current: number;

  constructor(start: Date = new Date()) {
    this.current = start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  advance(milliseconds: number): void {
    this.current += milliseconds;
  }

  /**
   * Vuelve a la hora real. Las filas que la base de datos fecha con `now()` (p. ej. `created_at`)
   * nacen en tiempo real; un reloj atrasado o adelantado por una prueba anterior dejaría esas fechas
   * en su futuro o en un pasado que no corresponde. Llamar al empezar cada prueba.
   */
  syncWithRealTime(): void {
    this.current = Date.now();
  }
}

export interface RecordedAdd {
  name: string;
  data: NotificationJobData;
  opts: JobsOptions | undefined;
}

/**
 * Cola que se comporta como la de BullMQ respecto del `jobId`: si ya existe un trabajo con ese id,
 * el `add` se ignora. Sin `jobId` acepta duplicados (como BullMQ, que genera un id nuevo).
 * `attempts` guarda TODAS las llamadas a `add`, ignoradas o no; `accepted`, los trabajos que
 * quedaron en la cola.
 */
export class FakeJobQueue implements NotificationJobQueue {
  readonly attempts: RecordedAdd[] = [];
  readonly accepted = new Map<string, RecordedAdd>();
  /** Devuelve `true` para que la llamada número `callNumber` (desde 1) falle. */
  failWhen: ((callNumber: number) => boolean) | undefined;
  /** Se ejecuta en cada `add`, antes de aceptarlo: permite observar la base de datos en ese instante. */
  onAdd: ((entry: RecordedAdd) => Promise<void> | void) | undefined;

  async add(name: string, data: NotificationJobData, opts?: JobsOptions): Promise<unknown> {
    const entry: RecordedAdd = { name, data, opts };
    this.attempts.push(entry);
    await this.onAdd?.(entry);
    if (this.failWhen?.(this.attempts.length)) {
      throw new Error('Redis no disponible (simulado)');
    }
    const id = opts?.jobId ?? randomUUID();
    if (!this.accepted.has(id)) {
      this.accepted.set(id, entry);
    }
    return { id };
  }

  /** Simula que Redis perdió todos sus trabajos. */
  clear(): void {
    this.accepted.clear();
  }

  /** Ids de notificación de los trabajos aceptados. */
  acceptedNotificationIds(): string[] {
    return [...this.accepted.values()].map((entry) => entry.data.notificationId);
  }

  /** Cuántas veces se intentó encolar cada notificación (ignoradas incluidas). */
  attemptsPerNotification(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const entry of this.attempts) {
      counts.set(entry.data.notificationId, (counts.get(entry.data.notificationId) ?? 0) + 1);
    }
    return counts;
  }
}

/**
 * Adaptador de correo programable. Registra cada mensaje en `sent` (incluso los que fallan) y
 * delega en `onSend`, que puede esperar, lanzar o responder según el número de llamada.
 */
export class ScriptedEmailAdapter implements NotificationChannelAdapter {
  readonly channel = 'email' as const;
  readonly sent: OutgoingMessage[] = [];
  onSend: (message: OutgoingMessage, callNumber: number) => Promise<void> | void = () => undefined;

  async send(message: OutgoingMessage): Promise<{ providerId: string }> {
    this.sent.push(message);
    await this.onSend(message, this.sent.length);
    return { providerId: `prueba-${this.sent.length}` };
  }
}

/** Promesa que se resuelve desde fuera: la prueba decide cuándo sigue el adaptador bloqueado. */
export function deferred<T = void>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
