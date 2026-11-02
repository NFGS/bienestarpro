import 'reflect-metadata';
import { and, asc, eq, like } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditLog, centerModules } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { AVAILABLE_MODULE_KEYS, MODULE_CATALOG_TOKEN } from './available-modules';
import { CenterModulesService } from './center-modules.service';
import { MODULE_CATALOG, availableModuleKeys } from './module-catalog';
import type { ModuleCatalog, ModuleKey } from './module-catalog';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

/**
 * Dependencias ENTRE OPCIONALES y despliegues parciales. El catálogo real solo tiene dependencias
 * hacia el núcleo, que nunca se desactiva, así que la validación de dependencias (ADR-0019, «Deuda
 * técnica asumida») se ejercita aquí con un catálogo de prueba que usa las claves reales:
 *
 *     snacks  →  meetings  →  surveys        (además de lo que ya requerían)
 *
 * Y con un despliegue que NO ofrece `publications` ni `emergency_contacts` (aunque existen).
 */
const CATALOG: ModuleCatalog<ModuleKey> = MODULE_CATALOG.map((definition) => {
  if (definition.key === 'meetings') {
    return { ...definition, requires: [...definition.requires, 'surveys'] };
  }
  if (definition.key === 'snacks') {
    return { ...definition, requires: [...definition.requires, 'meetings'] };
  }
  return definition;
});
const AVAILABLE = availableModuleKeys(CATALOG, ['surveys', 'meetings', 'snacks']);

interface ModuleBody {
  key: ModuleKey;
  enabled: boolean;
  available: boolean;
  requires: ModuleKey[];
  requiredBy: ModuleKey[];
  canEnable: { allowed: boolean; reason: string | null };
  canDisable: { allowed: boolean; reason: string | null };
}
interface CenterModulesBody {
  centerId: string;
  changed?: boolean;
  modules: ModuleBody[];
}

const summary = (modules: { key: string; enabled: boolean; available: boolean }[]) =>
  Object.fromEntries(modules.map((module) => [module.key, [module.enabled, module.available]]));

