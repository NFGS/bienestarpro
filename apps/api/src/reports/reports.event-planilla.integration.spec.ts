import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTwoCenters,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

describe('RF-40 planilla exportable de un evento', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let eventId: string;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'rf40', enableModules: ['snacks', 'reports'], learnerConsent: true });
    A = ctx.A;
    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/events', {
      date: '2099-12-15',
      journey: 'manana',
    });
    expect(created.statusCode, created.body).toBe(201);
    eventId = (created.json() as { id: string }).id;
    const published = await ctx.call(A.users.coordinacion, 'POST', `/api/events/${eventId}/publish`);
    expect(published.statusCode, published.body).toBe(200);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it.each(['xlsx', 'pdf'] as const)('exporta la planilla en %s', async (format) => {
    const response = await ctx.call(
      A.users.coordinacion,
      'GET',
      `/api/reports/events/${eventId}/export?format=${format}`,
    );
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers['content-disposition']).toContain(`.${format}`);
    expect(response.rawPayload.length).toBeGreaterThan(100);
  });

  it('no permite exportar un evento de otro centro', async () => {
    const response = await ctx.call(
      ctx.B.users.coordinacion,
      'GET',
      `/api/reports/events/${eventId}/export?format=xlsx`,
    );
    expect(response.statusCode, response.body).toBe(404);
  });
});
