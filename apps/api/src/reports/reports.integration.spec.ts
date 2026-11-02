import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { notifications } from '../db/schema';
import { ReportsScheduler } from './reports.scheduler';
import {
  createTwoCenters,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

interface Summary {
  centerId: string;
  learners: { total: number; active: number };
  groups: { total: number; active: number };
  programs: { total: number; active: number };
  users: { total: number; active: number };
  meetings: { total: number; scheduled: number };
  ai: { documents: number; chunks: number };
}

describe('M5 Informes: tablero, CSV, permisos y aislamiento', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'm5', enableModules: ['reports'] });
    ({ A, B } = ctx);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('la coordinación ve el consolidado de su centro', async () => {
    const res = await ctx.call(A.users.coordinacion, 'GET', '/api/reports/summary');
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as Summary;
    expect(body.centerId).toBe(A.id);
    expect(body.learners.total).toBeGreaterThanOrEqual(1);
    expect(body.groups.total).toBeGreaterThanOrEqual(1);
    expect(body.programs.total).toBeGreaterThanOrEqual(1);
    expect(body.users.total).toBeGreaterThanOrEqual(1);
    expect(body.ai).toEqual({ documents: 0, chunks: 0 });
  });

  it('el tablero está aislado por centro y no acepta un centerId del cliente', async () => {
    const b = (await ctx.call(B.users.coordinacion, 'GET', '/api/reports/summary')).json() as Summary;
    expect(b.centerId).toBe(B.id);
    const a = (await ctx.call(A.users.coordinacion, 'GET', `/api/reports/summary?centerId=${B.id}`)).json() as Summary;
    expect(a.centerId).toBe(A.id);
  });

  it('exporta el consolidado en CSV', async () => {
    const res = await ctx.call(A.users.coordinacion, 'GET', '/api/reports/summary/export');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.body).toContain('Indicador,Valor');
    expect(res.body).toContain('Aprendices');
    expect(res.body).toContain('Fragmentos IA');
  });

  it('el aprendiz no puede ver informes', async () => {
    const res = await ctx.call(A.users.aprendiz, 'GET', '/api/reports/summary');
    expect(res.statusCode).toBe(403);
  });

  it('con el módulo apagado responde MODULE_DISABLED', async () => {
    const off = await ctx.call(ctx.regionalSuperadmin, 'PUT', `/api/centers/${A.id}/modules/reports`, {
      enabled: false,
    });
    expect(off.statusCode, off.body).toBe(200);
    const res = await ctx.call(A.users.coordinacion, 'GET', '/api/reports/summary');
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: 'MODULE_DISABLED', module: 'reports' });
  });
});


describe('M5 Informes: comparación y exportables', () => {
  it('compara el periodo con el anterior y exporta XLSX/PDF', async () => {
    const ctx = await createTwoCenters({ tag: 'm5-export', enableModules: ['reports'] });
    const { A } = ctx;
    try {
      const comparison = await ctx.call(
        A.users.coordinacion,
        'GET',
        '/api/reports/comparison?from=2026-10-01&to=2026-10-31',
      );
      expect(comparison.statusCode, comparison.body).toBe(200);
      const body = comparison.json() as {
        from: string;
        to: string;
        previousFrom: string;
        metrics: { key: string; current: number; previous: number }[];
      };
      expect(body).toMatchObject({ from: '2026-10-01', to: '2026-10-31' });
      expect(body.previousFrom).toBe('2026-08-31');
      expect(body.metrics.map((metric) => metric.key)).toContain('learners');

      const xlsx = await ctx.call(A.users.coordinacion, 'GET', '/api/reports/summary/export.xlsx');
      expect(xlsx.statusCode, xlsx.body).toBe(200);
      expect(xlsx.headers['content-type']).toContain('spreadsheetml');
      expect(xlsx.rawPayload.length).toBeGreaterThan(100);

      const pdf = await ctx.call(A.users.coordinacion, 'GET', '/api/reports/summary/export.pdf');
      expect(pdf.statusCode, pdf.body).toBe(200);
      expect(pdf.headers['content-type']).toContain('application/pdf');
      expect(pdf.rawPayload.subarray(0, 4).toString()).toBe('%PDF');
    } finally {
      await ctx.cleanup();
    }
  });
});


describe('M5 Informes: envío programado por el hub', () => {
  it('encola el informe de cada centro activo para su coordinación', async () => {
    const ctx = await createTwoCenters({ tag: 'm5-scheduler', enableModules: ['reports'] });
    const { A } = ctx;
    try {
      const scheduler = ctx.app.get(ReportsScheduler);
      const result = await scheduler.runScheduled({ centerIds: [A.id], force: true });
      expect(result).toEqual({ centers: 1, queued: 1 });
      expect(await scheduler.runScheduled({ centerIds: [A.id], force: true })).toEqual({
        centers: 0,
        queued: 0,
      });

      const rows = await ctx.inTenant(A, (tx) =>
        tx.select().from(notifications).where(eq(notifications.centerId, A.id)),
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        sourceType: 'report',
        sourceId: A.id,
        type: 'informe_periodico',
      });
    } finally {
      await ctx.cleanup();
    }
  });
});
