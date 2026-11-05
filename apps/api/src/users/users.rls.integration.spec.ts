import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import postgres from 'postgres';
import { createTwoCenters, type TwoCenters } from '../test-utils/two-centers';

/**
 * SEG-15 / RNF-13: `users` no es visible entre centros. La conexión de identidad es la única
 * que puede leer la tabla completa; el resto de la aplicación solo ve el centro activo.
 */
describe('RLS de users (SEG-15)', () => {
  let ctx: TwoCenters;
  let plain: postgres.Sql;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'rls-users' });
    const url = new URL(process.env.DATABASE_URL as string);
    url.searchParams.delete('options');
    plain = postgres(url.toString(), { max: 2, onnotice: () => undefined });
  }, 60_000);

  afterAll(async () => {
    await plain?.end();
    await ctx?.cleanup();
  });

  it('sin contexto de centro no se ve ningún usuario', async () => {
    const rows = await plain`select id from users`;
    expect([...rows]).toEqual([]);
  });

  it('con contexto del centro A solo se ven usuarios del A', async () => {
    const rows = await plain.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${ctx.A.id}, true)`;
      return tx`select email from users`;
    });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.email.startsWith('rls-users.a.'))).toBe(true);
    expect(rows.some((row) => row.email === ctx.B.users.coordinacion.email)).toBe(false);
  });

  it('el superadmin conserva acceso regional mediante la conexión de identidad', async () => {
    const response = await ctx.call(ctx.regionalSuperadmin, 'GET', '/api/users?limit=100');
    expect(response.statusCode).toBe(200);
    const body = response.json() as { email: string }[];
    expect(body.some((row) => row.email === ctx.A.users.coordinacion.email)).toBe(true);
    expect(body.some((row) => row.email === ctx.B.users.coordinacion.email)).toBe(true);
  });


  it('audit_log tampoco cruza centros', async () => {
    const rows = await plain.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${ctx.A.id}, true)`;
      return tx`select id from audit_log where center_id = ${ctx.B.id}`;
    });
    expect([...rows]).toEqual([]);
  });

  it('centers solo se lee con contexto propio y no se modifica sin identidad', async () => {
    const other = await plain.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${ctx.A.id}, true)`;
      return tx`select id from centers where id = ${ctx.B.id}`;
    });
    expect([...other]).toEqual([]);
    const own = await plain.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${ctx.A.id}, true)`;
      return tx`select id from centers where id = ${ctx.A.id}`;
    });
    expect([...own]).toHaveLength(1);
    await expect(
      plain`insert into centers (name) values ('Intruso RLS')`,
    ).rejects.toThrow(/row-level security/i);
  });

  it('un usuario de otro centro no se puede leer por id desde el contexto A', async () => {
    const rows = await plain.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${ctx.A.id}, true)`;
      return tx`select id from users where id = ${ctx.B.users.coordinacion.id}`;
    });
    expect([...rows]).toEqual([]);
  });
});
