import 'reflect-metadata';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { notifications, outbox, publicationMetrics } from '../db/schema';
import {
  createTwoCenters,
  expectDenied,
  expectNoLeak,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

interface Publication {
  id: string;
  title: string;
  status: string;
  totals?: { views: number; reads: number; clicks: number };
}

/**
 * SEG-15 / L12: noticias y campañas (M6) entre DOS centros, incluidas las métricas. Una
 * publicación de B sin segmentos significa «todo el centro B»: no debe llegar a nadie de A, ni
 * siquiera a quien en A solo lee lo publicado.
 */
describe('Aislamiento entre centros: publicaciones M6', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let bDraft: Publication;
  let bPublished: Publication;
  let aPublished: Publication;
  let needles: string[];

  const listAs = async (center: TestCenter, role: Parameters<TestCenter['as']>[0]): Promise<Publication[]> => {
    const res = await ctx.call(center.users[role], 'GET', '/api/publications');
    expect(res.statusCode, `${center.key} ${role}`).toBe(200);
    return res.json() as Publication[];
  };

  const rowsIn = (center: TestCenter, table: typeof notifications | typeof outbox | typeof publicationMetrics) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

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
    const published = await ctx.call(
      center.users.coordinacion,
      'POST',
      `/api/publications/${created.json().id}/publish`,
    );
    expect(published.statusCode, published.body).toBe(200);
    return published.json() as Publication;
  }

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'iso-publications' });
    ({ A, B } = ctx);
    bDraft = await create(B, 'Borrador reservado de B', false);
    bPublished = await create(B, 'Noticia publicada de B', true);
    aPublished = await create(A, 'Noticia publicada de A', true);
    // Una interacción real de un aprendiz de B: la métrica de B vale 1 vista.
    const view = await ctx.call(B.users.aprendiz, 'POST', `/api/publications/${bPublished.id}/metrics`, {
      event: 'view',
    });
    expect(view.statusCode, view.body).toBe(200);
    needles = [...B.needles, bDraft.id, bPublished.id, 'reservado de B', 'publicada de B'];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('la gestión de cada centro lista solo sus publicaciones', async () => {
    const own = await ctx.call(A.users.coordinacion, 'GET', '/api/publications');
    expectNoLeak('publicaciones de A', own, needles);
    expect((own.json() as Publication[]).map((row) => row.id)).toEqual([aPublished.id]);
    expect((await listAs(B, 'coordinacion')).map((row) => row.id).sort()).toEqual(
      [bDraft.id, bPublished.id].sort(),
    );
  });

  it('quien en A solo lee lo publicado no recibe nada de B (aunque B publicó «para todo el centro»)', async () => {
    for (const role of ['aprendiz', 'vocero', 'instructor', 'auxiliar', 'cafeteria', 'porteria'] as const) {
      const res = await ctx.call(A.users[role], 'GET', '/api/publications');
      expectNoLeak(`publicaciones para ${role} de A`, res, needles);
    }
    // Control: el aprendiz de A sí recibe lo publicado de A (la prueba no es vacía).
    expect((await listAs(A, 'aprendiz')).map((row) => row.id)).toEqual([aPublished.id]);
    expect((await listAs(B, 'aprendiz')).map((row) => row.id)).toEqual([bPublished.id]);
  });

  it('A no edita ni publica publicaciones de B (404): el borrador sigue siendo borrador y no se difunde nada', async () => {
    const before = {
      notifications: await rowsIn(B, notifications),
      outbox: await rowsIn(B, outbox),
    };
    const coord = A.users.coordinacion;
    expectDenied(
      'PATCH del borrador de B',
      await ctx.call(coord, 'PATCH', `/api/publications/${bDraft.id}`, { title: 'Título secuestrado' }),
      needles,
    );
    expectDenied(
      'publicar el borrador de B',
      await ctx.call(coord, 'POST', `/api/publications/${bDraft.id}/publish`),
      needles,
    );
    expectDenied(
      'PATCH de la publicada de B',
      await ctx.call(coord, 'PATCH', `/api/publications/${bPublished.id}`, { title: 'Título secuestrado' }),
      needles,
    );

    const own = (await listAs(B, 'coordinacion')).find((row) => row.id === bDraft.id);
    expect(own).toMatchObject({ title: bDraft.title, status: 'borrador' });
    expect((await listAs(B, 'coordinacion')).find((row) => row.id === bPublished.id)?.title).toBe(
      bPublished.title,
    );
    expect(await rowsIn(B, notifications)).toBe(before.notifications);
    expect(await rowsIn(B, outbox)).toBe(before.outbox);
  });

  it('métricas: A no lee ni infla las de una publicación de B, sea gestión o aprendiz', async () => {
    const metricsBefore = await rowsIn(B, publicationMetrics);
    const totalsBefore = (await listAs(B, 'coordinacion')).find((row) => row.id === bPublished.id)?.totals;
    expect(totalsBefore).toMatchObject({ views: 1, reads: 0, clicks: 0 });

    for (const actor of [A.users.coordinacion, A.users.aprendiz, A.users.superadmin]) {
      for (const event of ['view', 'read', 'click']) {
        expectDenied(
          `${actor.role} de A registra «${event}» en la publicación de B`,
          await ctx.call(actor, 'POST', `/api/publications/${bPublished.id}/metrics`, { event }),
          needles,
        );
      }
    }
    expectDenied(
      'serie diaria de la publicación de B',
      await ctx.call(A.users.coordinacion, 'GET', `/api/publications/${bPublished.id}/metrics`),
      needles,
    );
    expectDenied(
      'serie diaria con superadmin de A',
      await ctx.call(A.users.superadmin, 'GET', `/api/publications/${bPublished.id}/metrics`),
      needles,
    );

    expect(await rowsIn(B, publicationMetrics)).toBe(metricsBefore);
    const series = await ctx.call(B.users.coordinacion, 'GET', `/api/publications/${bPublished.id}/metrics`);
    expect((series.json() as { views: number; reads: number; clicks: number }[]).map((row) => [row.views, row.reads, row.clicks])).toEqual([[1, 0, 0]]);
    expect((await listAs(B, 'coordinacion')).find((row) => row.id === bPublished.id)?.totals).toEqual(totalsBefore);
  });

  it('A no puede dirigir una publicación a una ficha ni a un programa de B (400) y no se crea nada', async () => {
    const coord = A.users.coordinacion;
    const countBefore = (await listAs(A, 'coordinacion')).length;
    const base = { type: 'campana', title: 'Campaña cruzada', content: 'Contenido de la campaña' };
    for (const segments of [
      [{ segmentType: 'ficha', segmentValue: B.groupId }],
      [{ segmentType: 'programa', segmentValue: B.programId }],
      // Mezcla con un segmento propio: basta uno ajeno para rechazar todo.
      [
        { segmentType: 'ficha', segmentValue: A.groupId },
        { segmentType: 'ficha', segmentValue: B.groupId },
      ],
    ]) {
      expectDenied(
        `segmentos ${JSON.stringify(segments.map((segment) => segment.segmentType))}`,
        await ctx.call(coord, 'POST', '/api/publications', { ...base, segments }),
        needles,
        [400],
      );
    }
    expect((await listAs(A, 'coordinacion')).length).toBe(countBefore);
  });

  it('sentido inverso: B no alcanza las publicaciones de A', async () => {
    const coord = B.users.coordinacion;
    expectDenied(
      'B edita la publicación de A',
      await ctx.call(coord, 'PATCH', `/api/publications/${aPublished.id}`, { title: 'Secuestrada' }),
      A.needles,
    );
    expectDenied(
      'B lee las métricas de A',
      await ctx.call(coord, 'GET', `/api/publications/${aPublished.id}/metrics`),
      A.needles,
    );
    expectDenied(
      'el aprendiz de B registra una vista en A',
      await ctx.call(B.users.aprendiz, 'POST', `/api/publications/${aPublished.id}/metrics`, { event: 'view' }),
      A.needles,
    );
    expect((await listAs(A, 'coordinacion'))[0].title).toBe(aPublished.title);
  });

  it('escalada: los roles sin gestión de A reciben 403 al intentar editar, publicar o leer métricas de B', async () => {
    for (const role of ['auxiliar', 'instructor', 'aprendiz', 'vocero', 'cafeteria', 'porteria'] as const) {
      const actor = A.users[role];
      for (const [method, url, payload] of [
        ['PATCH', `/api/publications/${bDraft.id}`, { title: 'No autorizado' }],
        ['POST', `/api/publications/${bDraft.id}/publish`, {}],
        ['GET', `/api/publications/${bPublished.id}/metrics`, undefined],
      ] as const) {
        expectDenied(`${role} de A: ${method} ${url}`, await ctx.call(actor, method, url, payload), needles, [403]);
      }
    }
  });
});
