import 'reflect-metadata';
import { and, asc, eq, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditLog, centerModules } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { AVAILABLE_MODULE_KEYS, MODULE_CATALOG_TOKEN } from './available-modules';
import { CenterModulesService } from './center-modules.service';
import { MODULE_CATALOG, availableModuleKeys } from './module-catalog';
import type { ModuleCatalog, ModuleKey } from './module-catalog';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;
/** El «lanzamiento» ocurrió hace 5 días: A (creado hace 10) es un centro existente; B (creado hoy), uno nuevo. */
const LAUNCH = new Date(Date.now() - 5 * DAY_MS).toISOString();

/**
 * Catálogo de lanzamiento: el real con M5 (`reports`) ya construido y declarado con `rolloutDefault`,
 * tal como lo dejaría el paquete que lo implemente (module-catalog.ts, «CÓMO LANZAR UN MÓDULO NUEVO»).
 */
const LAUNCHED: ModuleCatalog<ModuleKey> = MODULE_CATALOG.map((definition) =>
  definition.key === 'reports'
    ? { ...definition, implemented: true, rolloutDefault: { existingCentersBefore: LAUNCH, existingCentersEnabled: false } }
    : definition,
);

interface ModuleBody {
  key: ModuleKey;
  enabled: boolean;
  available: boolean;
  canEnable: { allowed: boolean; reason: string | null };
}
interface CenterModulesBody {
  centerId: string;
  changed?: boolean;
  modules: ModuleBody[];
}

/**
 * Salvaguarda del lanzamiento escalonado de un módulo nuevo (M5, M11) con la base de datos real: el
 * módulo aparece APAGADO en el centro que ya existía y ENCENDIDO en el que se crea después del
 * lanzamiento, sin migración ni filas. El superadmin lo enciende centro por centro y la fila propia
 * manda desde entonces. La lógica pura está en `module-catalog.spec.ts`.
 */
describe('Registro de módulos: lanzamiento escalonado de un módulo nuevo (rolloutDefault)', () => {
  let ctx: TwoCenters;
  let existing: TestCenter;
  let created: TestCenter;
  let service: CenterModulesService;

  const view = async (center: TestCenter): Promise<CenterModulesBody> => {
    const res = await ctx.call(ctx.regionalSuperadmin, 'GET', `/api/centers/${center.id}/modules`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as CenterModulesBody;
  };
  const reportsOf = async (center: TestCenter): Promise<ModuleBody> => {
    const found = (await view(center)).modules.find((module) => module.key === 'reports');
    if (found === undefined) {
      throw new Error('falta reports en la respuesta');
    }
    return found;
  };
  const mine = async (center: TestCenter) => {
    const res = await ctx.call(center.users.coordinacion, 'GET', '/api/me/modules');
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { modules: ModuleBody[] }).modules.find((module) => module.key === 'reports');
  };
  const put = (center: TestCenter, enabled: boolean) =>
    ctx.call(ctx.regionalSuperadmin, 'PUT', `/api/centers/${center.id}/modules/reports`, { enabled });
  const rowsOf = (center: TestCenter) =>
    ctx.inTenant(center, (tx) => tx.select().from(centerModules).orderBy(asc(centerModules.moduleKey)));
  const trailOf = (center: TestCenter) =>
    ctx.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.centerId, center.id), like(auditLog.action, 'center_module.%')))
      .orderBy(asc(auditLog.createdAt));

  beforeAll(async () => {
    ctx = await createTwoCenters({
      tag: 'cm-rollout',
      configure: (builder) =>
        builder
          .overrideProvider(MODULE_CATALOG_TOKEN)
          .useValue(LAUNCHED)
          .overrideProvider(AVAILABLE_MODULE_KEYS)
          .useValue(availableModuleKeys(LAUNCHED)),
    });
    ({ A: existing, B: created } = ctx);
    // A existía antes del lanzamiento; B se crea después (ahora).
    await ctx.sql`update centers set created_at = ${new Date(Date.now() - 10 * DAY_MS).toISOString()}::timestamptz where id = ${existing.id}`;
    service = ctx.app.get(CenterModulesService);
    service['cache'].clear();
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('el centro que existía antes del lanzamiento ve el módulo nuevo APAGADO, aunque sea activo por defecto y esté disponible', async () => {
    expect(await mine(existing)).toMatchObject({ key: 'reports', enabled: false, available: true });
    expect(await reportsOf(existing)).toMatchObject({ enabled: false, available: true, canEnable: { allowed: true, reason: null } });
    expect(await rowsOf(existing)).toEqual([]);
  });

  it('el centro creado desde el lanzamiento lo ve ENCENDIDO por defecto (defaultEnabled), también sin filas', async () => {
    expect(await mine(created)).toMatchObject({ key: 'reports', enabled: true, available: true });
    expect(await rowsOf(created)).toEqual([]);
  });

  it('los módulos que ya existían no cambian en ninguno de los dos centros', async () => {
    for (const center of [existing, created]) {
      const modules = (await view(center)).modules;
      for (const key of ['emergency_contacts', 'publications', 'surveys', 'meetings'] as const) {
        expect(modules.find((module) => module.key === key)?.enabled, `${center.key} ${key}`).toBe(true);
      }
      expect(modules.find((module) => module.key === 'snacks')?.enabled).toBe(false);
    }
  });

  it('apagarlo en el centro existente es un no-op: ya estaba apagado, no se escribe fila ni se audita', async () => {
    const res = await put(existing, false);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().changed).toBe(false);
    expect(await rowsOf(existing)).toEqual([]);
    expect(await trailOf(existing)).toEqual([]);
  });

  it('el superadmin lo enciende en el centro existente: queda su fila propia, auditada con «previous: false»', async () => {
    const res = await put(existing, true);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().changed).toBe(true);
    expect(await mine(existing)).toMatchObject({ enabled: true });
    expect(await rowsOf(existing)).toEqual([expect.objectContaining({ moduleKey: 'reports', enabled: true })]);
    const trail = await trailOf(existing);
    expect(trail).toHaveLength(1);
    expect(trail[0]).toMatchObject({ action: 'center_module.enabled', detail: expect.objectContaining({ module: 'reports', previous: false }) });
    // El otro centro no se entera.
    expect(await rowsOf(created)).toEqual([]);
  });

  it('la fila propia manda desde entonces: apagarlo y volver a encenderlo ya no depende de la fecha del lanzamiento', async () => {
    expect((await put(existing, false)).json().changed).toBe(true);
    expect(await mine(existing)).toMatchObject({ enabled: false });
    expect((await put(existing, true)).json().changed).toBe(true);
    expect(await mine(existing)).toMatchObject({ enabled: true });
    expect(await rowsOf(existing)).toHaveLength(1);
  });

  it('el centro nuevo lo puede apagar y su fila propia lo mantiene apagado', async () => {
    const res = await put(created, false);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().changed).toBe(true);
    expect(await mine(created)).toMatchObject({ enabled: false });
    expect(await trailOf(created)).toEqual([expect.objectContaining({ action: 'center_module.disabled', detail: expect.objectContaining({ previous: true }) })]);
  });

  it('un catálogo sin lanzamiento escalonado no consulta la fecha de creación del centro (sin consulta extra)', () => {
    const withoutRollout = MODULE_CATALOG.map((definition) => ({
      ...definition,
      rolloutDefault: undefined,
    }));
    const plain = new CenterModulesService(
      {} as never,
      {} as never,
      availableModuleKeys(withoutRollout),
      withoutRollout,
    );
    expect(plain['hasRollout']).toBe(false);
    expect(service['hasRollout']).toBe(true);
  });
});