describe('Registro de módulos: dependencias entre opcionales y despliegue parcial', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let service: CenterModulesService;

  const put = (centerId: string, key: string, enabled: boolean) =>
    ctx.call(ctx.regionalSuperadmin, 'PUT', `/api/centers/${centerId}/modules/${key}`, { enabled });
  const view = async (centerId: string): Promise<CenterModulesBody> =>
    (await ctx.call(ctx.regionalSuperadmin, 'GET', `/api/centers/${centerId}/modules`)).json() as CenterModulesBody;
  const moduleOf = (body: CenterModulesBody, key: ModuleKey): ModuleBody => {
    const found = body.modules.find((module) => module.key === key);
    if (found === undefined) {
      throw new Error(`falta ${key} en la respuesta`);
    }
    return found;
  };
  const rowsOf = (center: TestCenter) =>
    ctx.inTenant(center, (tx) => tx.select().from(centerModules).orderBy(asc(centerModules.moduleKey)));
  const trailOf = (center: TestCenter) =>
    ctx.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.centerId, center.id), like(auditLog.action, 'center_module.%')))
      .orderBy(asc(auditLog.createdAt));
  const baseline = new Map<string, number>();
  const newTrail = async (center: TestCenter) => (await trailOf(center)).slice(baseline.get(center.id) ?? 0);
  const conflict = (key: string, code: string, message: string, related: string[]) => ({
    statusCode: 409,
    code,
    module: key,
    message,
    related,
  });

  beforeAll(async () => {
    ctx = await createTwoCenters({
      tag: 'cm-deploy',
      configure: (builder) =>
        builder
          .overrideProvider(AVAILABLE_MODULE_KEYS)
          .useValue(AVAILABLE)
          .overrideProvider(MODULE_CATALOG_TOKEN)
          .useValue(CATALOG),
    });
    ({ A, B } = ctx);
    service = ctx.app.get(CenterModulesService);
  });

  beforeEach(async () => {
    for (const center of [A, B]) {
      baseline.set(center.id, (await trailOf(center)).length);
    }
  });

  afterEach(async () => {
    for (const center of [A, B]) {
      await ctx.inTenant(center, (tx) => tx.delete(centerModules));
    }
    service['cache'].clear();
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  describe('despliegue que no ofrece todos los módulos (MODULES_AVAILABLE)', () => {
    it('lo que no está en la lista aparece como no disponible e inactivo, aunque por defecto sea activo', async () => {
      for (const center of [A, B]) {
        const body = (await ctx.call(center.users.coordinacion, 'GET', '/api/me/modules')).json() as CenterModulesBody;
        expect(summary(body.modules)).toEqual({
          administration: [true, true],
          directory: [true, true],
          notifications: [true, true],
          emergency_contacts: [false, false], // existe, pero este despliegue no lo ofrece
          publications: [false, false], // idem
          surveys: [true, true],
          meetings: [true, true],
          reports: [false, false],
          local_ai: [false, false],
          snacks: [false, true],
          equipment: [false, false],
        });
      }
    });

    it.each([
      ['publications', 'Noticias y campañas'],
      ['emergency_contacts', 'Contactos de emergencia'],
    ])('«%s» no se puede activar: 409 MODULE_NOT_AVAILABLE («este despliegue no lo incluye»), sin escribir ni auditar', async (key, name) => {
      const res = await put(A.id, key, true);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json()).toStrictEqual(
        conflict(key, 'MODULE_NOT_AVAILABLE', `No se puede activar «${name}» porque este despliegue no lo incluye.`, []),
      );
      expect(await rowsOf(A)).toEqual([]);
      expect(await newTrail(A)).toEqual([]);
      const reason = moduleOf(await view(A.id), key as ModuleKey).canEnable;
      expect(reason).toEqual({
        allowed: false,
        reason: `No se puede activar «${name}» porque este despliegue no lo incluye.`,
      });
    });

    it('una fila enabled=true de un módulo no disponible se comporta como inactiva en todas las vistas', async () => {
      await ctx.inTenant(A, (tx) =>
        tx.insert(centerModules).values({ centerId: A.id, moduleKey: 'publications', enabled: true }),
      );
      service['cache'].clear();
      expect(await service.isEnabled(A.id, 'publications')).toBe(false);
      expect(moduleOf(await view(A.id), 'publications')).toMatchObject({ enabled: false, available: false });
      const mine = (await ctx.call(A.users.aprendiz, 'GET', '/api/me/modules')).json() as CenterModulesBody;
      expect(summary(mine.modules).publications).toEqual([false, false]);
    });

    it('desactivarlo con esa fila vieja la corrige (changed=true) y repetirlo no cambia nada', async () => {
      await ctx.inTenant(A, (tx) =>
        tx.insert(centerModules).values({ centerId: A.id, moduleKey: 'publications', enabled: true }),
      );
      service['cache'].clear();
      const first = await put(A.id, 'publications', false);
      expect(first.statusCode, first.body).toBe(200);
      expect(first.json().changed).toBe(true);
      expect((await rowsOf(A)).map((row) => [row.moduleKey, row.enabled])).toEqual([['publications', false]]);
      expect((await put(A.id, 'publications', false)).json().changed).toBe(false);
      expect(await newTrail(A)).toHaveLength(1);
    });

    it('B, sin filas, conserva el estado por defecto de este despliegue', async () => {
      await ctx.inTenant(A, (tx) =>
        tx.insert(centerModules).values({ centerId: A.id, moduleKey: 'surveys', enabled: false }),
      );
      service['cache'].clear();
      expect(summary((await view(B.id)).modules).surveys).toEqual([true, true]);
      expect(summary((await view(A.id)).modules).surveys).toEqual([false, true]);
    });
  });

  describe('dependencias entre opcionales (snacks → meetings → surveys)', () => {
    it('el estado inicial muestra quién depende de quién y qué se puede hacer', async () => {
      const body = await view(A.id);
      expect(moduleOf(body, 'surveys')).toMatchObject({
        enabled: true,
        requiredBy: ['meetings'],
        canDisable: {
          allowed: false,
          reason: 'No se puede desactivar «Encuestas» porque «Reuniones y agenda» depende de él.',
        },
      });
      expect(moduleOf(body, 'meetings')).toMatchObject({
        requires: ['notifications', 'directory', 'surveys'],
        requiredBy: ['snacks'],
        canDisable: { allowed: true, reason: null }, // snacks está inactivo: no bloquea
      });
      expect(moduleOf(body, 'snacks')).toMatchObject({
        enabled: false,
        requires: ['notifications', 'directory', 'meetings'],
        canEnable: { allowed: true, reason: null },
      });
    });

    it('no se desactiva un módulo del que depende otro ACTIVO: 409 con el nombre de quien bloquea, sin escribir ni auditar', async () => {
      const res = await put(A.id, 'surveys', false);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json()).toStrictEqual(
        conflict(
          'surveys',
          'MODULE_DEPENDENTS_ACTIVE',
          'No se puede desactivar «Encuestas» porque «Reuniones y agenda» depende de él.',
          ['meetings'],
        ),
      );
      expect(await rowsOf(A)).toEqual([]);
      expect(await newTrail(A)).toEqual([]);
      expect(moduleOf(await view(A.id), 'surveys').enabled).toBe(true);
    });

    it('solo bloquean los dependientes ACTIVOS: con snacks activo, meetings queda bloqueado; encuestas sigue bloqueado por meetings', async () => {
      expect((await put(A.id, 'snacks', true)).statusCode).toBe(200);

      const meetings = await put(A.id, 'meetings', false);
      expect(meetings.statusCode).toBe(409);
      expect(meetings.json()).toStrictEqual(
        conflict(
          'meetings',
          'MODULE_DEPENDENTS_ACTIVE',
          'No se puede desactivar «Reuniones y agenda» porque «Servicio de alimentación (refrigerios)» depende de él.',
          ['snacks'],
        ),
      );
      const surveys = await put(A.id, 'surveys', false);
      expect(surveys.statusCode).toBe(409);
      expect(surveys.json().related).toEqual(['meetings']); // solo el dependiente directo
      expect(await newTrail(A)).toHaveLength(1); // solo el alta de snacks
    });

    it('para apagar la cadena hay que ir de arriba abajo; para encenderla, de abajo arriba', async () => {
      expect((await put(A.id, 'snacks', true)).statusCode).toBe(200);
      for (const key of ['snacks', 'meetings', 'surveys']) {
        const off = await put(A.id, key, false);
        expect(off.statusCode, `${key}: ${off.body}`).toBe(200);
        expect(off.json().changed, key).toBe(true);
      }
      expect(summary((await view(A.id)).modules)).toMatchObject({
        surveys: [false, true],
        meetings: [false, true],
        snacks: [false, true],
      });

      const snacks = await put(A.id, 'snacks', true);
      expect(snacks.statusCode).toBe(409);
      expect(snacks.json()).toStrictEqual(
        conflict(
          'snacks',
          'MODULE_DEPENDENCY_INACTIVE',
          'No se puede activar «Servicio de alimentación (refrigerios)» porque necesita que «Reuniones y agenda» esté activo.',
          ['meetings'],
        ),
      );
      const meetings = await put(A.id, 'meetings', true);
      expect(meetings.statusCode).toBe(409);
      expect(meetings.json()).toStrictEqual(
        conflict(
          'meetings',
          'MODULE_DEPENDENCY_INACTIVE',
          'No se puede activar «Reuniones y agenda» porque necesita que «Encuestas» esté activo.',
          ['surveys'],
        ),
      );
      // Los rechazos no escribieron ni auditaron: solo quedan los 4 cambios reales (alta de snacks + 3 bajas).
      expect(await newTrail(A)).toHaveLength(4);

      for (const key of ['surveys', 'meetings', 'snacks']) {
        const on = await put(A.id, key, true);
        expect(on.statusCode, `${key}: ${on.body}`).toBe(200);
        expect(on.json().changed, key).toBe(true);
      }
      expect(summary((await view(A.id)).modules)).toMatchObject({
        surveys: [true, true],
        meetings: [true, true],
        snacks: [true, true],
      });
    });

    it('canEnable y canDisable de la respuesta explican el bloqueo con el mismo mensaje', async () => {
      expect((await put(A.id, 'snacks', true)).statusCode).toBe(200);
      expect((await put(A.id, 'snacks', false)).statusCode).toBe(200);
      expect((await put(A.id, 'meetings', false)).statusCode).toBe(200);
      const body = await view(A.id);
      expect(moduleOf(body, 'snacks').canEnable).toEqual({
        allowed: false,
        reason: 'No se puede activar «Servicio de alimentación (refrigerios)» porque necesita que «Reuniones y agenda» esté activo.',
      });
      expect(moduleOf(body, 'surveys').canDisable).toEqual({ allowed: true, reason: null });
      expect(moduleOf(body, 'meetings').canEnable).toEqual({ allowed: true, reason: null });
    });

    it('cada centro valida con SU estado: lo que A apagó no habilita a B', async () => {
      expect((await put(A.id, 'meetings', false)).statusCode).toBe(200);
      expect((await put(A.id, 'surveys', false)).statusCode).toBe(200);
      // En B meetings sigue activo, así que apagar encuestas sigue bloqueado.
      const res = await put(B.id, 'surveys', false);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json().related).toEqual(['meetings']);
      expect(await rowsOf(B)).toEqual([]);
      expect(await newTrail(B)).toEqual([]);
    });

    it('apagar en cascada por una fila externa: los dependientes quedan inactivos y reactivar la base los restaura', async () => {
      expect((await put(A.id, 'snacks', true)).statusCode).toBe(200);
      // Alguien apaga «encuestas» por fuera de la API (otro proceso, un script): los dependientes no pueden seguir activos.
      await ctx.inTenant(A, (tx) =>
        tx
          .insert(centerModules)
          .values({ centerId: A.id, moduleKey: 'surveys', enabled: false })
          .onConflictDoUpdate({ target: [centerModules.centerId, centerModules.moduleKey], set: { enabled: false } }),
      );
      service['cache'].clear();

      const cascaded = await view(A.id);
      expect(summary(cascaded.modules)).toMatchObject({
        surveys: [false, true],
        meetings: [false, true], // su fila no existe y el valor por defecto es «activo», pero depende de encuestas
        snacks: [false, true], // su fila dice «activo», pero depende de meetings
      });
      expect(moduleOf(cascaded, 'meetings').canEnable.reason).toBe(
        'No se puede activar «Reuniones y agenda» porque necesita que «Encuestas» esté activo.',
      );
      expect(await service.isEnabled(A.id, 'snacks')).toBe(false);

      // Al reactivar encuestas, meetings (valor por defecto) y snacks (fila true) vuelven solos.
      expect((await put(A.id, 'surveys', true)).statusCode).toBe(200);
      expect(summary((await view(A.id)).modules)).toMatchObject({
        surveys: [true, true],
        meetings: [true, true],
        snacks: [true, true],
      });
    });
  });

  describe('carreras entre cambios de módulos que dependen entre sí', () => {
    it('activar «meetings» y desactivar «surveys» a la vez: nunca quedan los dos cambios aplicados', async () => {
      for (let round = 0; round < 8; round += 1) {
        // Punto de partida: encuestas activa, reuniones inactiva (se puede encender y se puede apagar encuestas).
        expect((await put(A.id, 'meetings', false)).statusCode).toBe(200);
        expect((await put(A.id, 'surveys', true)).statusCode).toBe(200);

        const [enableMeetings, disableSurveys] = await Promise.all([
          put(A.id, 'meetings', true),
          put(A.id, 'surveys', false),
        ]);
        const statuses = [enableMeetings.statusCode, disableSurveys.statusCode].sort();
        expect(statuses, `ronda ${round}: ${enableMeetings.body} | ${disableSurveys.body}`).toEqual([200, 409]);

        const state = summary((await view(A.id)).modules);
        // Estado coherente: reuniones activa exige encuestas activa.
        expect(state.meetings[0] === true && state.surveys[0] === false, `ronda ${round}: ${JSON.stringify(state)}`).toBe(false);
      }
    });
  });
});
