import 'reflect-metadata';
import { ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import type { DbService } from '../db/db.module';
import { CenterModulesService } from './center-modules.service';
import { MODULE_CATALOG, availableModuleKeys } from './module-catalog';
import type { ModuleCatalog, ModuleKey } from './module-catalog';

/**
 * Reglas del servicio que se deciden ANTES de tocar la base de datos (permisos, cuentas sin
 * centro, claves desconocidas, catálogo inconsistente). El `DbService` de prueba falla si se
 * usa: así se demuestra que esos rechazos no consultan ni escriben nada. El resto del
 * comportamiento (lectura, escritura, auditoría, caché) está en las pruebas de integración.
 */
const CENTER = '11111111-1111-4111-8111-111111111111';
const OTHER_CENTER = '22222222-2222-4222-8222-222222222222';

function userWith(role: string, centerId: string | null): AuthenticatedUser {
  return { id: '33333333-3333-4333-8333-333333333333', name: 'Persona de prueba', email: 'prueba@bienestarpro.local', role, centerId };
}

function serviceWith(options: { catalog?: ModuleCatalog<ModuleKey>; available?: ReadonlySet<string> } = {}) {
  const forbidden = () => {
    throw new Error('Este rechazo no debía consultar la base de datos.');
  };
  const dbService = { withTenant: vi.fn(forbidden), db: new Proxy({}, { get: forbidden }) } as unknown as DbService;
  const audit = { recordIn: vi.fn(forbidden), record: vi.fn(forbidden) } as unknown as AuditService;
  const catalog = options.catalog ?? MODULE_CATALOG;
  const service = new CenterModulesService(dbService, audit, options.available ?? availableModuleKeys(catalog), catalog);
  return { service, dbService, audit };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CenterModulesService.onModuleInit', () => {
  it('con el catálogo real arranca y registra qué módulos están disponibles', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    serviceWith().service.onModuleInit();
    expect(log).toHaveBeenCalledExactlyOnceWith(
      'Módulos disponibles en el despliegue: administration, directory, notifications, emergency_contacts, publications, surveys, meetings, reports, local_ai, snacks, equipment.',
    );
  });

  it('un despliegue parcial lo dice: el núcleo siempre, y solo lo que se ofrece', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    serviceWith({ available: availableModuleKeys(MODULE_CATALOG, ['surveys']) }).service.onModuleInit();
    expect(log.mock.calls[0][0]).toBe('Módulos disponibles en el despliegue: administration, directory, notifications, surveys.');
  });

  it('un catálogo inconsistente detiene el arranque con el motivo (no se descubre en producción)', () => {
    const broken: ModuleCatalog<ModuleKey> = MODULE_CATALOG.map((definition) =>
      definition.key === 'surveys' ? { ...definition, requires: ['meetings'] } : definition.key === 'meetings' ? { ...definition, requires: ['surveys'] } : definition,
    );
    expect(() => serviceWith({ catalog: broken }).service.onModuleInit()).toThrow(
      /El catálogo de módulos es inconsistente: .*Dependencia circular/,
    );
  });
});

