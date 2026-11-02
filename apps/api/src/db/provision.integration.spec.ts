import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_ROLE, provisionAppRole } from './provision';

const ownerUrl = process.env.MIGRATIONS_DATABASE_URL;
const appUrl = process.env.DATABASE_URL;

/**
 * Opciones de conexión al mismo servidor y base que `base`, con otro usuario y clave.
 * Se usan opciones explícitas (no una URL): la clave hostil de la prueba incluye «%»,
 * que el setter de URL.password no codifica y haría inválida la URL.
 */
function loginOptions(base: string, username: string, password: string) {
  const url = new URL(base);
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1)),
    username,
    password,
    max: 1,
  };
}

/**
 * La prueba nunca cambia la clave real del rol de aplicación: la vuelve a fijar
 * al mismo valor que ya trae DATABASE_URL, así que no afecta a las suites que
 * corren en paralelo. Los casos de clave "hostil" usan un rol temporal propio.
 */
describe.skipIf(!ownerUrl || !appUrl)(
  'Aprovisionamiento del rol de aplicación (integración con PostgreSQL)',
  () => {
    const tempRole = `a1_prov_${randomBytes(4).toString('hex')}`;
    let owner: Sql;

    beforeAll(async () => {
      owner = postgres(ownerUrl as string, { max: 1, onnotice: () => undefined });
      // El nombre lo genera la prueba (hex): no hay entrada externa que escapar.
      await owner.unsafe(`create role "${tempRole}" nologin`);
    });

    afterAll(async () => {
      await owner.unsafe(`drop role if exists "${tempRole}"`);
      await owner.end();
    });

    it('deja el rol con LOGIN, sin superusuario ni BYPASSRLS, y es idempotente', async () => {
      const password = decodeURIComponent(new URL(appUrl as string).password);
      await provisionAppRole(owner, password);
      await provisionAppRole(owner, password);

      const [role] = await owner`
        select rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
        from pg_roles where rolname = ${APP_ROLE}`;
      expect(role).toEqual({
        rolcanlogin: true,
        rolsuper: false,
        rolbypassrls: false,
        rolcreatedb: false,
        rolcreaterole: false,
      });
    });

    it('la clave aprovisionada permite conectar con la URL de la aplicación', async () => {
      const app = postgres(appUrl as string, { max: 1 });
      try {
        const [row] = await app`select current_user as who`;
        expect(row.who).toBe(APP_ROLE);
      } finally {
        await app.end();
      }
    });

    it('un rol inexistente produce un error claro en español', async () => {
      await expect(
        provisionAppRole(owner, 'clave-cualquiera-123', 'rol_que_no_existe_a1'),
      ).rejects.toThrow(/no existe: ejecuta primero db:migrate/);
    });

    it('trata la clave como literal aunque traiga comillas, punto y coma o marcadores de formato', async () => {
      const hostile = `o'brien"; drop role "${tempRole}"; --\\ $$ %L %I`;
      await provisionAppRole(owner, hostile, tempRole);

      const login = postgres(loginOptions(ownerUrl as string, tempRole, hostile));
      try {
        const [row] = await login`select current_user as who`;
        expect(row.who).toBe(tempRole);
      } finally {
        await login.end();
      }
    });

    it('no deja la clave en la sesión una vez terminada la transacción', async () => {
      await provisionAppRole(owner, 'clave-de-prueba-que-no-debe-quedar', tempRole);
      const [row] = await owner`select current_setting('bienestarpro.provision_password', true) as value`;
      expect([null, '']).toContain(row.value);
    });
  },
);
