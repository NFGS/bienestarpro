/**
 * Reloj inyectable del hub de notificaciones (puerto `Clock` del hallazgo L11, solo donde rinde).
 *
 * El despachador y el relay deciden con él los arrendamientos, los avisos diferidos (horario
 * silencioso, límite por hora) y los reintentos. En producción es la hora del sistema; las pruebas
 * lo sustituyen por un reloj manual (`test-utils/manual-clock.ts`) para avanzar el tiempo sin
 * esperar ni fijar fechas.
 */
export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** Token de inyección del reloj del hub de notificaciones. */
export const NOTIFICATIONS_CLOCK = Symbol('NOTIFICATIONS_CLOCK');
