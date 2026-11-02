/**
 * Parámetros de ejecución del hub de notificaciones (D1a). Todos tienen un valor por defecto sensato;
 * se pueden ajustar por entorno (arrendamientos y reintentos) y las pruebas los sustituyen por valores
 * cortos con el token `NOTIFICATIONS_CONFIG`, sin dormir ni fijar fechas.
 *
 *   NOTIFICATIONS_OUTBOX_LEASE_SECONDS  (60)   cuánto sostiene el relay una fila del outbox
 *   NOTIFICATIONS_SEND_LEASE_SECONDS    (120)  cuánto sostiene el despachador una notificación `enviando`
 *   NOTIFICATIONS_MAX_ATTEMPTS          (3)    rondas de entrega antes de marcar `failed`
 *   NOTIFICATIONS_RETRY_BASE_SECONDS    (5)    espera del primer reintento; se duplica en cada ronda
 */
export interface NotificationsConfig {
  /** Segundos que una instancia del relay sostiene una fila `reclamado` antes de que otra pueda reclamarla. */
  readonly outboxLeaseSeconds: number;
  /** Segundos que una instancia sostiene una notificación `enviando` (debe superar el peor envío). */
  readonly sendLeaseSeconds: number;
  /** Rondas de entrega (cada una recorre la cascada de canales) antes de dar la notificación por fallida. */
  readonly maxDeliveryRounds: number;
  /** Espera del primer reintento en milisegundos; se duplica en cada ronda. */
  readonly retryBaseDelayMs: number;
  /** Mensajes por hora a un mismo correo antes de diferir los siguientes (RF-24, anti-saturación). */
  readonly rateLimitPerHour: number;
  /** Filas del outbox que el relay reclama por pasada. */
  readonly relayBatchSize: number;
  /** Notificaciones que el modo directo despacha por lote. */
  readonly sweepBatchSize: number;
  /** Lotes máximos del modo directo por pasada (acota el trabajo de un ciclo). */
  readonly sweepMaxBatches: number;
  /** Espera máxima de un `queue.add` antes de darlo por fallido (Redis caído no cuelga el ciclo). */
  readonly enqueueTimeoutMs: number;
  /** Nombre de la cola de BullMQ. Las pruebas usan uno propio para no competir por trabajos ajenos. */
  readonly queueName: string;
  /**
   * Con cola: una notificación pendiente que lleva este tiempo vencida sin avanzar se considera
   * perdida (p. ej. Redis perdió el trabajo) y se vuelve a encolar. El `jobId` evita duplicados.
   */
  readonly rescueAfterSeconds: number;
}

export const DEFAULT_NOTIFICATIONS_CONFIG: NotificationsConfig = {
  outboxLeaseSeconds: 60,
  sendLeaseSeconds: 120,
  maxDeliveryRounds: 3,
  retryBaseDelayMs: 5_000,
  rateLimitPerHour: 10,
  relayBatchSize: 20,
  sweepBatchSize: 50,
  sweepMaxBatches: 20,
  enqueueTimeoutMs: 15_000,
  queueName: 'notifications',
  rescueAfterSeconds: 600,
};

/** Token de inyección de la configuración del hub. */
export const NOTIFICATIONS_CONFIG = Symbol('NOTIFICATIONS_CONFIG');

function integerFromEnv(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
  fallback: number,
  min: number,
  max: number,
  multiplier = 1,
): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name}: debe ser un entero entre ${min} y ${max} (valor recibido: «${raw}»).`);
  }
  return value * multiplier;
}

/** Lee la configuración del entorno. Un valor inválido detiene el arranque con un mensaje claro. */
export function loadNotificationsConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): NotificationsConfig {
  const defaults = DEFAULT_NOTIFICATIONS_CONFIG;
  return {
    ...defaults,
    outboxLeaseSeconds: integerFromEnv(
      env,
      'NOTIFICATIONS_OUTBOX_LEASE_SECONDS',
      defaults.outboxLeaseSeconds,
      1,
      3600,
    ),
    sendLeaseSeconds: integerFromEnv(
      env,
      'NOTIFICATIONS_SEND_LEASE_SECONDS',
      defaults.sendLeaseSeconds,
      1,
      3600,
    ),
    maxDeliveryRounds: integerFromEnv(
      env,
      'NOTIFICATIONS_MAX_ATTEMPTS',
      defaults.maxDeliveryRounds,
      1,
      20,
    ),
    retryBaseDelayMs: integerFromEnv(
      env,
      'NOTIFICATIONS_RETRY_BASE_SECONDS',
      defaults.retryBaseDelayMs,
      1,
      3600,
      1000,
    ),
  };
}
