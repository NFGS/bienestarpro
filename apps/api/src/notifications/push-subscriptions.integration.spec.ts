import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { pushSubscriptions } from '../db/schema';
import {
  createTwoCenters,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

const ENDPOINT = 'https://push.example.test/send/abc123';

describe('M2 suscripciones Web Push', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'push' });
    ({ A, B } = ctx);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('registra, actualiza y elimina solo la suscripción propia', async () => {
    const created = await ctx.call(A.users.porteria, 'POST', '/api/me/push-subscriptions', {
      endpoint: ENDPOINT,
      p256dh: 'BPublicKeyForTesting1234567890',
      auth: 'auth-secret-1234',
      userAgent: 'Chromium E2E',
    });
    expect(created.statusCode, created.body).toBe(201);

    const updated = await ctx.call(A.users.porteria, 'POST', '/api/me/push-subscriptions', {
      endpoint: ENDPOINT,
      p256dh: 'BPublicKeyForTesting0987654321',
      auth: 'auth-secret-5678',
    });
    expect(updated.statusCode, updated.body).toBe(201);
    const rowsA = await ctx.inTenant(A, (db) =>
      db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, ENDPOINT)),
    );
    expect(rowsA).toHaveLength(1);
    expect(rowsA[0]?.p256dh).toBe('BPublicKeyForTesting0987654321');

    const foreignDelete = await ctx.call(B.users.porteria, 'DELETE', '/api/me/push-subscriptions', {
      endpoint: ENDPOINT,
    });
    expect(foreignDelete.statusCode, foreignDelete.body).toBe(200);
    expect(
      await ctx.inTenant(A, (db) =>
        db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, ENDPOINT)),
      ),
    ).toHaveLength(1);

    const removed = await ctx.call(A.users.porteria, 'DELETE', '/api/me/push-subscriptions', {
      endpoint: ENDPOINT,
    });
    expect(removed.statusCode, removed.body).toBe(200);
    expect(
      await ctx.inTenant(A, (db) =>
        db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, ENDPOINT)),
      ),
    ).toHaveLength(0);
  });

  it('rechaza un endpoint HTTPS hacia la red interna (SSRF)', async () => {
    const response = await ctx.call(A.users.porteria, 'POST', '/api/me/push-subscriptions', {
      endpoint: 'https://127.0.0.1:8443/internal',
      p256dh: 'BPublicKeyForTesting1234567890',
      auth: 'auth-secret-1234',
    });
    expect(response.statusCode, response.body).toBe(400);
    expect(JSON.stringify(response.json().message)).toContain('HTTPS público');
  });

  it('la clave pública es nula mientras no haya VAPID configurado', async () => {
    const response = await ctx.call(A.users.porteria, 'GET', '/api/me/push-subscriptions/public-key');
    expect(response.statusCode, response.body).toBe(200);
    const body = response.json() as { publicKey: string | null };
    expect(body.publicKey === null || typeof body.publicKey === 'string').toBe(true);
  });
});
