import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { PublicationsScheduler } from './publications.scheduler';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';

describe('RF-31 campañas programadas', () => {
  let ctx: TwoCenters;
  let A: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'rf31', enableModules: ['publications'] });
    A = ctx.A;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('publica una campaña cuando vence su hora y no la duplica', async () => {
    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/publications', {
      type: 'campana',
      title: 'Campaña programada',
      content: 'Contenido de la campaña programada',
    });
    expect(created.statusCode, created.body).toBe(201);
    const id = (created.json() as { id: string }).id;
    const scheduled = await ctx.call(A.users.coordinacion, 'POST', `/api/publications/${id}/schedule`, {
      scheduledAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    expect(scheduled.statusCode, scheduled.body).toBe(200);
    await ctx.inTenant(A, (db) =>
      db.execute(sql`update publications set scheduled_at = now() - interval '1 minute' where id = ${id}`),
    );
    const scheduler = ctx.app.get(PublicationsScheduler);
    const first = await scheduler.runNow({ centerIds: [A.id] });
    expect(first.published).toBe(1);
    const second = await scheduler.runNow({ centerIds: [A.id] });
    expect(second.published).toBe(0);
    const list = await ctx.call(A.users.coordinacion, 'GET', '/api/publications');
    expect((list.json() as { id: string; status: string }[]).find((row) => row.id === id)?.status).toBe('publicada');
  });
});
