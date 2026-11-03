import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';

describe('RF-14: sin consentimiento no se convoca al evento', () => {
  let ctx: TwoCenters;
  let A: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'rf14-no-consent', enableModules: ['snacks'] });
    A = ctx.A;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('no crea participantes para aprendices sin consentimiento', async () => {
    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/events', {
      date: '2099-12-21',
      journey: 'manana',
    });
    expect(created.statusCode, created.body).toBe(201);
    const id = (created.json() as { id: string }).id;
    const published = await ctx.call(A.users.coordinacion, 'POST', `/api/events/${id}/publish`);
    expect(published.statusCode, published.body).toBe(400);
    expect(JSON.stringify(published.json())).toContain('No hay aprendices activos');
  });
});
