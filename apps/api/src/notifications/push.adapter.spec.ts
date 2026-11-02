import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { DbService } from '../db/db.module';
import { pushSubscriptions } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { PushAdapter } from './adapters';

const webPushMock = vi.hoisted(() => ({
  sendNotification: vi.fn(),
  setVapidDetails: vi.fn(),
  WebPushError: class extends Error {
    constructor(readonly statusCode: number) {
      super('push error');
    }
  },
}));
const { sendNotification, setVapidDetails } = webPushMock;

vi.mock('web-push', () => webPushMock);

const ENDPOINT = 'https://push.example.test/send/adapter';

describe('adaptador Web Push', () => {
  let ctx: TwoCenters;
  let A: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'push-adapter' });
    A = ctx.A;
    await ctx.call(A.users.porteria, 'POST', '/api/me/push-subscriptions', {
      endpoint: ENDPOINT,
      p256dh: 'BPublicKeyForTesting1234567890',
      auth: 'auth-secret-1234',
    });
    vi.stubEnv('VAPID_PUBLIC_KEY', 'public-test-key');
    vi.stubEnv('VAPID_PRIVATE_KEY', 'private-test-key');
    vi.stubEnv('VAPID_SUBJECT', 'mailto:test@bienestarpro.local');
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await ctx?.cleanup();
  });

  it('envía a las suscripciones del usuario y centro', async () => {
    sendNotification.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
    const adapter = new PushAdapter(ctx.app.get(DbService));
    const result = await adapter.send({
      to: A.users.porteria.id,
      subject: 'Aviso de prueba',
      body: 'Contenido',
      centerId: A.id,
      userId: A.users.porteria.id,
    });

    expect(result.providerId).toBe('push-1');
    expect(setVapidDetails).toHaveBeenCalledWith(
      'mailto:test@bienestarpro.local',
      'public-test-key',
      'private-test-key',
    );
    expect(sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: ENDPOINT,
        keys: { p256dh: 'BPublicKeyForTesting1234567890', auth: 'auth-secret-1234' },
      }),
      expect.stringContaining('Aviso de prueba'),
      expect.objectContaining({ TTL: 3600 }),
    );
  });

  it('elimina la suscripción cuando el proveedor responde 410', async () => {
    sendNotification.mockRejectedValue(new webPushMock.WebPushError(410));
    const adapter = new PushAdapter(ctx.app.get(DbService));

    await expect(
      adapter.send({
        to: A.users.porteria.id,
        subject: 'Aviso',
        body: 'Contenido',
        centerId: A.id,
        userId: A.users.porteria.id,
      }),
    ).rejects.toThrow('Ninguna suscripción');
    expect(
      await ctx.inTenant(A, (db) =>
        db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, ENDPOINT)),
      ),
    ).toHaveLength(0);
  });
});
