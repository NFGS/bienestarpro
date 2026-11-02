import 'reflect-metadata';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { notifications, outbox, publicationMetrics, publications } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import {
  expectForbiddenWithoutModuleState,
  expectModuleDisabled,
  setModule,
} from '../test-utils/module-gate';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const KEY = 'publications' as const;

interface Publication {
  id: string;
  title: string;
  status: string;
}

/**
 * ADR-0019 / regla de oro 6: noticias y campañas (M6, `publications`) con DOS centros. Con el
 * módulo apagado también se pierde la vista del aprendiz (`GET /api/publications` es de cualquier
 * rol): la compuerta es del módulo entero, no de su administración.
 */
describe('Compuerta de módulo: noticias y campañas M6 (publications)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let aDraft: Publication;
  let aPublished: Publication;
  let bPublished: Publication;

  async function create(center: TestCenter, title: string, publish: boolean): Promise<Publication> {
    const created = await ctx.call(center.users.coordinacion, 'POST', '/api/publications', {
      type: 'noticia',
      title,
      content: `Contenido de «${title}»`,
    });
    expect(created.statusCode, created.body).toBe(201);
    if (!publish) {
      return created.json() as Publication;
    }
    const published = await ctx.call(center.users.coordinacion, 'POST', `/api/publications/${created.json().id}/publish`);
    expect(published.statusCode, published.body).toBe(200);
    return published.json() as Publication;
  }

  const listAs = async (center: TestCenter, role: 'coordinacion' | 'aprendiz'): Promise<Publication[]> => {
    const res = await ctx.call(center.users[role], 'GET', '/api/publications');
    expect(res.statusCode, `${center.key} ${role}: ${res.body.slice(0, 160)}`).toBe(200);
    return res.json() as Publication[];
  };

  const rowsIn = (center: TestCenter, table: typeof publications | typeof publicationMetrics | typeof notifications | typeof outbox) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'mod-publications' });
    ({ A, B } = ctx);
    aDraft = await create(A, 'Borrador de A', false);
    aPublished = await create(A, 'Noticia publicada de A', true);
    bPublished = await create(B, 'Noticia publicada de B', true);
    const view = await ctx.call(A.users.aprendiz, 'POST', `/api/publications/${aPublished.id}/metrics`, { event: 'view' });
    expect(view.statusCode, view.body).toBe(200);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('está activo por defecto: la gestión lista todo y el aprendiz, lo publicado', async () => {
    expect((await listAs(A, 'coordinacion')).map((row) => row.id).sort()).toEqual([aDraft.id, aPublished.id].sort());
    expect((await listAs(A, 'aprendiz')).map((row) => row.id)).toEqual([aPublished.id]);
    expect((await listAs(B, 'aprendiz')).map((row) => row.id)).toEqual([bPublished.id]);
  });

  it('apagado en A: todas sus rutas responden 403 MODULE_DISABLED exacto, también la vista del aprendiz', async () => {
    await setModule(ctx, A.id, KEY, false);
    const coord = A.users.coordinacion;
    const managed = [
      ['GET', '/api/publications', undefined],
      ['POST', '/api/publications', { type: 'noticia', title: 'Nueva', content: 'Texto' }],
      ['PATCH', `/api/publications/${aDraft.id}`, { title: 'Otro título' }],
      ['POST', `/api/publications/${aDraft.id}/publish`, undefined],
      ['POST', `/api/publications/${aPublished.id}/metrics`, { event: 'view' }],
      ['GET', `/api/publications/${aPublished.id}/metrics`, undefined],
    ] as const;
    for (const [method, url, payload] of managed) {
      expectModuleDisabled(`coordinación: ${method} ${url}`, await ctx.call(coord, method, url, payload), KEY);
    }
    for (const role of ['aprendiz', 'instructor', 'auxiliar'] as const) {
      expectModuleDisabled(`${role}: GET /api/publications`, await ctx.call(A.users[role], 'GET', '/api/publications'), KEY);
      expectModuleDisabled(
        `${role}: POST métricas`,
        await ctx.call(A.users[role], 'POST', `/api/publications/${aPublished.id}/metrics`, { event: 'view' }),
        KEY,
      );
    }
  });

  it('sigue funcionando en B (el estado es por centro)', async () => {
    expect((await listAs(B, 'coordinacion')).map((row) => row.id)).toEqual([bPublished.id]);
    const another = await create(B, 'Otra noticia de B', true);
    expect((await listAs(B, 'aprendiz')).map((row) => row.id).sort()).toEqual([bPublished.id, another.id].sort());
    const metric = await ctx.call(B.users.aprendiz, 'POST', `/api/publications/${bPublished.id}/metrics`, { event: 'read' });
    expect(metric.statusCode, metric.body).toBe(200);
  });

  it('los datos de A se conservan mientras está apagado y lo rechazado no crea, difunde ni cuenta nada', async () => {
    const before = {
      publications: await rowsIn(A, publications),
      metrics: await rowsIn(A, publicationMetrics),
      notifications: await rowsIn(A, notifications),
      outbox: await rowsIn(A, outbox),
    };
    expect(before.publications).toBe(2);
    await ctx.call(A.users.coordinacion, 'POST', '/api/publications', { type: 'noticia', title: 'No debe crearse', content: 'x' });
    await ctx.call(A.users.coordinacion, 'POST', `/api/publications/${aDraft.id}/publish`);
    await ctx.call(A.users.aprendiz, 'POST', `/api/publications/${aPublished.id}/metrics`, { event: 'click' });
    expect({
      publications: await rowsIn(A, publications),
      metrics: await rowsIn(A, publicationMetrics),
      notifications: await rowsIn(A, notifications),
      outbox: await rowsIn(A, outbox),
    }).toEqual(before);
    // El borrador sigue siendo borrador: la publicación rechazada no cambió su estado.
    const states = await ctx.inTenant(A, (tx) =>
      tx.select({ id: publications.id, status: publications.status }).from(publications),
    );
    expect(states.find((row) => row.id === aDraft.id)?.status).toBe('borrador');
    expect(states.find((row) => row.id === aPublished.id)?.status).toBe('publicada');
  });

  it('reactivarlo en A devuelve las mismas publicaciones y la métrica, y permite publicar de nuevo', async () => {
    await setModule(ctx, A.id, KEY, true);
    expect((await listAs(A, 'coordinacion')).map((row) => row.id).sort()).toEqual([aDraft.id, aPublished.id].sort());
    expect((await listAs(A, 'aprendiz')).map((row) => row.id)).toEqual([aPublished.id]);
    const series = await ctx.call(A.users.coordinacion, 'GET', `/api/publications/${aPublished.id}/metrics`);
    expect(series.statusCode, series.body).toBe(200);
    // Solo la vista de antes de apagar: el «click» enviado con el módulo apagado no se contó.
    expect(series.json()).toEqual([expect.objectContaining({ views: 1, reads: 0, clicks: 0 })]);
    const published = await ctx.call(A.users.coordinacion, 'POST', `/api/publications/${aDraft.id}/publish`);
    expect(published.statusCode, published.body).toBe(200);
  });

  it('un rol sin permiso recibe el 403 de siempre SIN MODULE_DISABLED, con el módulo activo y con el módulo apagado', async () => {
    for (const state of ['activo', 'apagado'] as const) {
      if (state === 'apagado') {
        await setModule(ctx, A.id, KEY, false);
      }
      for (const role of ['aprendiz', 'vocero', 'instructor', 'auxiliar', 'cafeteria', 'porteria'] as const) {
        for (const [method, url, payload] of [
          ['POST', '/api/publications', { type: 'noticia', title: 'No autorizada', content: 'x' }],
          ['PATCH', `/api/publications/${aDraft.id}`, { title: 'No autorizada' }],
          ['POST', `/api/publications/${aDraft.id}/publish`, undefined],
          ['GET', `/api/publications/${aPublished.id}/metrics`, undefined],
        ] as const) {
          expectForbiddenWithoutModuleState(
            `${role} con el módulo ${state}: ${method} ${url}`,
            await ctx.call(A.users[role], method, url, payload),
            KEY,
          );
        }
      }
      const anonymous = await ctx.call(null, 'GET', '/api/publications');
      expect(anonymous.statusCode).toBe(401);
      expect(anonymous.body).not.toContain('MODULE_DISABLED');
    }
    await setModule(ctx, A.id, KEY, true);
  });
});
