import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { and, asc, eq, like } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { APP_ROLES } from '../auth/roles.constants';
import { auditLog, centerModules, publications, users } from '../db/schema';
import {
  createTwoCenters,
  expectDenied,
  findLeaks,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';
import { AVAILABLE_MODULE_KEYS } from './available-modules';
import { CenterModulesService } from './center-modules.service';
import { MODULE_CATALOG, MODULE_KEYS, availableModuleKeys } from './module-catalog';
import type { ModuleKey } from './module-catalog';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const ownerUrl = process.env.MIGRATIONS_DATABASE_URL;

interface ModuleBody {
  id: string;
  key: ModuleKey;
  name: string;
  core: boolean;
  mvp: boolean;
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

/** [activo, disponible] de un centro sin filas, con el despliegue por defecto (todo lo implementado). */
const DEFAULTS: Record<ModuleKey, readonly [boolean, boolean]> = {
  administration: [true, true],
  directory: [true, true],
  notifications: [true, true],
  emergency_contacts: [true, true],
  publications: [true, true],
  surveys: [true, true],
  meetings: [true, true],
  reports: [false, false], // por defecto activo, pero aún no existe
  local_ai: [false, false], // idem
  snacks: [false, true], // M1 existe pero nace inactivo
  equipment: [false, false], // M3: inactivo y no disponible
};

const CORE: readonly ModuleKey[] = ['administration', 'directory', 'notifications'];
const ROLES_WITHOUT_ACCESS = ['auxiliar', 'instructor', 'vocero', 'aprendiz', 'cafeteria', 'porteria'] as const;

/** Resumen `{ clave: [activo, disponible] }` para comparar con `DEFAULTS` de un vistazo. */
const summary = (modules: { key: string; enabled: boolean; available: boolean }[]) =>
  Object.fromEntries(modules.map((module) => [module.key, [module.enabled, module.available]]));

describe('Registro de módulos: API, roles, dependencias, auditoría, caché e independencia entre centros', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let service: CenterModulesService;

  const modulesUrl = (centerId: string, key?: string) =>
    `/api/centers/${centerId}/modules${key === undefined ? '' : `/${key}`}`;
  const put = (actor: Parameters<TwoCenters['call']>[0], centerId: string, key: string, enabled: unknown) =>
    ctx.call(actor, 'PUT', modulesUrl(centerId, key), { enabled });
  const read = (actor: Parameters<TwoCenters['call']>[0], centerId: string) =>
    ctx.call(actor, 'GET', modulesUrl(centerId));
  const mine = (actor: Parameters<TwoCenters['call']>[0]) => ctx.call(actor, 'GET', '/api/me/modules');
  const moduleOf = (body: CenterModulesBody, key: ModuleKey): ModuleBody => {
    const found = body.modules.find((module) => module.key === key);
    if (found === undefined) {
      throw new Error(`falta ${key} en la respuesta`);
    }
    return found;
  };
  const stateOf = async (centerId: string, key: ModuleKey) =>
    moduleOf((await read(ctx.regionalSuperadmin, centerId)).json() as CenterModulesBody, key).enabled;
  const rowsOf = (center: TestCenter) =>
    ctx.inTenant(center, (tx) => tx.select().from(centerModules).orderBy(asc(centerModules.moduleKey)));
  const trailOf = (center: TestCenter) =>
    ctx.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.centerId, center.id), like(auditLog.action, 'center_module.%')))
      .orderBy(asc(auditLog.createdAt));
  /**
   * La bitácora es de solo inserción (migración 0022): las filas de pruebas anteriores no se
   * pueden borrar con el rol de aplicación, así que cada prueba mira solo lo que ELLA agregó.
   */
  const baseline = new Map<string, number>();
  const newTrail = async (center: TestCenter) => (await trailOf(center)).slice(baseline.get(center.id) ?? 0);
  /** Deja los dos centros sin filas (estado por defecto) y sin nada en la caché. */
  const reset = async () => {
    for (const center of [A, B]) {
      await ctx.inTenant(center, (tx) => tx.delete(centerModules));
    }
    service['cache'].clear();
  };

  beforeAll(async () => {
    ctx = await createTwoCenters({
      tag: 'cm-main',
      // Determinista: no depende de MODULES_AVAILABLE del entorno de quien corre las pruebas.
      configure: (builder) =>
        builder.overrideProvider(AVAILABLE_MODULE_KEYS).useValue(availableModuleKeys(MODULE_CATALOG)),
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
    vi.useRealTimers();
    vi.restoreAllMocks();
    await reset();
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  describe('GET /api/me/modules (cualquier usuario autenticado)', () => {
    it.each([...APP_ROLES])('como %s: el estado de los módulos de su centro, con la forma exacta del contrato', async (role) => {
      for (const center of [A, B]) {
        const res = await mine(center.users[role]);
        expect(res.statusCode, `${role}/${center.key}: ${res.body}`).toBe(200);
        const body = res.json() as { centerId: string; modules: Record<string, unknown>[] };
        expect(Object.keys(body).sort()).toEqual(['centerId', 'modules']);
        expect(body.centerId).toBe(center.id);
        expect(body.modules.map((module) => module.key)).toEqual([...MODULE_KEYS]);
        for (const module of body.modules) {
          expect(Object.keys(module).sort()).toEqual(['available', 'core', 'enabled', 'id', 'key', 'name']);
        }
        expect(summary(body.modules as never)).toEqual(DEFAULTS);
        expect(body.modules.filter((module) => module.core).map((module) => module.key)).toEqual(CORE);
      }
    });

    it('los identificadores y los nombres son los del registro (M1…M11, español)', async () => {
      const body = (await mine(A.users.aprendiz)).json() as { modules: { id: string; key: string; name: string }[] };
      expect(body.modules.map((module) => [module.id, module.key, module.name])).toEqual(
        MODULE_CATALOG.map((definition) => [definition.id, definition.key, definition.name]),
      );
    });

    it('el superadmin sin centro recibe centerId nulo y «activo» igual a «disponible»', async () => {
      const res = await mine(ctx.regionalSuperadmin);
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as { centerId: string | null; modules: { key: string; enabled: boolean; available: boolean }[] };
      expect(body.centerId).toBeNull();
      expect(body.modules.map((module) => module.key)).toEqual([...MODULE_KEYS]);
      for (const module of body.modules) {
        expect(module.enabled, module.key).toBe(module.available);
      }
      // snacks existe y por eso aparece como disponible (y «activo» para el superadmin regional); reports no existe.
      expect(summary(body.modules)).toMatchObject({ snacks: [true, true], reports: [false, false], surveys: [true, true] });
    });

    it('lo que cambia en un centro no cambia lo que ve el superadmin regional (no pertenece a ninguno)', async () => {
      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', false)).statusCode).toBe(200);
      const body = (await mine(ctx.regionalSuperadmin)).json() as { modules: { key: string; enabled: boolean }[] };
      expect(body.modules.find((module) => module.key === 'surveys')?.enabled).toBe(true);
    });

    it('una cuenta que no es superadmin y no tiene centro recibe todo inactivo (falla cerrado)', async () => {
      const [orphan] = await ctx.db
        .insert(users)
        .values({
          centerId: null,
          document: ctx.document(),
          email: ctx.email('huerfana'),
          name: 'Cuenta sin centro [cm-main]',
          passwordHash: 'sin-clave-valida',
          role: 'coordinacion',
        })
        .returning();
      const res = await mine(await ctx.signToken(orphan));
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as { centerId: string | null; modules: { key: string; enabled: boolean; available: boolean }[] };
      expect(body.centerId).toBeNull();
      expect(body.modules.every((module) => module.enabled === false)).toBe(true);
      expect(body.modules.find((module) => module.key === 'directory')?.available).toBe(true);
    });

    it('sin sesión o con un token falso responde 401', async () => {
      for (const actor of [null, 'esto.no.es.un.token']) {
        expect((await mine(actor)).statusCode).toBe(401);
      }
    });
  });

  describe('GET /api/centers/:id/modules (superadmin; coordinación solo su centro y en lectura)', () => {
    it('el superadmin (regional o de un centro) lee cualquier centro, con requiredBy y canEnable/canDisable', async () => {
      for (const actor of [ctx.regionalSuperadmin, A.users.superadmin]) {
        for (const center of [A, B]) {
          const res = await read(actor, center.id);
          expect(res.statusCode, res.body).toBe(200);
          const body = res.json() as CenterModulesBody;
          expect(body.centerId).toBe(center.id);
          expect(body.modules.map((module) => module.key)).toEqual([...MODULE_KEYS]);
          expect(summary(body.modules)).toEqual(DEFAULTS);
          expect(moduleOf(body, 'notifications')).toMatchObject({
            id: 'M2',
            core: true,
            mvp: true,
            requires: ['directory'],
            requiredBy: ['publications', 'surveys', 'meetings', 'snacks'],
            canEnable: { allowed: false, reason: 'Ya está activo.' },
            canDisable: {
              allowed: false,
              reason: 'No se puede desactivar «Notificaciones» porque es un módulo núcleo y siempre debe estar activo.',
            },
          });
          expect(moduleOf(body, 'surveys')).toMatchObject({
            canEnable: { allowed: false, reason: 'Ya está activo.' },
            canDisable: { allowed: true, reason: null },
          });
          expect(moduleOf(body, 'snacks')).toMatchObject({
            enabled: false,
            available: true,
            mvp: false,
            canDisable: { allowed: false, reason: 'Ya está inactivo.' },
            canEnable: { allowed: true, reason: null },
          });
          expect(moduleOf(body, 'reports')).toMatchObject({
            enabled: false,
            available: false,
            canEnable: { allowed: false, reason: 'No se puede activar «Informes» porque todavía no está construido.' },
          });
        }
      }
    });

    it('la coordinación lee su propio centro y refleja sus cambios', async () => {
      const own = await read(A.users.coordinacion, A.id);
      expect(own.statusCode, own.body).toBe(200);
      expect((own.json() as CenterModulesBody).centerId).toBe(A.id);
      expect(summary((own.json() as CenterModulesBody).modules)).toEqual(DEFAULTS);

      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', false)).statusCode).toBe(200);
      const after = (await read(A.users.coordinacion, A.id)).json() as CenterModulesBody;
      expect(moduleOf(after, 'surveys').enabled).toBe(false);
    });

    it('la coordinación NO lee el centro de otro: 404 sin rastro del otro centro (también con un id inexistente)', async () => {
      for (const [own, other] of [
        [A, B],
        [B, A],
      ] as const) {
        expectDenied(`coordinación de ${own.key} lee los módulos de ${other.key}`, await read(own.users.coordinacion, other.id), other.needles);
      }
      const missing = await read(A.users.coordinacion, '99999999-9999-4999-8999-999999999999');
      expect(missing.statusCode).toBe(404);
      // Mismo cuerpo que con un centro ajeno: no se puede distinguir «existe» de «no existe».
      const foreign = await read(A.users.coordinacion, B.id);
      expect(foreign.json()).toEqual(missing.json());
    });

    it('un id que no es UUID responde 400; un centro inexistente, 404 para el superadmin', async () => {
      expect((await ctx.call(ctx.regionalSuperadmin, 'GET', '/api/centers/no-es-uuid/modules')).statusCode).toBe(400);
      const missing = await read(ctx.regionalSuperadmin, '99999999-9999-4999-8999-999999999999');
      expect(missing.statusCode).toBe(404);
      expect(missing.json().message).toBe('Centro no encontrado');
    });

    it.each([...ROLES_WITHOUT_ACCESS])('%s recibe 403 (el aprendiz y el resto no leen la configuración de módulos)', async (role) => {
      for (const center of [A, B]) {
        expectDenied(`${role} de A lee ${center.key}`, await read(A.users[role], center.id), B.needles, [403]);
      }
    });

    it('una coordinación sin centro asignado recibe 403 (no hay lista vacía ni de todos)', async () => {
      const [orphan] = await ctx.db
        .insert(users)
        .values({
          centerId: null,
          document: ctx.document(),
          email: ctx.email('coord-sin-centro'),
          name: 'Coordinación sin centro [cm-main]',
          passwordHash: 'sin-clave-valida',
          role: 'coordinacion',
        })
        .returning();
      const res = await read(await ctx.signToken(orphan), A.id);
      expect(res.statusCode, res.body).toBe(403);
      expect(res.json().message).toBe('Tu usuario no tiene centro asignado');
    });

    it('sin sesión responde 401', async () => {
      expect((await read(null, A.id)).statusCode).toBe(401);
    });
  });

  describe('PUT /api/centers/:id/modules/:key (solo el superadmin)', () => {
    it('la coordinación no puede activar ni desactivar, ni en su centro ni en otro; no cambia nada ni se audita', async () => {
      for (const target of [A, B]) {
        for (const [key, enabled] of [
          ['surveys', false],
          ['snacks', true],
        ] as const) {
          expectDenied(
            `coordinación de A: ${enabled ? 'activa' : 'desactiva'} ${key} en ${target.key}`,
            await put(A.users.coordinacion, target.id, key, enabled),
            B.needles,
            [403],
          );
        }
      }
      expect(await rowsOf(A)).toEqual([]);
      expect(await rowsOf(B)).toEqual([]);
      expect(await newTrail(A)).toEqual([]);
      expect(await newTrail(B)).toEqual([]);
    });

    it.each([...ROLES_WITHOUT_ACCESS])('%s recibe 403 y no cambia nada', async (role) => {
      expectDenied(`${role} desactiva surveys`, await put(A.users[role], A.id, 'surveys', false), B.needles, [403]);
      expect(await rowsOf(A)).toEqual([]);
    });

    it('sin sesión o con un token falso responde 401', async () => {
      for (const actor of [null, 'esto.no.es.un.token']) {
        expect((await put(actor, A.id, 'surveys', false)).statusCode).toBe(401);
      }
      expect(await rowsOf(A)).toEqual([]);
    });

    it('el superadmin regional y el superadmin de un centro pueden cambiar cualquier centro (alcance regional)', async () => {
      for (const actor of [ctx.regionalSuperadmin, A.users.superadmin]) {
        const off = await put(actor, B.id, 'surveys', false);
        expect(off.statusCode, off.body).toBe(200);
        expect(await stateOf(B.id, 'surveys')).toBe(false);
        const on = await put(actor, B.id, 'surveys', true);
        expect(on.statusCode, on.body).toBe(200);
        expect(await stateOf(B.id, 'surveys')).toBe(true);
      }
    });

    it('desactivar y reactivar un módulo opcional: responde el estado nuevo y cambia lo que ve cada rol de inmediato', async () => {
      const off = await put(ctx.regionalSuperadmin, A.id, 'surveys', false);
      expect(off.statusCode, off.body).toBe(200);
      const body = off.json() as CenterModulesBody;
      expect(Object.keys(body).sort()).toEqual(['centerId', 'changed', 'modules']);
      expect(body.centerId).toBe(A.id);
      expect(body.changed).toBe(true);
      expect(moduleOf(body, 'surveys')).toMatchObject({
        enabled: false,
        available: true,
        canEnable: { allowed: true, reason: null },
        canDisable: { allowed: false, reason: 'Ya está inactivo.' },
      });
      // El resto no se tocó.
      expect(summary(body.modules)).toEqual({ ...DEFAULTS, surveys: [false, true] });

      for (const role of ['coordinacion', 'aprendiz', 'instructor'] as const) {
        const view = (await mine(A.users[role])).json() as { modules: { key: string; enabled: boolean }[] };
        expect(view.modules.find((module) => module.key === 'surveys')?.enabled, role).toBe(false);
      }

      const on = await put(ctx.regionalSuperadmin, A.id, 'surveys', true);
      expect(on.statusCode, on.body).toBe(200);
      expect(on.json().changed).toBe(true);
      expect(summary((await mine(A.users.aprendiz)).json().modules)).toEqual(DEFAULTS);
    });

    it('se puede activar un módulo implementado que nace inactivo (snacks) y volver a apagarlo', async () => {
      const on = await put(ctx.regionalSuperadmin, A.id, 'snacks', true);
      expect(on.statusCode, on.body).toBe(200);
      expect(moduleOf(on.json(), 'snacks')).toMatchObject({ enabled: true, available: true });
      expect(summary((await mine(A.users.coordinacion)).json().modules).snacks).toEqual([true, true]);
      expect(summary((await mine(B.users.coordinacion)).json().modules).snacks).toEqual([false, true]);

      const off = await put(ctx.regionalSuperadmin, A.id, 'snacks', false);
      expect(off.statusCode, off.body).toBe(200);
      expect(summary((await mine(A.users.coordinacion)).json().modules).snacks).toEqual([false, true]);
    });

    it('el estado queda en center_modules con el centro, la clave, quién lo cambió y cuándo', async () => {
      const before = Date.now();
      expect((await put(A.users.superadmin, A.id, 'meetings', false)).statusCode).toBe(200);
      const rows = await rowsOf(A);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ centerId: A.id, moduleKey: 'meetings', enabled: false, updatedBy: A.users.superadmin.id, config: {} });
      expect(rows[0].updatedAt.getTime()).toBeGreaterThanOrEqual(before - 5_000);
      expect(await rowsOf(B)).toEqual([]);

      // Volver a cambiar actualiza la misma fila (no agrega otra) y la autoría.
      expect((await put(ctx.regionalSuperadmin, A.id, 'meetings', true)).statusCode).toBe(200);
      const again = await rowsOf(A);
      expect(again).toHaveLength(1);
      expect(again[0]).toMatchObject({ moduleKey: 'meetings', enabled: true, updatedBy: ctx.regionalSuperadmin.id });
      expect(again[0].updatedAt.getTime()).toBeGreaterThanOrEqual(rows[0].updatedAt.getTime());
    });

    it('pedir el estado en el que ya está es idempotente: 200, changed=false, sin escribir ni auditar', async () => {
      // Sin fila y con el valor por defecto: no se crea una fila innecesaria.
      for (const [key, enabled] of [
        ['surveys', true],
        ['snacks', false],
        ['directory', true],
      ] as const) {
        const res = await put(ctx.regionalSuperadmin, A.id, key, enabled);
        expect(res.statusCode, `${key}: ${res.body}`).toBe(200);
        expect(res.json().changed, key).toBe(false);
      }
      expect(await rowsOf(A)).toEqual([]);
      expect(await newTrail(A)).toEqual([]);

      // Con fila: repetir el mismo valor tampoco escribe ni audita.
      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', false)).json().changed).toBe(true);
      const rows = await rowsOf(A);
      const trail = await newTrail(A);
      expect(trail).toHaveLength(1);
      const repeat = await put(ctx.regionalSuperadmin, A.id, 'surveys', false);
      expect(repeat.statusCode).toBe(200);
      expect(repeat.json().changed).toBe(false);
      expect(await rowsOf(A)).toEqual(rows);
      expect(await newTrail(A)).toEqual(trail);
    });

    it('«desactivar no borra datos»: los datos del módulo siguen ahí y reactivar los restaura', async () => {
      const created = await ctx.call(A.users.coordinacion, 'POST', '/api/publications', {
        type: 'noticia',
        title: 'Noticia que debe sobrevivir',
        content: 'Contenido de una noticia creada antes de apagar el módulo',
      });
      expect(created.statusCode, created.body).toBe(201);
      const id = created.json().id as string;
      const countRows = () =>
        ctx.inTenant(A, async (tx) => (await tx.select({ id: publications.id }).from(publications).where(eq(publications.id, id))).length);

      expect(await countRows()).toBe(1);
      expect((await put(ctx.regionalSuperadmin, A.id, 'publications', false)).statusCode).toBe(200);
      expect(await countRows()).toBe(1);
      expect((await put(ctx.regionalSuperadmin, A.id, 'publications', true)).statusCode).toBe(200);
      expect(await countRows()).toBe(1);
    });

    describe('núcleo intocable', () => {
      it.each([
        ['administration', 'Administración'],
        ['directory', 'Fichas por jornada'],
        ['notifications', 'Notificaciones'],
      ])('«%s» no se desactiva: 409 MODULE_CORE con el mensaje en español, sin escribir ni auditar', async (key, name) => {
        const res = await put(ctx.regionalSuperadmin, A.id, key, false);
        expect(res.statusCode, res.body).toBe(409);
        expect(res.json()).toStrictEqual({
          statusCode: 409,
          code: 'MODULE_CORE',
          module: key,
          message: `No se puede desactivar «${name}» porque es un módulo núcleo y siempre debe estar activo.`,
          related: [],
        });
        expect(await rowsOf(A)).toEqual([]);
        expect(await newTrail(A)).toEqual([]);
        expect(await stateOf(A.id, key as ModuleKey)).toBe(true);
      });

      it('activar un núcleo (ya activo) es un no-op válido', async () => {
        const res = await put(ctx.regionalSuperadmin, A.id, 'notifications', true);
        expect(res.statusCode).toBe(200);
        expect(res.json().changed).toBe(false);
      });

      it('una fila manipulada que diga «núcleo apagado» no apaga el núcleo', async () => {
        await ctx.inTenant(A, (tx) =>
          tx.insert(centerModules).values({ centerId: A.id, moduleKey: 'directory', enabled: false }),
        );
        service['cache'].clear();
        const body = (await read(ctx.regionalSuperadmin, A.id)).json() as CenterModulesBody;
        expect(moduleOf(body, 'directory')).toMatchObject({ enabled: true, available: true });
        expect((await mine(A.users.coordinacion)).json().modules.find((module: ModuleBody) => module.key === 'directory').enabled).toBe(true);
      });
    });

    describe('módulos no disponibles', () => {
      it.each([
        ['reports', 'Informes'],
        ['local_ai', 'IA Local'],
        ['equipment', 'Control de equipos portátiles (portería)'],
      ])('«%s» no se puede activar: 409 MODULE_NOT_AVAILABLE, sin escribir ni auditar', async (key, name) => {
        const res = await put(ctx.regionalSuperadmin, A.id, key, true);
        expect(res.statusCode, res.body).toBe(409);
        expect(res.json()).toStrictEqual({
          statusCode: 409,
          code: 'MODULE_NOT_AVAILABLE',
          module: key,
          message: `No se puede activar «${name}» porque todavía no está construido.`,
          related: [],
        });
        expect(await rowsOf(A)).toEqual([]);
        expect(await newTrail(A)).toEqual([]);
      });

      it('desactivar uno que no está disponible (por defecto «activo») deja fijada la decisión; repetirla no cambia nada', async () => {
        // «reports» es activo por defecto pero no existe, así que hoy está inactivo. Pedir «inactivo» no
        // cambia lo que se ve, pero guarda la decisión: el día que exista no se enciende por sorpresa.
        const first = await put(ctx.regionalSuperadmin, A.id, 'reports', false);
        expect(first.statusCode, first.body).toBe(200);
        expect(first.json().changed).toBe(true);
        expect((await rowsOf(A)).map((row) => [row.moduleKey, row.enabled])).toEqual([['reports', false]]);
        expect((await newTrail(A)).map((entry) => entry.action)).toEqual(['center_module.disabled']);

        const again = await put(ctx.regionalSuperadmin, A.id, 'reports', false);
        expect(again.json().changed).toBe(false);
        expect(await newTrail(A)).toHaveLength(1);
      });
    });

    describe('validación de la petición', () => {
      it('una clave de módulo desconocida responde 404 (aunque el centro exista)', async () => {
        for (const key of ['nada', 'Surveys', 'emergency-contacts', 'constructor', '__proto__', 'surveys%20']) {
          const res = await put(ctx.regionalSuperadmin, A.id, key, false);
          expect(res.statusCode, `${key}: ${res.body}`).toBe(404);
          expect(res.json().message).toBe('Módulo no encontrado');
        }
        expect(await rowsOf(A)).toEqual([]);
      });

      it('un centro inexistente responde 404 y no se crea ninguna fila', async () => {
        const res = await put(ctx.regionalSuperadmin, '99999999-9999-4999-8999-999999999999', 'surveys', false);
        expect(res.statusCode, res.body).toBe(404);
        expect(res.json().message).toBe('Centro no encontrado');
        const [{ n }] = await ctx.sql<{ n: number }[]>`
          select count(*)::int as n from pg_class where relname = 'center_modules'`;
        expect(n).toBe(1);
      });

      it('un id de centro que no es UUID responde 400', async () => {
        const res = await ctx.call(ctx.regionalSuperadmin, 'PUT', '/api/centers/no-es-uuid/modules/surveys', { enabled: false });
        expect(res.statusCode).toBe(400);
      });

      it.each([
        ['sin cuerpo', undefined],
        ['cuerpo vacío', {}],
        ['enabled como texto', { enabled: 'false' }],
        ['enabled como número', { enabled: 0 }],
        ['enabled nulo', { enabled: null }],
        ['otro campo', { activo: false }],
      ])('un cuerpo inválido (%s) responde 400 y no cambia nada', async (_caso, payload) => {
        const res = await ctx.call(ctx.regionalSuperadmin, 'PUT', modulesUrl(A.id, 'surveys'), payload);
        expect(res.statusCode, res.body).toBe(400);
        expect(await rowsOf(A)).toEqual([]);
      });

      it('los campos de más del cuerpo se descartan', async () => {
        const res = await ctx.call(ctx.regionalSuperadmin, 'PUT', modulesUrl(A.id, 'surveys'), {
          enabled: false,
          centerId: B.id,
          updatedBy: B.users.superadmin.id,
          config: { hack: true },
        });
        expect(res.statusCode, res.body).toBe(200);
        const rows = await rowsOf(A);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ centerId: A.id, updatedBy: ctx.regionalSuperadmin.id, config: {} });
        expect(await rowsOf(B)).toEqual([]);
      });
    });
  });

  describe('auditoría atómica (RF-04)', () => {
    it('cada cambio efectivo deja un registro center_module.disabled / center_module.enabled con centro, clave y usuario', async () => {
      expect((await put(A.users.superadmin, A.id, 'surveys', false)).statusCode).toBe(200);
      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', true)).statusCode).toBe(200);

      const trail = await newTrail(A);
      expect(trail.map((entry) => entry.action)).toEqual(['center_module.disabled', 'center_module.enabled']);
      expect(trail[0]).toMatchObject({
        centerId: A.id,
        actorId: A.users.superadmin.id,
        actorEmail: A.users.superadmin.email,
        entity: 'center',
        entityId: A.id,
        detail: { centerId: A.id, module: 'surveys', userId: A.users.superadmin.id, previous: true },
      });
      expect(trail[1]).toMatchObject({
        centerId: A.id,
        actorId: ctx.regionalSuperadmin.id,
        detail: { centerId: A.id, module: 'surveys', userId: ctx.regionalSuperadmin.id, previous: false },
      });
      // El detalle solo trae esos cuatro campos: nada de nombres, correos ni datos del módulo.
      expect(Object.keys(trail[0].detail as object).sort()).toEqual(['centerId', 'module', 'previous', 'userId']);
      expect(await newTrail(B)).toEqual([]);
    });

    it('lo rechazado y lo que no cambia nada no se audita', async () => {
      await put(ctx.regionalSuperadmin, A.id, 'administration', false); // 409
      await put(ctx.regionalSuperadmin, A.id, 'reports', true); // 409
      await put(ctx.regionalSuperadmin, A.id, 'nada', true); // 404
      await put(A.users.coordinacion, A.id, 'surveys', false); // 403
      await put(ctx.regionalSuperadmin, A.id, 'surveys', true); // no-op
      expect(await newTrail(A)).toEqual([]);
    });

    it('la coordinación de cada centro ve en su bitácora solo los cambios de su centro (RF-04)', async () => {
      type Page = { items: { centerId: string; detail: { module: string } }[]; total: number };
      // El superadmin de un centro es regional: si cambió módulos de OTRO centro (otra prueba lo hace),
      // su nombre figura como autor en esa bitácora, y eso es lo esperado. El resto de A no debe aparecer.
      const regionalActorsOut = (center: TestCenter) =>
        center.needles.filter(
          (needle) =>
            ![center.users.superadmin.id, center.users.superadmin.email, center.users.superadmin.document].includes(needle),
        );
      const audit = async (center: TestCenter) =>
        ctx.call(center.users.coordinacion, 'GET', '/api/audit?action=center_module.disabled&limit=100');
      const [totalBeforeA, totalBeforeB] = [
        ((await audit(A)).json() as Page).total,
        ((await audit(B)).json() as Page).total,
      ];

      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', false)).statusCode).toBe(200);
      expect((await put(ctx.regionalSuperadmin, B.id, 'meetings', false)).statusCode).toBe(200);

      const seenByA = await audit(A);
      const pageA = seenByA.json() as Page;
      expect(pageA.total).toBe(totalBeforeA + 1);
      expect(pageA.items.every((item) => item.centerId === A.id)).toBe(true);
      expect(pageA.items[0].detail.module).toBe('surveys'); // la más reciente primero
      expect(findLeaks(seenByA.body, regionalActorsOut(B))).toEqual([]);

      const seenByB = await audit(B);
      const pageB = seenByB.json() as Page;
      expect(pageB.total).toBe(totalBeforeB + 1);
      expect(pageB.items.every((item) => item.centerId === B.id)).toBe(true);
      expect(pageB.items[0].detail.module).toBe('meetings');
      expect(findLeaks(seenByB.body, regionalActorsOut(A))).toEqual([]);
    });

    it.skipIf(!ownerUrl)(
      'si la bitácora no puede registrar el cambio, el cambio se revierte (500) y el estado no cambia',
      async () => {
        const owner = postgres(ownerUrl as string, { max: 1, onnotice: () => undefined });
        const name = `c1a_block_module_audit_${randomBytes(4).toString('hex')}`;
        const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
        try {
          // El disparador solo actúa sobre el registro de ESTE centro y esta acción: no afecta a otras suites.
          await owner.unsafe(`
            create function ${name}() returns trigger language plpgsql as $$
            begin
              if new.action = 'center_module.disabled' and new.center_id = '${A.id}'::uuid then
                raise exception 'bitácora bloqueada por la prueba';
              end if;
              return new;
            end $$`);
          await owner.unsafe(`create trigger ${name} before insert on audit_log for each row execute function ${name}()`);

          // Se calienta la caché: tras el fallo debe seguir mostrando el estado anterior.
          expect(await service.isEnabled(A.id, 'surveys')).toBe(true);

          const blocked = await put(ctx.regionalSuperadmin, A.id, 'surveys', false);
          expect(blocked.statusCode, blocked.body).toBe(500);
          expect(blocked.body).not.toContain('bitácora bloqueada');
          expect(await rowsOf(A)).toEqual([]);
          expect(await newTrail(A)).toEqual([]);
          expect(await stateOf(A.id, 'surveys')).toBe(true);
          expect(await service.isEnabled(A.id, 'surveys')).toBe(true);
        } finally {
          errorSpy.mockRestore();
          await owner.unsafe(`drop trigger if exists ${name} on audit_log`);
          await owner.unsafe(`drop function if exists ${name}()`);
          await owner.end();
        }

        // Sin el bloqueo, el mismo cambio funciona y deja su rastro.
        const recovered = await put(ctx.regionalSuperadmin, A.id, 'surveys', false);
        expect(recovered.statusCode, recovered.body).toBe(200);
        expect(recovered.json().changed).toBe(true);
        expect((await newTrail(A)).map((entry) => entry.action)).toEqual(['center_module.disabled']);
        expect(await stateOf(A.id, 'surveys')).toBe(false);
      },
    );
  });

  describe('caché de 30 s por proceso', () => {
    it('un cambio por la API se refleja de inmediato en el mismo proceso (invalidación)', async () => {
      expect(await service.isEnabled(A.id, 'meetings')).toBe(true); // calienta la caché
      expect(summary((await mine(A.users.coordinacion)).json().modules).meetings).toEqual([true, true]);

      expect((await put(ctx.regionalSuperadmin, A.id, 'meetings', false)).statusCode).toBe(200);
      // Sin esperar: ni el servicio ni la API sirven el valor viejo.
      expect(await service.isEnabled(A.id, 'meetings')).toBe(false);
      expect(summary((await mine(A.users.coordinacion)).json().modules).meetings).toEqual([false, true]);

      expect((await put(ctx.regionalSuperadmin, A.id, 'meetings', true)).statusCode).toBe(200);
      expect(await service.isEnabled(A.id, 'meetings')).toBe(true);
    });

    it('lee de la base una sola vez dentro del TTL y de nuevo al vencer, y un cambio externo se ve a más tardar a los 30 s', async () => {
      const withTenant = vi.spyOn(service['dbService'], 'withTenant');
      vi.useFakeTimers({ toFake: ['Date'] });
      const start = Date.now();

      expect(await service.isEnabled(A.id, 'surveys')).toBe(true);
      expect(withTenant).toHaveBeenCalledTimes(1);
      expect(await service.isEnabled(A.id, 'surveys')).toBe(true);
      expect((await service.getStates(A.id)).surveys.enabled).toBe(true);
      expect(withTenant).toHaveBeenCalledTimes(1); // caché

      // Cambio «externo» (otro proceso): se escribe sin pasar por el servicio, así que no invalida esta caché.
      await ctx.inTenant(A, (tx) =>
        tx.insert(centerModules).values({ centerId: A.id, moduleKey: 'surveys', enabled: false }),
      );
      vi.setSystemTime(start + 29_999);
      expect(await service.isEnabled(A.id, 'surveys')).toBe(true); // todavía vigente
      expect(withTenant).toHaveBeenCalledTimes(1);

      vi.setSystemTime(start + 30_000);
      expect(await service.isEnabled(A.id, 'surveys')).toBe(false); // venció: relee la base
      expect(withTenant).toHaveBeenCalledTimes(2);
      expect(await service.isEnabled(A.id, 'surveys')).toBe(false);
      expect(withTenant).toHaveBeenCalledTimes(2);
    });

    it('la consulta de administración (GET /centers/:id/modules) no usa la caché: el superadmin ve siempre lo guardado', async () => {
      expect(summary((await mine(A.users.coordinacion)).json().modules).surveys).toEqual([true, true]); // calienta
      await ctx.inTenant(A, (tx) =>
        tx.insert(centerModules).values({ centerId: A.id, moduleKey: 'surveys', enabled: false }),
      );
      expect(await stateOf(A.id, 'surveys')).toBe(false); // lo ve ya
      expect(summary((await mine(A.users.coordinacion)).json().modules).surveys).toEqual([true, true]); // la caché aún no
    });

    it('la caché es por centro: invalidar o vencer el de A no toca el de B', async () => {
      await service.getStates(A.id);
      await service.getStates(B.id);
      const withTenant = vi.spyOn(service['dbService'], 'withTenant');
      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', false)).statusCode).toBe(200);
      withTenant.mockClear();
      await service.getStates(B.id); // sigue en caché
      expect(withTenant).not.toHaveBeenCalled();
      await service.getStates(A.id); // invalidado: lee
      expect(withTenant).toHaveBeenCalledTimes(1);
    });

    it('una lectura que empezó antes del cambio no deja el valor viejo en la caché', async () => {
      const dbService = service['dbService'];
      const original = dbService.withTenant.bind(dbService);
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let photoTaken: () => void = () => undefined;
      const taken = new Promise<void>((resolve) => {
        photoTaken = resolve;
      });
      let first = true;
      // La primera lectura toma su foto de la base (estado viejo) y espera a que el cambio termine.
      vi.spyOn(dbService, 'withTenant').mockImplementation(async (centerId, fn) => {
        const result = await original(centerId, fn);
        if (first) {
          first = false;
          photoTaken();
          await gate;
        }
        return result;
      });

      const slowRead = service.getStates(A.id);
      await taken; // la foto vieja ya se tomó (sin depender de tiempos)
      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', false)).statusCode).toBe(200);
      release();
      const stale = await slowRead;
      expect(stale.surveys.enabled).toBe(true); // lo que vio esa lectura...
      // ...pero no quedó guardado: la lectura siguiente ve el estado nuevo.
      expect((await service.getStates(A.id)).surveys.enabled).toBe(false);
    });
  });

  describe('independencia entre centros', () => {
    it('apagar un módulo en A no afecta a B, y reactivarlo restaura A', async () => {
      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', false)).statusCode).toBe(200);
      expect((await put(ctx.regionalSuperadmin, A.id, 'meetings', false)).statusCode).toBe(200);
      expect((await put(ctx.regionalSuperadmin, A.id, 'snacks', true)).statusCode).toBe(200);

      const viewA = summary((await mine(A.users.aprendiz)).json().modules);
      const viewB = summary((await mine(B.users.aprendiz)).json().modules);
      expect(viewA).toEqual({ ...DEFAULTS, surveys: [false, true], meetings: [false, true], snacks: [true, true] });
      expect(viewB).toEqual(DEFAULTS);
      expect(summary(((await read(ctx.regionalSuperadmin, B.id)).json() as CenterModulesBody).modules)).toEqual(DEFAULTS);
      expect(await rowsOf(B)).toEqual([]);
      expect((await rowsOf(A)).map((row) => [row.moduleKey, row.enabled])).toEqual([
        ['meetings', false],
        ['snacks', true],
        ['surveys', false],
      ]);

      for (const [key, enabled] of [
        ['surveys', true],
        ['meetings', true],
        ['snacks', false],
      ] as const) {
        expect((await put(ctx.regionalSuperadmin, A.id, key, enabled)).statusCode).toBe(200);
      }
      expect(summary((await mine(A.users.aprendiz)).json().modules)).toEqual(DEFAULTS);
    });

    it('cada centro puede tener una configuración distinta a la vez, y las respuestas no se mezclan', async () => {
      expect((await put(ctx.regionalSuperadmin, A.id, 'publications', false)).statusCode).toBe(200);
      expect((await put(ctx.regionalSuperadmin, B.id, 'emergency_contacts', false)).statusCode).toBe(200);
      expect((await put(ctx.regionalSuperadmin, B.id, 'snacks', true)).statusCode).toBe(200);

      const a = summary((await mine(A.users.coordinacion)).json().modules);
      const b = summary((await mine(B.users.coordinacion)).json().modules);
      expect(a).toEqual({ ...DEFAULTS, publications: [false, true] });
      expect(b).toEqual({ ...DEFAULTS, emergency_contacts: [false, true], snacks: [true, true] });
      // Las filas de cada centro son solo las suyas.
      expect((await rowsOf(A)).every((row) => row.centerId === A.id)).toBe(true);
      expect((await rowsOf(B)).every((row) => row.centerId === B.id)).toBe(true);
      // La bitácora de cada uno, también.
      expect((await newTrail(A)).map((entry) => (entry.detail as { module: string }).module)).toEqual(['publications']);
      expect((await newTrail(B)).map((entry) => (entry.detail as { module: string }).module)).toEqual(['emergency_contacts', 'snacks']);
    });

    it('el servicio responde por centro aunque se consulten alternadamente', async () => {
      expect((await put(ctx.regionalSuperadmin, A.id, 'surveys', false)).statusCode).toBe(200);
      for (let round = 0; round < 3; round += 1) {
        expect(await service.isEnabled(A.id, 'surveys')).toBe(false);
        expect(await service.isEnabled(B.id, 'surveys')).toBe(true);
      }
    });
  });

  describe('concurrencia', () => {
    it('cuatro peticiones simultáneas que piden lo mismo cambian el estado una sola vez y auditan una sola vez', async () => {
      const results = await Promise.all(
        Array.from({ length: 4 }, () => put(ctx.regionalSuperadmin, A.id, 'surveys', false)),
      );
      expect(results.map((res) => res.statusCode)).toEqual([200, 200, 200, 200]);
      expect(results.filter((res) => res.json().changed === true)).toHaveLength(1);
      expect(await rowsOf(A)).toHaveLength(1);
      expect((await newTrail(A)).map((entry) => entry.action)).toEqual(['center_module.disabled']);
    });

    it('cambios simultáneos sobre módulos distintos del mismo centro se aplican todos', async () => {
      const results = await Promise.all([
        put(ctx.regionalSuperadmin, A.id, 'surveys', false),
        put(ctx.regionalSuperadmin, A.id, 'meetings', false),
        put(ctx.regionalSuperadmin, A.id, 'publications', false),
        put(ctx.regionalSuperadmin, A.id, 'snacks', true),
      ]);
      expect(results.map((res) => res.statusCode)).toEqual([200, 200, 200, 200]);
      expect(summary(((await read(ctx.regionalSuperadmin, A.id)).json() as CenterModulesBody).modules)).toEqual({
        ...DEFAULTS,
        surveys: [false, true],
        meetings: [false, true],
        publications: [false, true],
        snacks: [true, true],
      });
      expect(await newTrail(A)).toHaveLength(4);
    });
  });
});

describe('forma del catálogo respecto a la API (guardas de coherencia)', () => {
  it('DEFAULTS de esta prueba coincide con el catálogo real: si cambia el catálogo, esta tabla debe revisarse a conciencia', () => {
    const implemented = availableModuleKeys(MODULE_CATALOG);
    for (const definition of MODULE_CATALOG) {
      const available = implemented.has(definition.key);
      expect(DEFAULTS[definition.key], definition.key).toEqual([available && definition.defaultEnabled, available]);
    }
  });
});
