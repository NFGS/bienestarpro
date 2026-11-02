/**
 * Estados del hub de notificaciones (ADR-0004; paquete D1a, hallazgos L2 y L7).
 *
 * SEMÁNTICA DE ENTREGA: AL MENOS UNA VEZ
 *   Nada se pierde: toda notificación termina `sent` (o `failed` tras agotar los reintentos). A
 *   cambio, un corte entre el envío por el adaptador y la escritura del resultado puede repetir el
 *   envío. Para que el receptor pueda deduplicar, cada intento lleva el identificador de la
 *   notificación como clave de idempotencia (en el correo, el `Message-ID`).
 *
 * OUTBOX (una fila por acción de negocio; ver `NotificationsRelay`)
 *
 *   pendiente ──reclamar──▶ reclamado ──publicar──▶ publicado
 *       ▲                     │   ▲
 *       └──────── liberar ────┘   └── el arrendamiento venció: otra instancia lo reclama
 *
 *   - `pendiente`: la escribió el productor dentro de su transacción de negocio.
 *   - `reclamado`: una instancia del relay la sostiene hasta `claimed_until`. Si la instancia
 *     muere, el arrendamiento vence y otra la reclama; no se pierde ni se queda colgada.
 *   - `publicado`: TODAS sus notificaciones ya están en manos del mecanismo de entrega (trabajos
 *     en BullMQ o, sin Redis, la propia base de datos). Solo la instancia que la sostiene la
 *     marca, y solo después de encolar. Es terminal.
 *
 * NOTIFICACIÓN (una fila por destinatario)
 *
 *   pendiente ──reclamar──▶ enviando ──ok──────────────▶ sent ──▶ delivered ──▶ read
 *      ▲  │  (difiere)         │ │
 *      └──┘ next_attempt_at    │ └─ falló, quedan rondas ─▶ pendiente (retroceso exponencial)
 *      ▲                       └─── falló, sin rondas ───▶ failed
 *      └── el arrendamiento de `enviando` venció: se reclama otra vez
 *
 *   pendiente ──(despachador: ningún canal habilitado con destino)──▶ skipped    (D1b)
 *   pendiente ──(revocación, retiro o sin consentimiento vigente)───▶ cancelled  (D1b)
 *
 *   - `pendiente`: espera su turno. `next_attempt_at` NULL = disponible ya; con fecha = aviso
 *     diferido (horario silencioso o límite por hora) o reintento tras un fallo.
 *   - `enviando`: una instancia la sostiene hasta `locked_until` y SIN transacción abierta. Solo
 *     quien tiene la ficha `locked_by` puede escribir el resultado.
 *   - `sent`: un adaptador aceptó el mensaje. `delivered` y `read` los reservan los acuses de los
 *     proveedores (todavía no los escribe nadie).
 *   - `failed`: se agotaron las rondas de entrega. Terminal.
 *   - `skipped` (D1b, RF-24, RN-11): no se envió porque la persona deshabilitó todos los canales por
 *     los que se le podía avisar (motivo `preferencias`). Terminal: se respeta su decisión.
 *   - `cancelled` (D1b, RF-11, SEG-07): no se envió porque el aprendiz revocó su consentimiento, fue
 *     retirado o, al despacharla, ya no tenía consentimiento vigente. Terminal. Solo se cancela lo
 *     que aún no salió: `pendiente`, o `enviando` con el arrendamiento vencido; un envío en curso
 *     (arrendamiento vigente) ya no se puede detener.
 *
 * MOTIVOS (`notifications.status_reason`, códigos de `NOTIFICATION_REASON`)
 *   Explican un final sin envío (`skipped`, `cancelled`) o una EXCEPCIÓN registrada: un aviso crítico
 *   que salió durante el horario silencioso queda `sent` con `critico_ignora_silencio` (RN-05,
 *   RNF-09: «toda excepción queda registrada con su motivo»). Sin datos personales: son códigos de una
 *   lista cerrada, por eso viajan en el acuse (`NotificationAckDto.statusReason`).
 */
export const OUTBOX_STATUS = {
  PENDING: 'pendiente',
  CLAIMED: 'reclamado',
  PUBLISHED: 'publicado',
} as const;

