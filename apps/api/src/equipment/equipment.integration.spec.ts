import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