describe('CenterModulesService: rechazos que no tocan la base de datos', () => {
  it('moduleName devuelve el nombre en español', () => {
    const { service } = serviceWith();
    expect(service.moduleName('surveys')).toBe('Encuestas');
    expect(service.moduleName('snacks')).toBe('Servicio de alimentación (refrigerios)');
  });

  describe('forActor (cuenta sin centro)', () => {
    it('el superadmin regional recibe «activo» igual a «disponible»', async () => {
      const { service, dbService } = serviceWith();
      const view = await service.forActor(userWith('superadmin', null));
      expect(view.centerId).toBeNull();
      expect(view.modules.map((module) => module.key)).toEqual(MODULE_CATALOG.map((definition) => definition.key));
      for (const module of view.modules) {
        expect(module.enabled, module.key).toBe(module.available);
      }
      expect(view.modules.find((module) => module.key === 'snacks')).toMatchObject({ enabled: true, available: true });
      expect(view.modules.find((module) => module.key === 'reports')).toMatchObject({ enabled: true, available: true });
      expect(dbService.withTenant).not.toHaveBeenCalled();
    });

    it('en un despliegue parcial, lo que el despliegue no ofrece queda inactivo también para el superadmin regional', async () => {
      const { service } = serviceWith({ available: availableModuleKeys(MODULE_CATALOG, ['surveys']) });
      const view = await service.forActor(userWith('superadmin', null));
      const enabled = view.modules.filter((module) => module.enabled).map((module) => module.key);
      expect(enabled).toEqual(['administration', 'directory', 'notifications', 'surveys']);
    });

    it.each(['coordinacion', 'auxiliar', 'instructor', 'vocero', 'aprendiz', 'cafeteria', 'porteria'])(
      '%s sin centro recibe todo inactivo (falla cerrado), incluido el núcleo',
      async (role) => {
        const { service } = serviceWith();
        const view = await service.forActor(userWith(role, null));
        expect(view.centerId).toBeNull();
        expect(view.modules).toHaveLength(MODULE_CATALOG.length);
        expect(view.modules.every((module) => module.enabled === false)).toBe(true);
        expect(view.modules.find((module) => module.key === 'directory')?.available).toBe(true);
      },
    );
  });

  describe('listForActor', () => {
    it.each(['auxiliar', 'instructor', 'vocero', 'aprendiz', 'cafeteria', 'porteria'])(
      '%s recibe 403 aunque el controlador lo dejara pasar',
      async (role) => {
        const { service, dbService } = serviceWith();
        await expect(service.listForActor(userWith(role, CENTER), CENTER)).rejects.toBeInstanceOf(ForbiddenException);
        expect(dbService.withTenant).not.toHaveBeenCalled();
      },
    );

    it('la coordinación sin centro recibe 403 con el mensaje de siempre', async () => {
      const { service } = serviceWith();
      await expect(service.listForActor(userWith('coordinacion', null), CENTER)).rejects.toThrow('Tu usuario no tiene centro asignado');
    });

    it('la coordinación pidiendo otro centro recibe 404 «Centro no encontrado», igual que con un centro inexistente', async () => {
      const { service } = serviceWith();
      const error = await service.listForActor(userWith('coordinacion', CENTER), OTHER_CENTER).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(NotFoundException);
      expect((error as NotFoundException).message).toBe('Centro no encontrado');
    });
  });

  describe('setEnabled', () => {
    it.each(['coordinacion', 'auxiliar', 'instructor', 'vocero', 'aprendiz', 'cafeteria', 'porteria'])(
      '%s recibe 403: solo el superadmin cambia el estado (defensa en profundidad)',
      async (role) => {
        const { service, dbService, audit } = serviceWith();
        await expect(service.setEnabled(userWith(role, CENTER), CENTER, 'surveys', false)).rejects.toBeInstanceOf(ForbiddenException);
        expect(dbService.withTenant).not.toHaveBeenCalled();
        expect(audit.recordIn).not.toHaveBeenCalled();
      },
    );

    it.each(['nada', '', 'Surveys', 'constructor', '__proto__', 'toString'])(
      'la clave «%s» no existe: 404 antes de consultar nada',
      async (key) => {
        const { service, dbService } = serviceWith();
        const error = await service.setEnabled(userWith('superadmin', null), CENTER, key, true).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(NotFoundException);
        expect((error as NotFoundException).message).toBe('Módulo no encontrado');
        expect(dbService.withTenant).not.toHaveBeenCalled();
      },
    );
  });
});

describe('CenterModulesService.filterEnabled: estado del módulo para los trabajos en segundo plano', () => {
  const centers = ['c1', 'c2', 'c3', 'c4'];

  it('devuelve solo los centros con el módulo activo, en el mismo orden, con UNA lectura por centro', async () => {
    const { service } = serviceWith();
    const isEnabled = vi.spyOn(service, 'isEnabled').mockImplementation(async (centerId) => centerId !== 'c2');
    expect(await service.filterEnabled(centers, 'meetings')).toEqual(['c1', 'c3', 'c4']);
    expect(isEnabled).toHaveBeenCalledTimes(4);
    expect(isEnabled.mock.calls.map(([centerId, key]) => `${centerId}:${key}`)).toEqual([
      'c1:meetings',
      'c2:meetings',
      'c3:meetings',
      'c4:meetings',
    ]);
  });

  it('con una lista vacía no consulta nada', async () => {
    const { service } = serviceWith();
    const isEnabled = vi.spyOn(service, 'isEnabled');
    expect(await service.filterEnabled([], 'meetings')).toEqual([]);
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('si el estado de un centro no se puede leer, ese centro cuenta como inactivo (falla cerrado), se registra y los demás siguen', async () => {
    const { service } = serviceWith();
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(service, 'isEnabled').mockImplementation(async (centerId) => {
      if (centerId === 'c2') {
        throw new Error('base de datos caída');
      }
      return true;
    });
    expect(await service.filterEnabled(centers, 'meetings')).toEqual(['c1', 'c3', 'c4']);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toBe('No se pudo leer el estado del módulo «meetings» del centro c2; se omite en esta pasada.');
  });

  it('lee en paralelo: ninguna lectura espera a la anterior', async () => {
    const { service } = serviceWith();
    let inFlight = 0;
    let peak = 0;
    vi.spyOn(service, 'isEnabled').mockImplementation(async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return true;
    });
    await service.filterEnabled(centers, 'meetings');
    expect(peak).toBe(centers.length);
  });
});
