import 'reflect-metadata';
import type postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { centerModules } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { MODULE_KEYS } from './module-catalog';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

type Tx = postgres.TransactionSql;

/**
 * Migración 0023: `center_modules` con RLS ENABLE + FORCE por `center_id` (patrón NULLIF de las
 * migraciones 0006 en adelante). Estas pruebas hablan SQL con el rol de APLICACIÓN
 * (`bienestarpro_app`, sin BYPASSRLS), que es el que usa la API: ahí es donde el aislamiento
 * tiene que sostenerse aunque el código de la aplicación fallara.
 */
describe('center_modules: aislamiento por centro con RLS (ADR-0003 / ADR-0019)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;

  /** Ejecuta con el rol de aplicación y el contexto de ese centro (`null` = sin contexto). La transacción se revierte si `rollback`. */
  async function asTenant<T>(centerId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return ctx.sql.begin(async (tx) => {
      if (centerId !== null) {
        await tx`select set_config('app.centro_id', ${centerId}, true)`;
      }
      return fn(tx) as Promise<T>;
    }) as Promise<T>;
  }

  /** Código de error de PostgreSQL de la sentencia, o `undefined` si se ejecutó. La transacción se revierte siempre. */
  async function errorOf(centerId: string | null, fn: (tx: Tx) => Promise<unknown>): Promise<string | undefined> {
    class Rollback extends Error {}
    try {
      await asTenant(centerId, async (tx) => {
        await fn(tx);
        throw new Rollback();
      });
    } catch (error) {
      return error instanceof Rollback ? undefined : (error as { code?: string }).code;
    }
    return undefined;
  }

  const keysSeenBy = (centerId: string | null) =>
    asTenant(centerId, async (tx) =>
      (await tx<{ center_id: string; module_key: string; enabled: boolean }[]>`
        select center_id, module_key, enabled from center_modules order by center_id, module_key`).map(
        (row) => `${row.center_id === A.id ? 'A' : row.center_id === B.id ? 'B' : '?'}:${row.module_key}=${row.enabled}`,
      ),
    );

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'cm-rls' });
    ({ A, B } = ctx);
    // Filas de ambos centros, escritas con el contexto de cada uno (como lo hace la API).
    await ctx.inTenant(A, (tx) =>
      tx.insert(centerModules).values([
        { centerId: A.id, moduleKey: 'surveys', enabled: false, updatedBy: A.users.superadmin.id },
        { centerId: A.id, moduleKey: 'snacks', enabled: true, updatedBy: A.users.superadmin.id },
      ]),
    );
    await ctx.inTenant(B, (tx) =>
      tx.insert(centerModules).values({ centerId: B.id, moduleKey: 'meetings', enabled: false, updatedBy: B.users.superadmin.id }),
    );
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  describe('configuración de la tabla', () => {
    it('tiene RLS activada y FORZADA, con una política de aislamiento por centro (USING y WITH CHECK)', async () => {
      const [table] = await ctx.sql<{ rls: boolean; forced: boolean }[]>`
        select relrowsecurity as rls, relforcerowsecurity as forced from pg_class where relname = 'center_modules'`;
      expect(table).toEqual({ rls: true, forced: true });

      const policies = await ctx.sql<{ name: string; cmd: string; using_expr: string; check_expr: string }[]>`
        select polname as name, polcmd as cmd,
               pg_get_expr(polqual, polrelid) as using_expr,
               pg_get_expr(polwithcheck, polrelid) as check_expr
          from pg_policy where polrelid = 'center_modules'::regclass`;
      expect(policies).toHaveLength(1);
      expect(policies[0].name).toBe('center_modules_tenant_isolation');
      expect(policies[0].cmd).toBe('*'); // todas las operaciones
      for (const expression of [policies[0].using_expr, policies[0].check_expr]) {
        expect(expression).toContain('center_id');
        expect(expression).toContain("NULLIF(current_setting('app.centro_id'::text, true), ''::text)");
      }
    });

    it('el rol de aplicación no es superusuario ni omite RLS', async () => {
      const [role] = await ctx.sql<{ super: boolean; bypass: boolean }[]>`
        select rolsuper as super, rolbypassrls as bypass from pg_roles where rolname = current_user`;
      expect(role).toEqual({ super: false, bypass: false });
    });

    it('privilegios del rol de aplicación: SELECT, INSERT, UPDATE y DELETE; sin TRUNCATE', async () => {
      const [privileges] = await ctx.sql<Record<string, boolean>[]>`
        select has_table_privilege(current_user, 'public.center_modules', 'SELECT') as sel,
               has_table_privilege(current_user, 'public.center_modules', 'INSERT') as ins,
               has_table_privilege(current_user, 'public.center_modules', 'UPDATE') as upd,
               has_table_privilege(current_user, 'public.center_modules', 'DELETE') as del,
               has_table_privilege(current_user, 'public.center_modules', 'TRUNCATE') as trunc`;
      expect(privileges).toEqual({ sel: true, ins: true, upd: true, del: true, trunc: false });
      expect(await errorOf(A.id, (tx) => tx`truncate center_modules`)).toBe('42501');
      expect(await keysSeenBy(A.id)).toEqual(['A:snacks=true', 'A:surveys=false']);
    });

    it('la estructura es la del ADR-0019: clave (centro, módulo), enabled obligatorio, config con valor por defecto', async () => {
      const columns = await ctx.sql<{ name: string; type: string; nullable: string; def: string | null }[]>`
        select column_name as name, data_type as type, is_nullable as nullable, column_default as def
          from information_schema.columns where table_name = 'center_modules' order by ordinal_position`;
      expect(columns.map((column) => [column.name, column.type, column.nullable])).toEqual([
        ['center_id', 'uuid', 'NO'],
        ['module_key', 'text', 'NO'],
        ['enabled', 'boolean', 'NO'],
        ['config', 'jsonb', 'NO'],
        ['updated_by', 'uuid', 'YES'],
        ['updated_at', 'timestamp with time zone', 'NO'],
      ]);
      expect(columns.find((column) => column.name === 'config')?.def).toBe("'{}'::jsonb");
      const [pk] = await ctx.sql<{ cols: string[] }[]>`
        select array_agg(a.attname order by array_position(i.indkey::int2[], a.attnum)) as cols
          from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
         where i.indrelid = 'center_modules'::regclass and i.indisprimary`;
      expect(pk.cols).toEqual(['center_id', 'module_key']);
    });
  });

  describe('lectura', () => {
    it('con el contexto de A solo se ven las filas de A, y con el de B solo las de B', async () => {
      expect(await keysSeenBy(A.id)).toEqual(['A:snacks=true', 'A:surveys=false']);
      expect(await keysSeenBy(B.id)).toEqual(['B:meetings=false']);
    });

    it('pedir explícitamente las filas del otro centro devuelve cero filas, no error', async () => {
      const seenFromB = await asTenant(B.id, (tx) => tx`select * from center_modules where center_id = ${A.id}`);
      expect(seenFromB).toHaveLength(0);
      const countFromA = await asTenant(A.id, async (tx) => {
        const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from center_modules where center_id = ${B.id}`;
        return n;
      });
      expect(countFromA).toBe(0);
    });

    it('sin contexto de centro no se ve ninguna fila (falla cerrado)', async () => {
      expect(await keysSeenBy(null)).toEqual([]);
      const [{ n }] = await ctx.sql<{ n: number }[]>`select count(*)::int as n from center_modules`;
      expect(n).toBe(0);
    });

    it('con el contexto vacío (lo que queda tras confirmar una transacción) tampoco falla ni muestra nada', async () => {
      expect(await keysSeenBy('')).toEqual([]);
    });

    it('un contexto con un centro inexistente no muestra nada', async () => {
      expect(await keysSeenBy('99999999-9999-4999-8999-999999999999')).toEqual([]);
    });
  });

  describe('escritura', () => {
    it('con el contexto de B no se puede insertar una fila de A (WITH CHECK)', async () => {
      expect(
        await errorOf(B.id, (tx) => tx`insert into center_modules (center_id, module_key, enabled) values (${A.id}, 'meetings', false)`),
      ).toBe('42501');
    });

    it('sin contexto no se puede insertar ninguna fila', async () => {
      expect(
        await errorOf(null, (tx) => tx`insert into center_modules (center_id, module_key, enabled) values (${A.id}, 'reports', false)`),
      ).toBe('42501');
      expect(
        await errorOf('', (tx) => tx`insert into center_modules (center_id, module_key, enabled) values (${B.id}, 'reports', false)`),
      ).toBe('42501');
    });

    it('con el contexto de B no se puede mover una fila propia al centro A (WITH CHECK en UPDATE)', async () => {
      expect(await errorOf(B.id, (tx) => tx`update center_modules set center_id = ${A.id} where module_key = 'meetings'`)).toBe('42501');
    });

    it('con el contexto de B, UPDATE y DELETE sobre las filas de A no afectan ninguna fila', async () => {
      const updated = await asTenant(B.id, (tx) =>
        tx`update center_modules set enabled = true where center_id = ${A.id} returning module_key`,
      );
      expect(updated).toHaveLength(0);
      const deleted = await asTenant(B.id, (tx) => tx`delete from center_modules where center_id = ${A.id} returning module_key`);
      expect(deleted).toHaveLength(0);
      // Y sin filtro de centro, solo toca lo propio (y esta transacción se revierte).
      expect(
        await errorOf(B.id, async (tx) => {
          const all = await tx`delete from center_modules returning center_id`;
          expect(all.map((row) => row.center_id)).toEqual([B.id]);
        }),
      ).toBeUndefined();
      expect(await keysSeenBy(A.id)).toEqual(['A:snacks=true', 'A:surveys=false']);
      expect(await keysSeenBy(B.id)).toEqual(['B:meetings=false']);
    });

    it('sin contexto, UPDATE y DELETE no afectan ninguna fila', async () => {
      expect(await ctx.sql`update center_modules set enabled = true returning module_key`).toHaveLength(0);
      expect(await ctx.sql`delete from center_modules returning module_key`).toHaveLength(0);
      expect(await keysSeenBy(A.id)).toEqual(['A:snacks=true', 'A:surveys=false']);
    });

    it('el mismo módulo no puede repetirse en un centro (clave primaria), pero sí existir en dos', async () => {
      expect(
        await errorOf(A.id, (tx) => tx`insert into center_modules (center_id, module_key, enabled) values (${A.id}, 'surveys', true)`),
      ).toBe('23505');
      expect(
        await errorOf(B.id, (tx) => tx`insert into center_modules (center_id, module_key, enabled) values (${B.id}, 'surveys', true)`),
      ).toBeUndefined();
    });

    it('no se puede crear una fila de un centro que no existe (clave foránea)', async () => {
      const ghost = '99999999-9999-4999-8999-999999999999';
      expect(
        await errorOf(ghost, (tx) => tx`insert into center_modules (center_id, module_key, enabled) values (${ghost}, 'surveys', true)`),
      ).toBe('23503');
    });

    it('updated_by debe ser un usuario real (clave foránea)', async () => {
      expect(
        await errorOf(
          A.id,
          (tx) =>
            tx`insert into center_modules (center_id, module_key, enabled, updated_by) values (${A.id}, 'reports', true, ${'99999999-9999-4999-8999-999999999999'})`,
        ),
      ).toBe('23503');
    });
  });

  describe('a través de la API', () => {
    it('el superadmin de A cambiando un módulo de B escribe una fila de B: se ve con el contexto de B y no con el de A', async () => {
      const res = await ctx.call(A.users.superadmin, 'PUT', `/api/centers/${B.id}/modules/publications`, { enabled: false });
      expect(res.statusCode, res.body).toBe(200);
      expect(await keysSeenBy(B.id)).toEqual(['B:meetings=false', 'B:publications=false']);
      expect(await keysSeenBy(A.id)).toEqual(['A:snacks=true', 'A:surveys=false']);
      const rows = await ctx.inTenant(B, (tx) => tx.select().from(centerModules));
      expect(rows.find((row) => row.moduleKey === 'publications')).toMatchObject({
        centerId: B.id,
        enabled: false,
        updatedBy: A.users.superadmin.id,
      });
    });

    it('las filas escritas directamente se reflejan en la API de cada centro y no cruzan', async () => {
      // A tiene surveys=false y snacks=true; B, meetings=false y publications=false (de la prueba anterior).
      const seenByA = (await ctx.call(A.users.coordinacion, 'GET', '/api/me/modules')).json() as {
        modules: { key: string; enabled: boolean }[];
      };
      const seenByB = (await ctx.call(B.users.coordinacion, 'GET', '/api/me/modules')).json() as {
        modules: { key: string; enabled: boolean }[];
      };
      const flags = (body: { modules: { key: string; enabled: boolean }[] }) =>
        Object.fromEntries(body.modules.map((module) => [module.key, module.enabled]));
      expect(flags(seenByA)).toMatchObject({ surveys: false, snacks: true, meetings: true, publications: true });
      expect(flags(seenByB)).toMatchObject({ surveys: true, snacks: false, meetings: false, publications: false });
      expect(Object.keys(flags(seenByA))).toEqual([...MODULE_KEYS]);
    });
  });
});