export type OutboxStatus = (typeof OUTBOX_STATUS)[keyof typeof OUTBOX_STATUS];

export const NOTIFICATION_STATUS = {
  PENDING: 'pendiente',
  SENDING: 'enviando',
  SENT: 'sent',
  DELIVERED: 'delivered',
  READ: 'read',
  FAILED: 'failed',
  SKIPPED: 'skipped',
  CANCELLED: 'cancelled',
} as const;

export type NotificationStatus = (typeof NOTIFICATION_STATUS)[keyof typeof NOTIFICATION_STATUS];

/** Motivos de `notifications.status_reason` (D1b). Lista cerrada y sin datos personales. */
export const NOTIFICATION_REASON = {
  /** `skipped`: la persona deshabilitó todos los canales por los que se le podía avisar (RF-24, RN-11). */
  PREFERENCES: 'preferencias',
  /** `cancelled`: se revocó el consentimiento del aprendiz y no le queda otro vigente (RF-11, ADR-0011 D3). */
  CONSENT_REVOKED: 'consentimiento_revocado',
  /** `cancelled`: al despacharla, el aprendiz no tenía consentimiento vigente (p. ej. lo revocó mientras se encolaba). */
  NO_VALID_CONSENT: 'sin_consentimiento_vigente',
  /** `cancelled`: el aprendiz fue retirado (ADR-0011 D1). */
  LEARNER_RETIRED: 'aprendiz_retirado',
  /** `sent`: aviso crítico entregado durante el horario silencioso de la persona (excepción de RN-05). */
  CRITICAL_DURING_QUIET_HOURS: 'critico_ignora_silencio',
} as const;

export type NotificationReason = (typeof NOTIFICATION_REASON)[keyof typeof NOTIFICATION_REASON];

/** Transiciones válidas del outbox. Una transición a sí mismo es reintento (arrendamiento vencido). */
export const OUTBOX_TRANSITIONS: Readonly<Record<OutboxStatus, readonly OutboxStatus[]>> = {
  pendiente: ['reclamado'],
  reclamado: ['reclamado', 'publicado', 'pendiente'],
  publicado: [],
};

/** Transiciones válidas de una notificación. `pendiente → pendiente` es un aviso diferido. */
export const NOTIFICATION_TRANSITIONS: Readonly<
  Record<NotificationStatus, readonly NotificationStatus[]>
> = {
  pendiente: ['pendiente', 'enviando', 'skipped', 'cancelled'],
  // `enviando → cancelled` solo con el arrendamiento vencido (la fila vuelve a ser reclamable).
  enviando: ['enviando', 'sent', 'pendiente', 'failed', 'cancelled'],
  sent: ['delivered', 'read'],
  delivered: ['read'],
  read: [],
  failed: [],
  skipped: [],
  cancelled: [],
};

/** Estados en los que el mensaje ya salió: reintentar sería un duplicado. */
export const DELIVERED_STATUSES: readonly NotificationStatus[] = ['sent', 'delivered', 'read'];

export function isDeliveredStatus(status: string): boolean {
  return (DELIVERED_STATUSES as readonly string[]).includes(status);
}

export function canTransitionOutbox(from: string, to: string): boolean {
  return (OUTBOX_TRANSITIONS[from as OutboxStatus] ?? []).includes(to as OutboxStatus);
}

export function canTransitionNotification(from: string, to: string): boolean {
  return (NOTIFICATION_TRANSITIONS[from as NotificationStatus] ?? []).includes(
    to as NotificationStatus,
  );
}

/**
 * Espera antes del reintento número `retryCount` (1 = el primero): base, 2·base, 4·base…
 * Es el mismo retroceso exponencial que BullMQ aplicaba a los trabajos (`delay · 2^(n-1)`).
 */
export function retryDelayMs(retryCount: number, baseMs: number): number {
  return baseMs * 2 ** Math.max(0, retryCount - 1);
}

/** Hora de Colombia (UTC-5) expresada como si fuera UTC, para comparar contra horas locales. */
export function toColombiaWallClock(date: Date): Date {
  return new Date(date.getTime() - 5 * 3600 * 1000);
}
