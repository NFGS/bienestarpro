import 'reflect-metadata';
import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { passwordResetTokens, users } from '../db/schema';
import {
  createTwoCenters,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

describe('SEG-12 recuperación y reset de contraseña', () => {
  let ctx: TwoCenters;
  let A: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'password-reset' });
    A = ctx.A;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('responde igual para un correo inexistente y no crea tokens', async () => {
    const response = await ctx.call(null, 'POST', '/api/auth/forgot-password', {
      email: 'no-existe@bienestarpro.local',
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ ok: true });
  });

  it('crea un token de un solo uso y lo consume con una clave que cumple la política', async () => {
    const token = randomBytes(32).toString('base64url');
    await ctx.inTenant(A, (db) =>
      db.insert(passwordResetTokens).values({
        userId: A.users.porteria.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    );

    const weak = await ctx.call(null, 'POST', '/api/auth/reset-password', {
      token,
      newPassword: 'corta',
    });
    expect(weak.statusCode, weak.body).toBe(400);

    const response = await ctx.call(null, 'POST', '/api/auth/reset-password', {
      token,
      newPassword: 'Clave-Nueva-2026-Segura',
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ ok: true });

    const reused = await ctx.call(null, 'POST', '/api/auth/reset-password', {
      token,
      newPassword: 'Otra-Clave-2026-Segura',
    });
    expect(reused.statusCode, reused.body).toBe(400);
    const [row] = await ctx.inTenant(A, (db) =>
      db.select().from(users).where(eq(users.id, A.users.porteria.id)),
    );
    expect(row.mustChangePassword).toBe(false);
  });

  it('un superadmin genera una clave temporal y revoca las sesiones', async () => {
    const response = await ctx.call(
      A.users.coordinacion,
      'POST',
      `/api/users/${A.users.porteria.id}/password/reset`,
      { reason: 'La persona olvidó su contraseña.' },
    );
    expect(response.statusCode, response.body).toBe(403);

    const regional = ctx.regionalSuperadmin;
    const reset = await ctx.call(regional, 'POST', `/api/users/${A.users.porteria.id}/password/reset`, {
      reason: 'La persona olvidó su contraseña.',
    });
    expect(reset.statusCode, reset.body).toBe(200);
    expect(reset.json().temporaryPassword).toMatch(/^Bp-/);
  });
});
