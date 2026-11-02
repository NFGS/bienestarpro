import { describe, expect, it } from 'vitest';
import {
  UnsafeDatabaseRoleError,
  assertAppRoleIsRestricted,
  assertRoleRespectsRls,
  readCurrentDatabaseRole,
} from './role-check';

type FakeDb = Parameters<typeof readCurrentDatabaseRole>[0];

function fakeDb(rows: unknown[]): FakeDb {
  return { execute: async () => rows } as unknown as FakeDb;
}

describe('assertRoleRespectsRls', () => {
  it('acepta un rol sin superusuario ni BYPASSRLS', () => {
    expect(() =>
      assertRoleRespectsRls({ roleName: 'bienestarpro_app', superuser: false, bypassRls: false }),
    ).not.toThrow();
  });

  it('rechaza un superusuario y nombra el rol, el motivo y la solución', () => {
    let captured: unknown;
    try {
      assertRoleRespectsRls({ roleName: 'bienestarpro', superuser: true, bypassRls: false });
    } catch (error) {
      captured = error;
    }
    expect(captured).toBeInstanceOf(UnsafeDatabaseRoleError);
    const message = (captured as Error).message;
    expect(message).toContain('«bienestarpro»');
    expect(message).toContain('es superusuario');
    expect(message).not.toContain('BYPASSRLS');
    expect(message).toContain('RLS');
    expect(message).toContain('bienestarpro_app');
    expect(message).toContain('infra/README.md');
  });

  it('rechaza un rol con BYPASSRLS', () => {
    expect(() =>
      assertRoleRespectsRls({ roleName: 'auditor', superuser: false, bypassRls: true }),
    ).toThrow(/«auditor», que tiene el atributo BYPASSRLS\./);
  });

  it('si el rol es ambas cosas lo dice', () => {
    expect(() =>
      assertRoleRespectsRls({ roleName: 'postgres', superuser: true, bypassRls: true }),
    ).toThrow(/es superusuario y tiene el atributo BYPASSRLS/);
  });
});

describe('readCurrentDatabaseRole / assertAppRoleIsRestricted', () => {
  it('traduce la fila de pg_roles', async () => {
    const db = fakeDb([{ role_name: 'bienestarpro_app', rolsuper: false, rolbypassrls: false }]);
    expect(await readCurrentDatabaseRole(db)).toEqual({
      roleName: 'bienestarpro_app',
      superuser: false,
      bypassRls: false,
    });
    expect((await assertAppRoleIsRestricted(db)).roleName).toBe('bienestarpro_app');
  });

  it('aborta si el rol es superusuario', async () => {
    const db = fakeDb([{ role_name: 'bienestarpro', rolsuper: true, rolbypassrls: true }]);
    await expect(assertAppRoleIsRestricted(db)).rejects.toBeInstanceOf(UnsafeDatabaseRoleError);
  });

  it('falla con un mensaje claro si pg_roles no devuelve el rol', async () => {
    await expect(readCurrentDatabaseRole(fakeDb([]))).rejects.toThrow(/No se pudo leer el rol de la sesión/);
  });
});
