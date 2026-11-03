import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';

describe('paginación de listas', () => {
  let ctx: TwoCenters;
  let A: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'pagination' });
    A = ctx.A;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('aplica limit y offset a usuarios sin cambiar el orden', async () => {
    const all = await ctx.call(A.users.coordinacion, 'GET', '/api/users');
    expect(all.statusCode, all.body).toBe(200);
    const full = all.json() as { id: string }[];
    const page = await ctx.call(A.users.coordinacion, 'GET', '/api/users?limit=2&offset=2');
    expect(page.statusCode, page.body).toBe(200);
    expect(page.json()).toEqual(full.slice(2, 4));
  });
});
