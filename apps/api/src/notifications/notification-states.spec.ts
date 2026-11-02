import { describe, expect, it } from 'vitest';
import {
  DELIVERED_STATUSES,
  NOTIFICATION_REASON,
  NOTIFICATION_STATUS,
  NOTIFICATION_TRANSITIONS,
  OUTBOX_STATUS,
  OUTBOX_TRANSITIONS,
  canTransitionNotification,
  canTransitionOutbox,
  isDeliveredStatus,
  retryDelayMs,
  toColombiaWallClock,
} from './notification-states';

describe('Estados y transiciones del hub de notificaciones (D1a, L2)', () => {
  describe('outbox: pendiente → reclamado → publicado', () => {
    it('el camino normal pasa siempre por el arrendamiento: no se puede publicar sin haber reclamado', () => {
      expect(canTransitionOutbox('pendiente', 'reclamado')).toBe(true);
      expect(canTransitionOutbox('reclamado', 'publicado')).toBe(true);
      // Era el defecto de L2: la función marcaba `publicado` al reclamar.
      expect(canTransitionOutbox('pendiente', 'publicado')).toBe(false);
    });

    it('un reclamo vencido se repite (reclamado → reclamado) y una instancia viva puede liberar (reclamado → pendiente)', () => {
      expect(canTransitionOutbox('reclamado', 'reclamado')).toBe(true);
      expect(canTransitionOutbox('reclamado', 'pendiente')).toBe(true);
    });

    it('publicado es terminal', () => {
      expect(OUTBOX_TRANSITIONS.publicado).toEqual([]);
      for (const to of Object.values(OUTBOX_STATUS)) {
        expect(canTransitionOutbox('publicado', to)).toBe(false);
      }
    });
  });

  describe('notificación: pendiente → enviando → sent | pendiente | failed', () => {
    it('solo se envía después de reclamar: pendiente no pasa directo a sent', () => {
      expect(canTransitionNotification('pendiente', 'enviando')).toBe(true);
      expect(canTransitionNotification('enviando', 'sent')).toBe(true);
      expect(canTransitionNotification('pendiente', 'sent')).toBe(false);
      expect(canTransitionNotification('pendiente', 'failed')).toBe(false);
    });

    it('un aviso diferido sigue pendiente (con otra hora) y un envío caído se reclama de nuevo', () => {
      expect(canTransitionNotification('pendiente', 'pendiente')).toBe(true);
      expect(canTransitionNotification('enviando', 'enviando')).toBe(true);
    });

    it('un fallo con rondas pendientes vuelve a pendiente; sin rondas termina en failed', () => {
      expect(canTransitionNotification('enviando', 'pendiente')).toBe(true);
      expect(canTransitionNotification('enviando', 'failed')).toBe(true);
    });

    it('failed y read son terminales; sent solo avanza hacia delivered o read, nunca regresa a un envío', () => {
      expect(NOTIFICATION_TRANSITIONS.failed).toEqual([]);
      expect(NOTIFICATION_TRANSITIONS.read).toEqual([]);
      expect(canTransitionNotification('sent', 'delivered')).toBe(true);
      expect(canTransitionNotification('delivered', 'read')).toBe(true);
      expect(canTransitionNotification('sent', 'enviando')).toBe(false);
      expect(canTransitionNotification('sent', 'pendiente')).toBe(false);
      expect(canTransitionNotification('failed', 'pendiente')).toBe(false);
    });

    it('sent, delivered y read cuentan como «ya salió» (reintentar sería un duplicado)', () => {
      expect([...DELIVERED_STATUSES].sort()).toEqual(['delivered', 'read', 'sent']);
      expect(isDeliveredStatus('sent')).toBe(true);
      expect(isDeliveredStatus('enviando')).toBe(false);
      expect(isDeliveredStatus('failed')).toBe(false);
    });

    it('D1b: skipped (preferencias) y cancelled (consentimiento o retiro) salen de lo que aún no se envió y son terminales', () => {
      expect(canTransitionNotification('pendiente', 'skipped')).toBe(true);
      expect(canTransitionNotification('pendiente', 'cancelled')).toBe(true);
      expect(canTransitionNotification('enviando', 'cancelled')).toBe(true); // solo con el arrendamiento vencido
      expect(canTransitionNotification('sent', 'cancelled')).toBe(false); // lo que ya salió no se «cancela»
      expect(canTransitionNotification('failed', 'skipped')).toBe(false);
      expect(NOTIFICATION_TRANSITIONS.skipped).toEqual([]);
      expect(NOTIFICATION_TRANSITIONS.cancelled).toEqual([]);
      expect(isDeliveredStatus('skipped')).toBe(false);
      expect(isDeliveredStatus('cancelled')).toBe(false);
    });

    it('D1b: los motivos son una lista cerrada de códigos sin datos personales', () => {
      expect(Object.values(NOTIFICATION_REASON).sort()).toEqual([
        'aprendiz_retirado',
        'consentimiento_revocado',
        'critico_ignora_silencio',
        'preferencias',
        'sin_consentimiento_vigente',
      ]);
    });
  });

  it('las tablas cubren todos los estados y todo destino es un estado conocido', () => {
    const outboxStates = Object.values(OUTBOX_STATUS) as string[];
    expect(Object.keys(OUTBOX_TRANSITIONS).sort()).toEqual([...outboxStates].sort());
    for (const targets of Object.values(OUTBOX_TRANSITIONS)) {
      for (const target of targets) {
        expect(outboxStates).toContain(target);
      }
    }
    const notificationStates = Object.values(NOTIFICATION_STATUS) as string[];
    expect(Object.keys(NOTIFICATION_TRANSITIONS).sort()).toEqual([...notificationStates].sort());
    for (const targets of Object.values(NOTIFICATION_TRANSITIONS)) {
      for (const target of targets) {
        expect(notificationStates).toContain(target);
      }
    }
  });

  it('un estado desconocido no admite ninguna transición', () => {
    expect(canTransitionOutbox('retenido', 'publicado')).toBe(false);
    expect(canTransitionNotification('inventado', 'sent')).toBe(false);
  });

  it('el retroceso es exponencial: base, el doble, el cuádruple (como el de BullMQ)', () => {
    expect([1, 2, 3, 4].map((retry) => retryDelayMs(retry, 5_000))).toEqual([5_000, 10_000, 20_000, 40_000]);
    expect(retryDelayMs(0, 5_000)).toBe(5_000);
  });

  it('la hora de Colombia es UTC-5', () => {
    expect(toColombiaWallClock(new Date('2030-01-01T12:30:00Z')).toISOString()).toBe('2030-01-01T07:30:00.000Z');
  });
});
