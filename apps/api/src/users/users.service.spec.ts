import 'reflect-metadata';
import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service';
import type { SessionsService } from '../auth/sessions.service';
import type { CenterModulesService } from '../center-modules/center-modules.service';
import { MODULE_CATALOG, availableModuleKeys, resolveModuleStates } from '../center-modules/module-catalog';
import type { ModuleKey } from '../center-modules/module-catalog';
import { modulesRequiredForRole, ROLE_MODULE_REQUIREMENTS } from '../center-modules/role-module-requirements';
import type { DbService } from '../db/db.module';
import { UsersService } from './users.service';

const CENTER = '11111111-1111-4111-8111-111111111111';

/**
 * Regla 7 de ADR-0019 sobre el servicio, sin base de datos. `equipment` (M3) todavía no existe en el
 * despliegue real, así que aquí se ejerce con estados armados a mano: un catálogo en el que SÍ está
 * implementado y disponible.
 */
function serviceWith(active: readonly ModuleKey[]) {
  const catalog = MODULE_CATALOG.map((definition) => ({ ...definition, implemented: true }));
  const rows = new Map(MODULE_CATALOG.map((definition) => [definition.key as string, active.includes(definition.key)]));
  const states = resolveModuleStates(catalog, availableModuleKeys(catalog), rows);
  const getStates = vi.fn(async (_centerId: string) => states);
  const modules = {
    getStates,
    moduleName: (moduleKey: ModuleKey) => MODULE_CATALOG.find((definition) => definition.key === moduleKey)?.name ?? moduleKey,
  } as unknown as CenterModulesService;
  const forbidden = () => {
    throw new Error('Este chequeo no debía tocar la base de datos.');
  };
  const dbService = { db: new Proxy({}, { get: forbidden }) } as unknown as DbService;
  const sessions = new Proxy({}, { get: forbidden }) as unknown as SessionsService;
  const service = new UsersService(
    dbService,
    { record: vi.fn(forbidden) } as unknown as AuditService,
    modules,
    sessions,
  );
  const assertRole = (role: string, centerId: string | null) =>
    (service as unknown as { assertRoleAllowedInCenter(role: string, centerId: string | null): Promise<void> })
      .assertRoleAllowedInCenter(role, centerId);
  return { assertRole, getStates };
}

describe('roles ligados a módulos: tabla', () => {
  it('cafeteria depende de snacks y porteria de snacks o equipment; ningún otro rol depende de módulos', () => {
    expect(ROLE_MODULE_REQUIREMENTS).toEqual({ cafeteria: ['snacks'], porteria: ['snacks', 'equipment'] });
    expect(modulesRequiredForRole('cafeteria')).toEqual(['snacks']);
    expect(modulesRequiredForRole('porteria')).toEqual(['snacks', 'equipment']);
    for (const role of ['superadmin', 'coordinacion', 'auxiliar', 'instructor', 'vocero', 'aprendiz']) {
      expect(modulesRequiredForRole(role), role).toBeUndefined();
    }
  });

  it('no se cuela por la cadena de prototipos', () => {
    for (const role of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '']) {
      expect(modulesRequiredForRole(role), role).toBeUndefined();
    }
  });

  it('todos los módulos de la tabla existen en el catálogo y son opcionales', () => {
    for (const required of Object.values(ROLE_MODULE_REQUIREMENTS)) {
      for (const moduleKey of required) {
        const definition = MODULE_CATALOG.find((candidate) => candidate.key === moduleKey);
        expect(definition, moduleKey).toBeDefined();
        expect(definition?.core, moduleKey).toBe(false);
      }
    }
  });
});

describe('UsersService.assertRoleAllowedInCenter', () => {
  it.each([
    ['cafeteria', ['snacks']],
    ['porteria', ['snacks']],
    ['porteria', ['equipment']],
    ['porteria', ['snacks', 'equipment']],
  ] as const)('%s se asigna cuando está activo %j', async (role, active) => {
    const { assertRole } = serviceWith(active);
    await expect(assertRole(role, CENTER)).resolves.toBeUndefined();
  });

  it.each([
    ['cafeteria', [], ['snacks']],
    ['cafeteria', ['equipment'], ['snacks']],
    ['porteria', [], ['snacks', 'equipment']],
    ['porteria', ['meetings', 'surveys'], ['snacks', 'equipment']],
  ] as const)('%s NO se asigna con %j activo: 409 ROLE_REQUIRES_MODULE con los módulos que lo habilitarían', async (role, active, required) => {
    const { assertRole } = serviceWith(active);
    const error = await assertRole(role, CENTER).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      statusCode: 409,
      code: 'ROLE_REQUIRES_MODULE',
      role,
      modules: required,
    });
  });

  it('el mensaje de cafeteria nombra el módulo; el de porteria, los dos, unidos por «o»', async () => {
    const { assertRole } = serviceWith([]);
    const cafeteria = (await assertRole('cafeteria', CENTER).catch((caught: unknown) => caught)) as ConflictException;
    expect((cafeteria.getResponse() as { message: string }).message).toBe(
      'No se puede asignar el rol «cafeteria» porque el módulo «Servicio de alimentación (refrigerios)» no está activo en este centro. Actívalo primero en «Centros».',
    );
    const porteria = (await assertRole('porteria', CENTER).catch((caught: unknown) => caught)) as ConflictException;
    expect((porteria.getResponse() as { message: string }).message).toBe(
      'No se puede asignar el rol «porteria» porque ninguno de los módulos que lo usan está activo en este centro (' +
        '«Servicio de alimentación (refrigerios)» o «Control de equipos portátiles (portería)»). Actívalo primero en «Centros».',
    );
  });

  it('un rol sin dependencia de módulos pasa sin consultar el estado (ni la base de datos)', async () => {
    const { assertRole, getStates } = serviceWith([]);
    for (const role of ['superadmin', 'coordinacion', 'auxiliar', 'instructor', 'vocero', 'aprendiz']) {
      await expect(assertRole(role, CENTER), role).resolves.toBeUndefined();
      await expect(assertRole(role, null), role).resolves.toBeUndefined();
    }
    expect(getStates).not.toHaveBeenCalled();
  });

  it('una cuenta sin centro no puede tener un rol ligado a módulos aunque todo esté activo', async () => {
    const { assertRole, getStates } = serviceWith(['snacks', 'equipment']);
    const error = (await assertRole('cafeteria', null).catch((caught: unknown) => caught)) as ConflictException;
    expect(error).toBeInstanceOf(ConflictException);
    expect((error.getResponse() as { message: string }).message).toContain('la cuenta no pertenece a ningún centro');
    expect(getStates).not.toHaveBeenCalled();
  });

  it('consulta el estado del centro de la cuenta, una sola vez por asignación', async () => {
    const { assertRole, getStates } = serviceWith(['snacks']);
    await assertRole('porteria', CENTER);
    expect(getStates).toHaveBeenCalledExactlyOnceWith(CENTER);
  });
});
