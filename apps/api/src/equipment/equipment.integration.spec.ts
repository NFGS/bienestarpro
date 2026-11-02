import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { EquipmentRetentionScheduler } from './equipment-retention.scheduler';
import {
  createTwoCenters,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

describe('M3 Equipos portátiles: inventario, préstamo y aislamiento', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'm3', enableModules: ['equipment'] });
    ({ A, B } = ctx);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('portería crea un equipo, lo presta y lo devuelve', async () => {
    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/equipment', {
      code: 'PC-01',
      name: 'Portátil de préstamo',
      description: 'Equipo para consulta en sala.',
    });
    expect(created.statusCode, created.body).toBe(201);
    const equipment = created.json() as { id: string; code: string; status: string };
    expect(equipment).toMatchObject({ code: 'PC-01', status: 'disponible' });

    const loan = await ctx.call(
      A.users.porteria,
      'POST',
      `/api/equipment/${equipment.id}/loans`,
      {
        borrowerName: 'Ana Pérez',
        borrowerDocument: '1001',
        borrowerType: 'aprendiz',
        dueAt: '2026-11-03T18:00:00.000Z',
      },
    );
    expect(loan.statusCode, loan.body).toBe(201);
    const loanRow = loan.json() as { id: string; status: string };

    const list = await ctx.call(A.users.porteria, 'GET', '/api/equipment');
    expect(list.json()).toMatchObject([
      { id: equipment.id, status: 'prestado', loan: { borrowerName: 'Ana Pérez' } },
    ]);
    const active = await ctx.call(A.users.porteria, 'GET', '/api/equipment/loans?status=activo');
    expect(active.json()).toMatchObject([
      { id: loanRow.id, equipmentCode: 'PC-01', status: 'activo' },
    ]);

    const returned = await ctx.call(
      A.users.porteria,
      'POST',
      `/api/equipment/loans/${loanRow.id}/return`,
    );
    expect(returned.statusCode, returned.body).toBe(200);
    expect(returned.json()).toMatchObject({ status: 'devuelto' });
    const after = await ctx.call(A.users.porteria, 'GET', '/api/equipment');
    expect(after.json()).toMatchObject([{ id: equipment.id, status: 'disponible', loan: null }]);
  });

  it('no permite dos préstamos activos del mismo equipo', async () => {
    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/equipment', {
      code: 'PC-02',
      name: 'Segundo portátil',
    });
    const id = (created.json() as { id: string }).id;
    const first = await ctx.call(A.users.porteria, 'POST', `/api/equipment/${id}/loans`, {
      borrowerName: 'Luis',
      borrowerDocument: '1002',
      borrowerType: 'instructor',
    });
    expect(first.statusCode, first.body).toBe(201);
    const second = await ctx.call(A.users.porteria, 'POST', `/api/equipment/${id}/loans`, {
      borrowerName: 'Otra persona',
      borrowerDocument: '1003',
      borrowerType: 'visitante',
    });
    expect(second.statusCode).toBe(409);
  });

  it('no cruza equipos ni préstamos entre centros', async () => {
    expect((await ctx.call(B.users.porteria, 'GET', '/api/equipment')).json()).toEqual([]);
    expect((await ctx.call(B.users.porteria, 'GET', '/api/equipment/loans')).json()).toEqual([]);
  });

  it('con el módulo apagado responde MODULE_DISABLED', async () => {
    const off = await ctx.call(
      ctx.regionalSuperadmin,
      'PUT',
      `/api/centers/${A.id}/modules/equipment`,
      { enabled: false },
    );
    expect(off.statusCode, off.body).toBe(200);
    const res = await ctx.call(A.users.porteria, 'GET', '/api/equipment');
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: 'MODULE_DISABLED', module: 'equipment' });
  });
});


