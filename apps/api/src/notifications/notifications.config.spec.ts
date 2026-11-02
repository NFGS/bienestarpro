import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFICATIONS_CONFIG, loadNotificationsConfig } from './notifications.config';

describe('Configuración de ejecución del hub de notificaciones', () => {
  it('sin variables usa los valores por defecto', () => {
    expect(loadNotificationsConfig({})).toEqual(DEFAULT_NOTIFICATIONS_CONFIG);
    expect(DEFAULT_NOTIFICATIONS_CONFIG).toMatchObject({
      outboxLeaseSeconds: 60,
      sendLeaseSeconds: 120,
      maxDeliveryRounds: 3,
      retryBaseDelayMs: 5_000,
    });
  });

  it('lee los arrendamientos y los reintentos del entorno (los segundos pasan a milisegundos)', () => {
    const config = loadNotificationsConfig({
      NOTIFICATIONS_OUTBOX_LEASE_SECONDS: '5',
      NOTIFICATIONS_SEND_LEASE_SECONDS: '7',
      NOTIFICATIONS_MAX_ATTEMPTS: '4',
      NOTIFICATIONS_RETRY_BASE_SECONDS: '2',
    });
    expect(config).toMatchObject({
      outboxLeaseSeconds: 5,
      sendLeaseSeconds: 7,
      maxDeliveryRounds: 4,
      retryBaseDelayMs: 2_000,
    });
  });

  it.each([
    ['NOTIFICATIONS_OUTBOX_LEASE_SECONDS', '0'],
    ['NOTIFICATIONS_OUTBOX_LEASE_SECONDS', '99999'],
    ['NOTIFICATIONS_SEND_LEASE_SECONDS', 'rápido'],
    ['NOTIFICATIONS_MAX_ATTEMPTS', '0'],
    ['NOTIFICATIONS_RETRY_BASE_SECONDS', '1.5'],
  ])('rechaza %s=%s nombrando la variable', (name, value) => {
    expect(() => loadNotificationsConfig({ [name]: value })).toThrow(name);
  });

  it('un valor vacío cuenta como ausente', () => {
    expect(loadNotificationsConfig({ NOTIFICATIONS_MAX_ATTEMPTS: '  ' }).maxDeliveryRounds).toBe(3);
  });
});
