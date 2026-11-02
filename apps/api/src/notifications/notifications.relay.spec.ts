import { DelayedError, UnrecoverableError } from 'bullmq';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DbService } from '../db/db.module';
import { ManualClock } from '../test-utils/notification-fakes';
import { DEFAULT_NOTIFICATIONS_CONFIG } from './notifications.config';
import { NotificationsRelay } from './notifications.relay';
import type { NotificationsService, ProcessResult } from './notifications.service';

const CONFIG = { ...DEFAULT_NOTIFICATIONS_CONFIG, queueName: 'notifications-d1a-unit' };
const REDIS_URL = process.env.REDIS_URL;

interface JobStub {
  data: { notificationId: string; centerId: string };
  token?: string;
  moveToDelayed: ReturnType<typeof vi.fn>;
}

function relayWith(result: ProcessResult) {
  const processNotification = vi.fn(async () => result);
  // Solo el apagado toca la base de datos (libera filas): un doble que no libera nada.
  const dbService = { db: { execute: vi.fn(async () => [{ released: 0 }]) } };
  const relay = new NotificationsRelay(
    dbService as unknown as DbService,
    { processNotification } as unknown as NotificationsService,
    new ManualClock(),
    CONFIG,
  );
  const run = (job: JobStub) =>
    (relay as unknown as { handleJob(job: JobStub): Promise<void> }).handleJob(job);
  return { relay, run, processNotification };
}

const job = (token = 'ficha-1'): JobStub => ({
  data: { notificationId: 'n-1', centerId: 'c-1' },
  token,
  moveToDelayed: vi.fn(async () => undefined),
});

/**
 * Unitarias del relay que no necesitan base de datos: cómo el worker traduce el resultado del
 * despachador a semántica de BullMQ, los listeners de error (sin ellos un 'error' tumba el proceso)
 * y la exigencia de REDIS_URL en producción.
 */
describe('NotificationsRelay (unitarias)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('worker: resultado del despachador → semántica de BullMQ', () => {
    it('enviada: el trabajo termina sin moverse ni fallar', async () => {
      const { run, processNotification } = relayWith({ outcome: 'sent', channel: 'email' });
      const stub = job();
      await expect(run(stub)).resolves.toBeUndefined();
      expect(processNotification).toHaveBeenCalledWith('n-1', 'c-1');
      expect(stub.moveToDelayed).not.toHaveBeenCalled();
    });

    it.each(['deferred', 'retry'] as const)(
      '%s: el trabajo pasa a demorado hasta la hora persistida y no gasta un intento (DelayedError)',
      async (outcome) => {
        const until = '2031-01-01T10:00:00.000Z';
        const { run } = relayWith({ outcome, until });
        const stub = job('ficha-9');
        await expect(run(stub)).rejects.toBeInstanceOf(DelayedError);
        expect(stub.moveToDelayed).toHaveBeenCalledWith(new Date(until).getTime(), 'ficha-9');
      },
    );

    it('fallo terminal: UnrecoverableError, para que BullMQ no repita un trabajo que ya no puede cambiar', async () => {
      const { run } = relayWith({ outcome: 'failed' });
      await expect(run(job())).rejects.toBeInstanceOf(UnrecoverableError);
    });

    it('sin ficha del worker no se puede demorar: termina y deja la hora en la base de datos (la recoge el rescate)', async () => {
      const { run } = relayWith({ outcome: 'deferred', until: '2031-01-01T10:00:00.000Z' });
      const stub: JobStub = { ...job(), token: undefined };
      await expect(run(stub)).resolves.toBeUndefined();
      expect(stub.moveToDelayed).not.toHaveBeenCalled();
    });
  });

  describe('arranque', () => {
    it('en producción sin REDIS_URL el relay se niega a arrancar en modo directo', () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('REDIS_URL', '');
      const { relay } = relayWith({ outcome: 'sent' });
      expect(() => relay.onModuleInit()).toThrow(/REDIS_URL es obligatoria en producción/);
    });

    it('fuera de producción sin REDIS_URL trabaja en modo directo, sin cola ni worker', () => {
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('REDIS_URL', '');
      const { relay } = relayWith({ outcome: 'sent' });
      relay.onModuleInit();
      const internals = relay as unknown as { queue?: unknown; worker?: unknown };
      expect(internals.queue).toBeUndefined();
      expect(internals.worker).toBeUndefined();
    });

    it.skipIf(!REDIS_URL)(
      'con Redis registra los listeners de error de la cola y del worker: un evento «error» no tumba el proceso',
      async () => {
        vi.stubEnv('REDIS_URL', REDIS_URL as string);
        const { relay } = relayWith({ outcome: 'sent' });
        relay.onModuleInit();
        try {
          const internals = relay as unknown as {
            bullQueue: {
              listenerCount(event: string): number;
              emit(event: string, ...args: unknown[]): boolean;
            };
            worker: {
              listenerCount(event: string): number;
              emit(event: string, ...args: unknown[]): boolean;
            };
          };
          expect(internals.bullQueue.listenerCount('error')).toBeGreaterThan(0);
          expect(internals.worker.listenerCount('error')).toBeGreaterThan(0);
          expect(internals.worker.listenerCount('failed')).toBeGreaterThan(0);
          // Sin listener, EventEmitter lanza el error; con él, se registra y sigue.
          expect(() => internals.bullQueue.emit('error', new Error('simulado'))).not.toThrow();
          expect(() => internals.worker.emit('error', new Error('simulado'))).not.toThrow();
        } finally {
          await relay.onModuleDestroy();
        }
      },
    );
  });
});
