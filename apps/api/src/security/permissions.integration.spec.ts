import 'reflect-metadata';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { APP_ROLES, TOTP_REQUIRED_ROLES } from '../auth/roles.constants';
import type { AppRole } from '../auth/roles.constants';
import { MODULE_CATALOG } from '../center-modules/module-catalog';
import type { ModuleKey } from '../center-modules/module-catalog';
import { createTwoCenters, type HttpMethod, type TwoCenters } from '../test-utils/two-centers';
import { PERMISSIONS } from './permissions.matrix';
import type { PermissionEntry } from './permissions.matrix';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

/** UUID v4 válido: los parámetros de ruta pasan `ParseUUIDPipe` y la petición llega al servicio. */
const SAMPLE_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MATRIX_FILE = 'apps/api/src/security/permissions.matrix.ts';
const HOW_TO = `Agrega la ruta en ${MATRIX_FILE} (guía en la cabecera del archivo y en infra/README.md, «Añadir un endpoint»).`;

interface RegisteredRoute {
  method: HttpMethod;
  path: string;
}

function normalize(path: string): string {
  const collapsed = path.replace(/\/{2,}/g, '/');
  return collapsed.length > 1 ? collapsed.replace(/\/$/, '') : collapsed;
}

const keyOf = (method: string, path: string): string => `${method.toUpperCase()} ${normalize(path)}`;

/**
 * Recoge cada ruta que Fastify registra. El hook `onRoute` se agrega ANTES de `app.init()`
 * (Nest registra las rutas ahí), de modo que ve todo lo que existe, sea de un controlador, de un
 * plugin o de código que alguien agregue directo a la instancia. Se ignoran HEAD (Fastify lo
 * deriva de cada GET) y OPTIONS (CORS).
 */
function collectRoutes(app: NestFastifyApplication, into: Map<string, RegisteredRoute>): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRoute', (route) => {
      const methods = Array.isArray(route.method) ? route.method : [route.method];
      for (const method of methods) {
        if (method === 'HEAD' || method === 'OPTIONS') {
          continue;
        }
        into.set(keyOf(method, route.url), {
          method: method as HttpMethod,
          path: normalize(route.url),
        });
      }
    });
}

function concretePath(path: string): string {
  return path.replace(/:[A-Za-z0-9_]+/g, SAMPLE_UUID);
}

const hasBody = (method: HttpMethod): boolean =>
  method === 'POST' || method === 'PUT' || method === 'PATCH';

const rolesOf = (entry: PermissionEntry): readonly AppRole[] =>
  entry.roles === 'public' ? [] : entry.roles;

/**
 * Módulos opcionales que protegen alguna ruta de la matriz. Se activan en los dos centros: así el
 * comportamiento por rol se mide con el módulo encendido (M1 `snacks` nace inactivo y sus rutas
 * responderían 403 `MODULE_DISABLED` a todos). El estado apagado se prueba aparte, en el centro B.
 */
const MATRIX_MODULES: readonly ModuleKey[] = [
  ...new Set(PERMISSIONS.flatMap((entry) => (entry.module === undefined ? [] : [entry.module]))),
];

/** Cuerpo exacto del 403 de un módulo inactivo (ADR-0019, regla 3). */
function moduleDisabledBody(key: ModuleKey) {
  const name = MODULE_CATALOG.find((definition) => definition.key === key)?.name ?? key;
  return { statusCode: 403, code: 'MODULE_DISABLED', module: key, message: `El módulo «${name}» no está activo para tu centro.` };
}

