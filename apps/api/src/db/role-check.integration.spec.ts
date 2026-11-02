import { randomBytes } from 'node:crypto';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_ROLE } from './provision';
import { UnsafeDatabaseRoleError, assertAppRoleIsRestricted } from './role-check';

const ownerUrl = process.env.MIGRATIONS_DATABASE_URL;
const appUrl = process.env.DATABASE_URL;

/** Conexión con otro usuario y clave al mismo servidor y base que `base`. */
function loginOptions(base: string, username: string, password: string) {
  const url = new URL(base);
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1)),
    username,
    password,
    max: 1,
    onnotice: () => undefined,
  };
}

/** Prueba con las bases efímeras: el rol de aplicación pasa; el propietario (superusuario) y un rol con BYPASSRLS, no. */
describe.skipIf(!ownerUrl || !appUrl)(
  'Comprobación de arranque del rol de base de datos (integración con PostgreSQL)',
  () => {
    const bypassRole = `s2a_bypass_${randomBytes(4).toString('hex')}`;
    const bypassPassword = randomBytes(16).toString('hex');
    let owner: postgres.Sql;

    beforeAll(async () => {
      owner = postgres(ownerUrl as string, { max: 1, onnotice: () => undefined });
      // Nombre y clave generados por la prueba (hexadecimal): no hay entrada externa que escapar.
      await owner.unsafe(`create role "${bypassRole}" login bypassrls password '${bypassPassword}'`);
    });

    afterAll(async () => {
      await owner.unsafe(`drop role if exists "${bypassRole}"`);
      await owner.end();
    });

    it('el rol de aplicación (DATABASE_URL) pasa', async () => {
      const client = postgres(appUrl as string, { max: 1 });
      try {
        const role = await assertAppRoleIsRestricted(drizzle(client));
        expect(role).toEqual({ roleName: APP_ROLE, superuser: false, bypassRls: false });
      } finally {
        await client.end();
      }
    });

    it('el rol propietario (superusuario) aborta con un mensaje claro', async () => {
      const client = postgres(ownerUrl as string, { max: 1 });
      try {
        const attempt = assertAppRoleIsRestricted(drizzle(client));
        await expect(attempt).rejects.toBeInstanceOf(UnsafeDatabaseRoleError);
        await expect(attempt).rejects.toThrow(/es superusuario/);
        await expect(attempt).rejects.toThrow(/Ese rol ignora las políticas RLS/);
      } finally {
        await client.end();
      }
    });

    it('un rol con BYPASSRLS aborta aunque no sea superusuario', async () => {
      const client = postgres(loginOptions(ownerUrl as string, bypassRole, bypassPassword));
      try {
        const attempt = assertAppRoleIsRestricted(drizzle(client));
        await expect(attempt).rejects.toThrow(new RegExp(`«${bypassRole}», que tiene el atributo BYPASSRLS`));
      } finally {
        await client.end();
      }
    });
  },
);
