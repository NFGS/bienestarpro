const HOUR_MS = 60 * 60 * 1000;

/** Fecha y hora de la reunión en hora de Colombia (UTC-5). */
export function formatWhen(date: Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
  }).format(date);
}

export function meetingEnd(start: Date, end: Date | null): Date {
  return end ?? new Date(start.getTime() + HOUR_MS);
}

/** Motivo registrado en el aviso crítico de una cancelación urgente. */
export const CRITICAL_REASON_URGENT_CANCELLATION = 'reunion_cancelada_proximas_24h';

/** Ventana en la que una cancelación es urgente: la reunión empieza dentro de 24 horas. */
export const URGENT_CANCELLATION_WINDOW_MS = 24 * HOUR_MS;

/**
 * La cancelación es urgente si la reunión empieza dentro de las próximas 24 horas o ya empezó.
 * Ignora el horario silencioso, no las preferencias ni el consentimiento.
 */
export function isUrgentCancellation(startsAt: Date, now: Date): boolean {
  return startsAt.getTime() - now.getTime() <= URGENT_CANCELLATION_WINDOW_MS;
}