describe('Matriz de permisos rol × ruta (SEG-15 / L12)', () => {
  let ctx: TwoCenters;
  const registered = new Map<string, RegisteredRoute>();

  beforeAll(async () => {
    ctx = await createTwoCenters({
      tag: 'perm',
      beforeInit: (app) => collectRoutes(app, registered),
      enableModules: MATRIX_MODULES,
    });
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  describe('cobertura: la matriz y el router dicen lo mismo', () => {
    it('captura las rutas que registra la aplicación (si no, el resto pasaría en vacío)', () => {
      expect(registered.size, 'el hook onRoute no vio ninguna ruta').toBeGreaterThan(0);
      expect(registered.has('GET /api/health')).toBe(true);
      expect(registered.has('POST /api/auth/login')).toBe(true);
    });

    it('toda ruta registrada está en la matriz', () => {
      const declared = new Set(PERMISSIONS.map((entry) => keyOf(entry.method, entry.path)));
      const missing = [...registered.keys()].filter((key) => !declared.has(key)).sort();
      expect(
        missing,
        [
          `Hay ${missing.length} ruta(s) registrada(s) que NO están en la matriz de permisos:`,
          ...missing.map((key) => `  - ${key}`),
          HOW_TO,
          'Cada entrada es allow(método, ruta, roles | ALL_ROLES | \'public\', nota).',
        ].join('\n'),
      ).toEqual([]);
    });

    it('toda entrada de la matriz corresponde a una ruta registrada', () => {
      const orphans = PERMISSIONS.map((entry) => keyOf(entry.method, entry.path))
        .filter((key) => !registered.has(key))
        .sort();
      expect(
        orphans,
        [
          `Hay ${orphans.length} entrada(s) en la matriz SIN ruta real (¿se renombró o eliminó el endpoint?):`,
          ...orphans.map((key) => `  - ${key}`),
          `Corrige o elimina la entrada en ${MATRIX_FILE}.`,
        ].join('\n'),
      ).toEqual([]);
    });

    it('la matriz está bien formada: sin duplicados, rutas normalizadas, roles válidos y nota', () => {
      const keys = PERMISSIONS.map((entry) => keyOf(entry.method, entry.path));
      expect(keys.filter((key, index) => keys.indexOf(key) !== index), 'entradas duplicadas').toEqual([]);
      for (const entry of PERMISSIONS) {
        const label = `${entry.method} ${entry.path}`;
        expect(entry.path.startsWith('/api/'), `${label}: la ruta debe empezar por /api/`).toBe(true);
        expect(normalize(entry.path), `${label}: ruta sin normalizar`).toBe(entry.path);
        expect(entry.note.trim().length, `${label}: falta la nota`).toBeGreaterThan(10);
        if (entry.roles !== 'public') {
          expect(entry.roles.length, `${label}: lista de roles vacía`).toBeGreaterThan(0);
          for (const role of entry.roles) {
            expect(APP_ROLES as readonly string[], `${label}: rol desconocido «${role}»`).toContain(role);
          }
        }
      }
    });

    it('cada rol del sistema puede usar al menos una ruta y, salvo el superadmin, ninguno puede usar toda la API', () => {
      const protectedRoutes = PERMISSIONS.filter((entry) => entry.roles !== 'public');
      for (const role of APP_ROLES) {
        const allowed = protectedRoutes.filter((entry) => rolesOf(entry).includes(role));
        expect(allowed.length, `el rol ${role} no tiene ninguna ruta`).toBeGreaterThan(0);
        if (role !== 'superadmin') {
          expect(allowed.length, `el rol ${role} puede usar toda la API`).toBeLessThan(
            protectedRoutes.length,
          );
        }
      }
    });
  });

  describe('comportamiento: 401 sin sesión, 403 para roles no permitidos, paso para los permitidos', () => {
    it.each(PERMISSIONS.map((entry) => ({ ...entry, label: `${entry.method} ${entry.path}` })))(
      '$label',
      async (entry) => {
        const url = concretePath(entry.path);
        const payload = hasBody(entry.method) ? {} : undefined;
        const problems: string[] = [];

        if (entry.roles === 'public') {
          const res = await ctx.call(null, entry.method, url, payload);
          // Las rutas de cookie de sesión son públicas para la matriz porque no usan el token de
          // acceso: sin cookie responden 401 (renovar) o 204 (cerrar) por diseño (ADR-0021).
          if (entry.credential === 'refresh-cookie') {
            if (res.statusCode !== 401 && res.statusCode !== 204) {
              problems.push(
                `ruta de cookie sin cookie respondió ${res.statusCode} ${res.body.slice(0, 120)}`,
              );
            }
            expect(problems, problems.join('\n')).toEqual([]);
            return;
          }
          if (res.statusCode === 401 || res.statusCode === 403 || res.statusCode >= 500) {
            problems.push(`ruta pública sin token respondió ${res.statusCode} ${res.body.slice(0, 120)}`);
          }
          expect(problems, problems.join('\n')).toEqual([]);
          return;
        }

        const anonymous = await ctx.call(null, entry.method, url, payload);
        if (anonymous.statusCode !== 401) {
          problems.push(`sin token debía responder 401 y respondió ${anonymous.statusCode}`);
        }
        const forged = await ctx.call('esto.no.es.un.token', entry.method, url, payload);
        if (forged.statusCode !== 401) {
          problems.push(`con un token inválido debía responder 401 y respondió ${forged.statusCode}`);
        }

        for (const role of APP_ROLES) {
          const res = await ctx.call(ctx.A.users[role], entry.method, url, payload);
          if (entry.roles.includes(role)) {
            if (res.statusCode === 401 || res.statusCode === 403) {
              problems.push(`${role} está permitido y recibió ${res.statusCode} ${res.body.slice(0, 120)}`);
            } else if (res.statusCode >= 500) {
              problems.push(`${role} está permitido y la petición vacía provocó ${res.statusCode} ${res.body.slice(0, 120)}`);
            }
          } else if (res.statusCode !== 403) {
            problems.push(`${role} NO está permitido y recibió ${res.statusCode} en lugar de 403`);
          }
        }
        expect(problems, problems.join('\n')).toEqual([]);
      },
    );

    it('los roles con TOTP obligatorio sin segundo factor verificado reciben 403 en toda ruta protegida (RF-05)', async () => {
      // Se exceptúan las rutas de /api/auth/*: sirven justamente para llegar a verificar el TOTP.
      const problems: string[] = [];
      for (const entry of PERMISSIONS) {
        if (entry.roles === 'public' || entry.path.startsWith('/api/auth/')) {
          continue;
        }
        const role = TOTP_REQUIRED_ROLES.find((candidate) => entry.roles.includes(candidate));
        if (role === undefined) {
          continue;
        }
        const withoutTotp = await ctx.signToken(ctx.A.users[role], { totp: false });
        const res = await ctx.call(
          withoutTotp,
          entry.method,
          concretePath(entry.path),
          hasBody(entry.method) ? {} : undefined,
        );
        if (res.statusCode !== 403 || !res.body.includes('segundo factor')) {
          problems.push(
            `${entry.method} ${entry.path} con ${role} sin TOTP respondió ${res.statusCode} ${res.body.slice(0, 100)}`,
          );
        }
      }
      expect(
        problems,
        `Falta RequireTotpGuard en estas rutas (usa @UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard)):\n${problems.join('\n')}`,
      ).toEqual([]);
    });
  });

  describe('compuertas de módulo: con el módulo inactivo, solo quien tiene permiso se entera (403 MODULE_DISABLED)', () => {
    const gated = PERMISSIONS.filter((entry) => entry.module !== undefined);

    beforeAll(async () => {
      // Centro B con todos los módulos de la matriz apagados; el A sigue como lo dejaron las pruebas anteriores.
      for (const key of MATRIX_MODULES) {
        const res = await ctx.call(ctx.regionalSuperadmin, 'PUT', `/api/centers/${ctx.B.id}/modules/${key}`, { enabled: false });
        expect(res.statusCode, `${key}: ${res.body}`).toBe(200);
      }
    });

    it('la matriz declara compuerta en las rutas de los ocho módulos opcionales con código HTTP', () => {
      expect([...MATRIX_MODULES].sort()).toEqual(['emergency_contacts', 'equipment', 'local_ai', 'meetings', 'publications', 'reports', 'snacks', 'surveys']);
      expect(gated.length).toBeGreaterThanOrEqual(41);
    });

    it.each(gated.map((entry) => ({ ...entry, label: `${entry.method} ${entry.path} (${entry.module})` })))(
      '$label',
      async (entry) => {
        const url = concretePath(entry.path);
        const payload = hasBody(entry.method) ? {} : undefined;
        const key = entry.module as ModuleKey;
        const problems: string[] = [];

        const anonymous = await ctx.call(null, entry.method, url, payload);
        if (anonymous.statusCode !== 401 || anonymous.body.includes('MODULE_DISABLED')) {
          problems.push(`sin token debía responder 401 sin MODULE_DISABLED y respondió ${anonymous.statusCode} ${anonymous.body.slice(0, 100)}`);
        }

        for (const role of APP_ROLES) {
          const res = await ctx.call(ctx.B.users[role], entry.method, url, payload);
          const allowed = rolesOf(entry).includes(role);
          if (res.statusCode !== 403) {
            problems.push(`${role} (${allowed ? 'permitido' : 'no permitido'}) debía recibir 403 y recibió ${res.statusCode} ${res.body.slice(0, 100)}`);
          } else if (allowed && JSON.stringify(res.json()) !== JSON.stringify(moduleDisabledBody(key))) {
            problems.push(`${role} está permitido y su 403 no es el MODULE_DISABLED exacto de «${key}»: ${res.body.slice(0, 160)}`);
          } else if (!allowed && /MODULE_DISABLED|no está activo/.test(res.body)) {
            problems.push(`${role} NO está permitido y su 403 revela el estado del módulo: ${res.body.slice(0, 160)}`);
          }
        }
        expect(problems, problems.join('\n')).toEqual([]);
      },
    );

    it('el estado es por centro: mientras B los tiene apagados, A sigue sirviendo los mismos módulos', async () => {
      for (const url of ['/api/publications', '/api/surveys', '/api/meetings', '/api/events']) {
        const res = await ctx.call(ctx.A.users.coordinacion, 'GET', url);
        expect(res.statusCode, `${url}: ${res.body.slice(0, 120)}`).toBe(200);
      }
    });
  });
});