describe('M3 kiosco, visitantes y reportes', () => {
  it('registra ingreso por serial, evita duplicados, cierra con anomalía y exporta', async () => {
    const ctx = await createTwoCenters({ tag: 'm3-kiosk', enableModules: ['equipment'] });
    const { A } = ctx;
    try {
      const created = await ctx.call(A.users.coordinacion, 'POST', '/api/equipment', {
        code: 'PC-K1',
        name: 'Portátil kiosco',
        serial: 'SN-K1',
        ownerName: 'Ana Pérez',
        ownerDocument: '1001',
        ownerType: 'aprendiz',
      });
      expect(created.statusCode, created.body).toBe(201);

      const entry = await ctx.call(A.users.porteria, 'POST', '/api/equipment/kiosk/entry', {
        serial: 'SN-K1',
        ownerName: 'Ana Pérez',
        ownerDocument: '1001',
        ownerType: 'aprendiz',
        entryClientUuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      });
      expect(entry.statusCode, entry.body).toBe(201);
      expect((entry.json() as { idempotent: boolean }).idempotent).toBe(false);

      const retry = await ctx.call(A.users.porteria, 'POST', '/api/equipment/kiosk/entry', {
        serial: 'SN-K1',
        ownerName: 'Ana Pérez',
        ownerDocument: '1001',
        ownerType: 'aprendiz',
        entryClientUuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      });
      expect(retry.statusCode, retry.body).toBe(201);
      expect((retry.json() as { idempotent: boolean }).idempotent).toBe(true);

      const duplicate = await ctx.call(A.users.porteria, 'POST', '/api/equipment/kiosk/entry', {
        serial: 'SN-K1',
        ownerName: 'Ana Pérez',
        ownerDocument: '1001',
        ownerType: 'aprendiz',
        entryClientUuid: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      });
      expect(duplicate.statusCode).toBe(409);
      expect(duplicate.json().code).toBe('equipment_already_inside');

      const inside = await ctx.call(A.users.porteria, 'GET', '/api/equipment/kiosk/inside');
      expect(inside.json()).toHaveLength(1);

      const wrong = await ctx.call(A.users.porteria, 'POST', '/api/equipment/kiosk/exit', {
        serial: 'SN-K1',
        ownerDocument: '9999',
        exitClientUuid: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      });
      expect(wrong.statusCode).toBe(409);
      expect(wrong.json().code).toBe('owner_mismatch');

      const exit = await ctx.call(A.users.porteria, 'POST', '/api/equipment/kiosk/exit', {
        serial: 'SN-K1',
        ownerDocument: '9999',
        reason: 'Retira la coordinación con autorización.',
        exitClientUuid: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      });
      expect(exit.statusCode, exit.body).toBe(201);
      expect(exit.json()).toMatchObject({ idempotent: false, visit: { anomaly: true } });

      const history = await ctx.call(A.users.porteria, 'GET', '/api/equipment/history?status=anomalia');
      expect(history.json()).toHaveLength(1);
      const report = await ctx.call(A.users.porteria, 'GET', '/api/equipment/report');
      expect(report.statusCode, report.body).toBe(200);
      expect(report.headers['content-type']).toContain('text/csv');
      expect(report.body).toContain('SN-K1');

      const visitor = await ctx.call(A.users.porteria, 'POST', '/api/equipment/visitors', {
        document: 'V-100',
        name: 'Visitante Uno',
        consentAt: '2026-11-02T00:00:00.000Z',
      });
      expect(visitor.statusCode, visitor.body).toBe(201);
      const visitors = await ctx.call(A.users.porteria, 'GET', '/api/equipment/visitors');
      expect(visitors.json()).toHaveLength(1);
    } finally {
      await ctx.cleanup();
    }
  });
});

describe('M3 propietario y retención de visitantes', () => {
  it('cambia el propietario con motivo y purga visitantes vencidos', async () => {
    const ctx = await createTwoCenters({ tag: 'm3-owner', enableModules: ['equipment'] });
    const { A } = ctx;
    try {
      const created = await ctx.call(A.users.coordinacion, 'POST', '/api/equipment', {
        code: 'PC-OWN',
        name: 'Portátil de coordinación',
      });
      const id = (created.json() as { id: string }).id;
      const changed = await ctx.call(
        A.users.coordinacion,
        'PATCH',
        `/api/equipment/${id}/owner`,
        {
          ownerName: 'Nuevo Propietario',
          ownerDocument: '2002',
          ownerType: 'funcionario',
          reason: 'Traslado de dependencia.',
        },
      );
      expect(changed.statusCode, changed.body).toBe(200);
      expect(changed.json()).toMatchObject({
        ownerName: 'Nuevo Propietario',
        ownerDocument: '2002',
        ownerType: 'funcionario',
      });

      const visitor = await ctx.call(A.users.porteria, 'POST', '/api/equipment/visitors', {
        document: 'V-OLD',
        name: 'Visitante antiguo',
        consentAt: '2026-01-01T00:00:00.000Z',
      });
      expect(visitor.statusCode, visitor.body).toBe(201);
      await ctx.inTenant(A, (tx) =>
        tx.execute(sql`update visitors set created_at = now() - interval '200 days'
             where center_id = ${A.id} and document = 'V-OLD'`),
      );
      const purged = await ctx.call(
        A.users.coordinacion,
        'DELETE',
        '/api/equipment/visitors/expired',
      );
      expect(purged.statusCode, purged.body).toBe(200);
      expect(purged.json()).toMatchObject({ deleted: 1, retentionDays: 180 });
      const remaining = await ctx.call(A.users.porteria, 'GET', '/api/equipment/visitors');
      expect(remaining.json()).toEqual([]);
    } finally {
      await ctx.cleanup();
    }
  });
});

describe('M3 retención programada', () => {
  it('el planificador purga visitantes vencidos de los centros indicados', async () => {
    const ctx = await createTwoCenters({ tag: 'm3-retention', enableModules: ['equipment'] });
    const { A, B } = ctx;
    try {
      await ctx.call(A.users.porteria, 'POST', '/api/equipment/visitors', {
        document: 'V-SCHED',
        name: 'Visitante programado',
        consentAt: '2026-01-01T00:00:00.000Z',
      });
      await ctx.inTenant(A, (tx) =>
        tx.execute(sql`update visitors set created_at = now() - interval '200 days'
             where center_id = ${A.id} and document = 'V-SCHED'`),
      );
      const scheduler = ctx.app.get(EquipmentRetentionScheduler);
      expect(await scheduler.runNow({ centerIds: [A.id, B.id] })).toEqual({
        centers: 2,
        deleted: 1,
      });
    } finally {
      await ctx.cleanup();
    }
  });
});
