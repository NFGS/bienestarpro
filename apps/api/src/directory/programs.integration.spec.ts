import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';

describe('RF-06 programas inactivos', () => {
  let ctx: TwoCenters;
  let A: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'rf06' });
    A = ctx.A;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('no permite crear fichas bajo un programa inactivo y sí al reactivarlo', async () => {
    const program = await ctx.call(A.users.coordinacion, 'POST', '/api/programs', {
      name: 'Programa temporal',
    });
    expect(program.statusCode, program.body).toBe(201);
    const id = (program.json() as { id: string }).id;
    const off = await ctx.call(A.users.coordinacion, 'PATCH', `/api/programs/${id}`, {
      status: 'inactivo',
    });
    expect(off.statusCode, off.body).toBe(200);
    const rejected = await ctx.call(A.users.coordinacion, 'POST', '/api/groups', {
      programId: id,
      code: 'RF06-1',
      journey: 'manana',
    });
    expect(rejected.statusCode, rejected.body).toBe(400);
    await ctx.call(A.users.coordinacion, 'PATCH', `/api/programs/${id}`, {
      status: 'activo',
    });
    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/groups', {
      programId: id,
      code: 'RF06-2',
      journey: 'manana',
    });
    expect(created.statusCode, created.body).toBe(201);
  });
});
