/**
 * PRUEBA DE ARQUITECTURA de las compuertas de módulo (ADR-0019, regla de oro 6 de AGENTS.md).
 *
 * Recorre los metadatos de Nest de TODOS los controladores alcanzables desde `AppModule` (sin
 * arrancar la aplicación ni tocar la base de datos) y falla si un endpoint de un módulo opcional
 * puede quedar sin compuerta. Es la barrera contra el riesgo que nombra el ADR: olvidar
 * `@ModuleGate` deja accesible un módulo inactivo y nada más lo detecta.
 *
 * MAPA MÓDULO → CONTROLADORES (la fuente es `OWNERSHIP`, más abajo)
 *   Núcleo (sin compuerta; no se pueden desactivar):
 *     administration (M4)  AuthController, UsersController, CentersController, AuditController,
 *                          CenterModulesController, HealthController
 *     directory (M9)       DirectoryController (todo salvo los cuatro métodos de contactos)
 *     notifications (M2)   NotificationsController (todo salvo `GET /events/:id/notifications`)
 *   Opcionales (con @ModuleGate y ModuleEnabledGuard):
 *     emergency_contacts (M10)  DirectoryController.{createEmergencyContact, listEmergencyContacts,
 *                               updateEmergencyContact, removeEmergencyContact}  (compuerta por MÉTODO)
 *     publications (M6)         PublicationsController
 *     surveys (M7)              SurveysController
 *     meetings (M8)             MeetingsController
 *     snacks (M1)               EventsController, LearnerDeliveriesController,
 *                               NotificationsController.listEventNotifications (por MÉTODO) y,
 *                               sin sesión, PublicController (`POST /public/confirmations`)
 *     reports (M5)             ReportsController
 *     local_ai (M11)           LocalAiController
 *     equipment (M3)           EquipmentController
 *     equipment (M3): aún sin controlador. Cuando exista, se registra aquí o esta prueba falla.
 *
 * QUÉ GARANTIZA
 *   1. Todo controlador registrado está clasificado en `OWNERSHIP`, y nada en `OWNERSHIP` sobra.
 *   2. (a) Cada ruta de un módulo OPCIONAL lleva `@ModuleGate` con la clave de su módulo (en la
 *      clase o en el método; manda el del método, como `@Roles`).
 *   3. (b) Ninguna ruta de un módulo NÚCLEO lleva `@ModuleGate`.
 *   4. (c) `ModuleEnabledGuard` es el ÚLTIMO guard (tras JwtAuthGuard, RolesGuard y
 *      RequireTotpGuard) en toda ruta donde aparece, y toda ruta con `@ModuleGate` lo tiene (sin el
 *      guard, el decorador no protege nada).
 *   5. (d) El módulo de Nest que declara un controlador con el guard importa `CenterModulesModule`.
 *   6. Los endpoints públicos de un módulo opcional (sin sesión) no pueden usar `@ModuleGate`:
 *      resuelven el centro desde el recurso y comprueban el módulo en el servicio (404).
 *   7. Todo módulo opcional con código tiene al menos una ruta con compuerta.
 *   8. Todo trabajo periódico (`setInterval`, colas, `@Cron`) está inventariado y explicado: el guard
 *      HTTP no lo cubre y debe comprobar el módulo por su cuenta o justificar por qué no.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import 'reflect-metadata';
import { GUARDS_METADATA, METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireTotpGuard } from '../auth/require-totp.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PERMISSIONS } from '../security/permissions.matrix';
import { CenterModulesModule } from './center-modules.module';
import { ModuleEnabledGuard } from './module-enabled.guard';
import { MODULE_GATE_KEY } from './module-gate.decorator';
import { MODULE_CATALOG, MODULE_KEYS, findModule, isModuleKey } from './module-catalog';
import type { ModuleKey } from './module-catalog';

// Solo se leen metadatos: nada se instancia. `JwtConfigModule` pide JWT_SECRET al cargarse; si el
// entorno no la trae (esta prueba no necesita base de datos), se pone un valor que nunca firma nada.
vi.hoisted(() => {
  process.env.JWT_SECRET ??= 'prueba-de-arquitectura-sin-secreto-real-0123456789abcdef';
});

type Constructor = abstract new (...args: never[]) => unknown;
type Handler = (...args: never[]) => unknown;

interface ControllerOwnership {
  /** Módulo dueño de las rutas del controlador, salvo las de `methods`. */
  readonly module: ModuleKey;
  /** Métodos (por nombre en la clase) que pertenecen a OTRO módulo: compuerta por método. */
  readonly methods?: Readonly<Record<string, ModuleKey>>;
  /** Sin sesión: no puede llevar compuerta HTTP; el servicio comprueba el módulo y responde 404. */
  readonly public?: true;
}

/**
 * Clasificación de cada controlador. Un controlador nuevo SIN entrada aquí hace fallar la prueba:
 * es el momento de decidir a qué módulo pertenece.
 */
const OWNERSHIP: Readonly<Record<string, ControllerOwnership>> = {
  // ---- Núcleo ----
  AuthController: { module: 'administration' },
  UsersController: { module: 'administration' },
  CentersController: { module: 'administration' },
  AuditController: { module: 'administration' },
  CenterModulesController: { module: 'administration' },
  HealthController: { module: 'administration' },
  DirectoryController: {
    module: 'directory',
    methods: {
      createEmergencyContact: 'emergency_contacts',
      listEmergencyContacts: 'emergency_contacts',
      updateEmergencyContact: 'emergency_contacts',
      removeEmergencyContact: 'emergency_contacts',
    },
  },
  NotificationsController: { module: 'notifications', methods: { listEventNotifications: 'snacks' } },
  PushSubscriptionsController: { module: 'notifications', methods: {} },
  // ---- Opcionales ----
  PublicationsController: { module: 'publications' },
  SurveysController: { module: 'surveys' },
  MeetingsController: { module: 'meetings' },
  EventsController: { module: 'snacks' },
  LearnerDeliveriesController: { module: 'snacks' },
  PublicController: { module: 'snacks', public: true },
  LocalAiController: { module: 'local_ai' },
  EquipmentController: { module: 'equipment' },
  ReportsController: { module: 'reports', methods: { exportEventPlanilla: 'snacks' } },
};

/** Módulos opcionales con código que, por excepción, NO exponen ninguna ruta HTTP. Hoy ninguno. */
const OPTIONAL_MODULES_WITHOUT_HTTP: readonly ModuleKey[] = [];

/**
 * Trabajos periódicos de la API (el guard HTTP no los cubre). Cada uno dice qué módulo lo gobierna
 * y dónde está la prueba. Un archivo nuevo con `setInterval`, una cola o `@Cron` debe entrar aquí.
 */
const PERIODIC_JOBS: Readonly<Record<string, string>> = {
  'equipment/equipment-retention.scheduler.ts':
    'equipment: purga diaria de visitantes solo en centros con el módulo activo (equipment.integration.spec.ts).',
  'events/events-reminder.scheduler.ts':
    'snacks: recordatorios de eventos solo en centros con M1 activo (events.integration.spec.ts).',
  'publications/publications.scheduler.ts':
    'publications: campañas programadas solo en centros con M6 activo (publications.integration.spec.ts).',
  'reports/reports.scheduler.ts':
    'reports: ReportsScheduler.runScheduled genera el consolidado y lo encola por el hub solo para centros con el módulo activo (reports.integration.spec.ts).',
  'meetings/meetings.scheduler.ts':
    'meetings: MeetingsService.runReminders omite los centros con el módulo apagado (meetings.modules.integration.spec.ts, meetings.service.spec.ts).',
  'notifications/notifications.relay.ts':
    'notifications (núcleo): entrega lo YA encolado aunque el módulo origen se apague, por diseño (notifications.modules.integration.spec.ts).',
};
const PERIODIC_PATTERN = /\bsetInterval\s*\(|@Cron\s*\(|@Interval\s*\(|new\s+Worker\s*[<(]|\brepeat\s*:/;

const HOW_TO_FIX = [
  '',
  'Cómo corregirlo (ADR-0019, regla de oro 6 de AGENTS.md):',
  '  1. Pon @ModuleGate(\'<clave>\') en la clase del controlador (o en el método si solo ese endpoint es del módulo).',
  '  2. Agrega ModuleEnabledGuard AL FINAL: @UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard).',
  '  3. Importa CenterModulesModule en el módulo de Nest que declara el controlador.',
  '  4. Registra el controlador en OWNERSHIP (este archivo) y la ruta en permissions.matrix.ts con su módulo.',
  '  5. Escribe <módulo>.modules.integration.spec.ts (MODULE_DISABLED con dos centros). Ver test-utils/module-gate.ts.',
  '  Si la ruta es del NÚCLEO, quita @ModuleGate y corrige OWNERSHIP: el núcleo no se puede desactivar.',
].join('\n');

const explain = (title: string, problems: readonly string[], howTo = HOW_TO_FIX): string =>
  [title, ...problems.map((problem) => `  - ${problem}`), howTo].join('\n');

// ---------- recorrido de los metadatos de Nest ----------

interface NestModule {
  readonly name: string;
  readonly controllers: readonly Constructor[];
  readonly imports: readonly unknown[];
}

function resolveModuleClass(entry: unknown): { moduleClass: Constructor; dynamic?: Record<string, unknown> } | undefined {
  if (typeof entry === 'function') {
    return { moduleClass: entry as Constructor };
  }
  if (typeof entry === 'object' && entry !== null) {
    const record = entry as Record<string, unknown>;
    if (typeof record.forwardRef === 'function') {
      return resolveModuleClass((record.forwardRef as () => unknown)());
    }
    if (typeof record.module === 'function') {
      return { moduleClass: record.module as Constructor, dynamic: record };
    }
  }
  return undefined;
}

/** Módulos de Nest alcanzables desde la raíz, con sus controladores e imports (estáticos y dinámicos). */
function walkModules(root: Constructor): Map<Constructor, NestModule> {
  const found = new Map<Constructor, NestModule>();
  const visit = (entry: unknown): void => {
    const resolved = resolveModuleClass(entry);
    if (resolved === undefined) {
      throw new Error(
        `Import de módulo no reconocido (¿una promesa o un valor raro?): ${String(entry)}. Esta prueba solo entiende clases, módulos dinámicos y forwardRef.`,
      );
    }
    const { moduleClass, dynamic } = resolved;
    const own = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, moduleClass) as Constructor[] | undefined;
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, moduleClass) as unknown[] | undefined;
    const controllers = [...(own ?? []), ...((dynamic?.controllers as Constructor[] | undefined) ?? [])];
    const allImports = [...(imports ?? []), ...((dynamic?.imports as unknown[] | undefined) ?? [])];
    const known = found.get(moduleClass);
    if (known !== undefined) {
      // Un módulo dinámico puede aportar más controladores o imports que la versión estática.
      found.set(moduleClass, {
        name: known.name,
        controllers: [...new Set([...known.controllers, ...controllers])],
        imports: [...known.imports, ...allImports],
      });
      return;
    }
    found.set(moduleClass, { name: moduleClass.name, controllers, imports: allImports });
    for (const next of allImports) {
      visit(next);
    }
  };
  visit(root);
  return found;
}

interface Route {
  readonly controller: Constructor;
  readonly controllerName: string;
  readonly handlerName: string;
  /** `GET /api/meetings/:id`: la misma forma que usa la matriz de permisos. */
  readonly key: string;
  /** `GET /meetings/:id (MeetingsController.get)`, para los mensajes. */
  readonly label: string;
  /** Clave de `@ModuleGate` efectiva (método sobre clase), si hay. */
  readonly gate: unknown;
  /** Nombres de los guards efectivos, en el orden en que Nest los ejecuta (clase y luego método). */
  readonly guards: readonly string[];
}

const guardName = (guard: unknown): string =>
  typeof guard === 'function' ? guard.name : ((guard as { constructor?: { name?: string } })?.constructor?.name ?? String(guard));

const joinPath = (...parts: unknown[]): string =>
  `/${parts
    .map((part) => (Array.isArray(part) ? String(part[0] ?? '') : String(part ?? '')))
    .map((part) => part.replace(/^\/+|\/+$/g, ''))
    .filter((part) => part !== '')
    .join('/')}`;

function routesOf(controller: Constructor): Route[] {
  const prototype = controller.prototype as Record<string, unknown>;
  const classPath = Reflect.getMetadata(PATH_METADATA, controller) as unknown;
  const classGuards = (Reflect.getMetadata(GUARDS_METADATA, controller) as unknown[] | undefined) ?? [];
  const classGate = Reflect.getMetadata(MODULE_GATE_KEY, controller) as unknown;
  return Object.getOwnPropertyNames(prototype)
    .filter((name) => name !== 'constructor' && typeof prototype[name] === 'function')
    .map((name) => ({ name, handler: prototype[name] as Handler }))
    .filter(
      ({ handler }) => Reflect.hasMetadata(PATH_METADATA, handler) && Reflect.hasMetadata(METHOD_METADATA, handler),
    )
    .map(({ name, handler }) => {
      const methodGuards = (Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined) ?? [];
      const methodGate = Reflect.getMetadata(MODULE_GATE_KEY, handler) as unknown;
      const verb = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number] ?? '?';
      const path = joinPath(classPath, Reflect.getMetadata(PATH_METADATA, handler));
      return {
        controller,
        controllerName: controller.name,
        handlerName: name,
        key: `${verb} ${joinPath('api', path)}`,
        label: `${verb} ${path} (${controller.name}.${name})`,
        gate: methodGate ?? classGate,
        guards: [...classGuards, ...methodGuards].map(guardName),
      };
    });
}

const modules = walkModules(AppModule);
const controllers = [...new Set([...modules.values()].flatMap((entry) => entry.controllers))];
const routes = controllers.flatMap(routesOf);
const optionalKeys = new Set(MODULE_CATALOG.filter((definition) => !definition.core).map((definition) => definition.key));
const ownerOf = (route: Route): ModuleKey | undefined => {
  const entry = OWNERSHIP[route.controllerName];
  return entry === undefined ? undefined : (entry.methods?.[route.handlerName] ?? entry.module);
};

describe('compuertas de módulo: prueba de arquitectura (ADR-0019)', () => {
  it('encuentra los controladores y las rutas (si no, el resto pasaría en vacío)', () => {
    expect(controllers.length, 'ningún controlador alcanzable desde AppModule').toBeGreaterThanOrEqual(14);
    expect(routes.length).toBeGreaterThanOrEqual(70);
    const names = controllers.map((controller) => controller.name);
    for (const expected of ['UsersController', 'DirectoryController', 'SurveysController', 'EventsController', 'PublicController']) {
      expect(names, expected).toContain(expected);
    }
    // Una ruta con compuerta de clase y otra con compuerta de método: los dos caminos se recorren.
    expect(routes.some((route) => route.controllerName === 'SurveysController' && route.gate === 'surveys')).toBe(true);
    expect(routes.some((route) => route.handlerName === 'listEventNotifications' && route.gate === 'snacks')).toBe(true);
  });

  it('control de la propia prueba: las rutas descubiertas son exactamente las de la matriz de permisos', () => {
    // La matriz se escribe a mano y su prueba la contrasta con el router real: si este recorrido se
    // dejara una ruta (un decorador que no entiende), las verificaciones de abajo la saltarían en silencio.
    const discovered = new Set(routes.map((route) => route.key));
    const declared = new Set(PERMISSIONS.map((entry) => `${entry.method} ${entry.path}`));
    const missingHere = [...declared].filter((key) => !discovered.has(key)).sort();
    const missingInMatrix = [...discovered].filter((key) => !declared.has(key)).sort();
    expect(missingHere, `Rutas de la matriz que esta prueba no encontró en los controladores:\n${missingHere.join('\n')}`).toEqual([]);
    expect(missingInMatrix, `Rutas de los controladores que no están en permissions.matrix.ts:\n${missingInMatrix.join('\n')}`).toEqual([]);
  });

  it('la matriz de permisos declara el mismo módulo que la compuerta de cada ruta (y ninguno donde no hay compuerta)', () => {
    const problems = routes.flatMap((route) => {
      const entry = PERMISSIONS.find((candidate) => `${candidate.method} ${candidate.path}` === route.key);
      if (entry === undefined) {
        return []; // lo señala la prueba anterior
      }
      const actual = isModuleKey(route.gate) ? route.gate : undefined;
      return entry.module === actual
        ? []
        : [`${route.label}: la matriz dice «${entry.module ?? 'sin módulo'}» y el código lleva @ModuleGate(${actual === undefined ? 'ninguno' : `'${actual}'`})`];
    });
    expect(
      problems,
      explain('La matriz (permissions.matrix.ts) y los controladores no coinciden en el módulo de estas rutas:', problems, [
        '',
        'Cómo corregirlo: el quinto argumento de allow(...) en permissions.matrix.ts es la clave de @ModuleGate de la ruta; ponlo o quítalo en uno de los dos lados.',
      ].join('\n')),
    ).toEqual([]);
  });

  describe('clasificación de los controladores', () => {
    it('todo controlador registrado está clasificado en OWNERSHIP', () => {
      const unclassified = controllers.map((controller) => controller.name).filter((name) => OWNERSHIP[name] === undefined);
      expect(
        unclassified,
        explain(
          'Hay controladores registrados que esta prueba no conoce (¿módulo nuevo? ¿controlador nuevo?):',
          unclassified,
          [
            '',
            'Cómo corregirlo: agrega cada uno a OWNERSHIP en module-gate.architecture.spec.ts con la clave del módulo al que pertenece',
            '(si es opcional, además aplica la compuerta: ver los pasos siguientes).',
            HOW_TO_FIX,
          ].join('\n'),
        ),
      ).toEqual([]);
    });

    it('OWNERSHIP no tiene entradas de controladores que ya no existen ni métodos inexistentes', () => {
      const registered = new Set(controllers.map((controller) => controller.name));
      const stale = Object.keys(OWNERSHIP).filter((name) => !registered.has(name));
      expect(stale, `Entradas de OWNERSHIP sin controlador registrado: quítalas (${stale.join(', ')}).`).toEqual([]);

      const handlersByController = new Map<string, Set<string>>();
      for (const route of routes) {
        handlersByController.set(route.controllerName, (handlersByController.get(route.controllerName) ?? new Set()).add(route.handlerName));
      }
      const missing = Object.entries(OWNERSHIP).flatMap(([name, entry]) =>
        Object.keys(entry.methods ?? {})
          .filter((method) => !handlersByController.get(name)?.has(method))
          .map((method) => `${name}.${method}`),
      );
      expect(missing, `Métodos de OWNERSHIP que no son rutas del controlador (¿se renombraron?): ${missing.join(', ')}`).toEqual([]);
    });

    it('las claves de OWNERSHIP son módulos del catálogo', () => {
      const invalid = Object.entries(OWNERSHIP).flatMap(([name, entry]) =>
        [entry.module, ...Object.values(entry.methods ?? {})]
          .filter((key) => !isModuleKey(key))
          .map((key) => `${name}: «${String(key)}»`),
      );
      expect(invalid, `Claves que no existen en el catálogo (${MODULE_KEYS.join(', ')}):`).toEqual([]);
    });
  });

  describe('(a) las rutas de un módulo opcional llevan @ModuleGate con la clave de su módulo', () => {
    it('ninguna ruta de un módulo opcional queda sin compuerta ni con la clave equivocada', () => {
      const problems = routes
        .filter((route) => {
          const owner = ownerOf(route);
          return owner !== undefined && optionalKeys.has(owner) && OWNERSHIP[route.controllerName]?.public !== true;
        })
        .flatMap((route) => {
          const owner = ownerOf(route) as ModuleKey;
          if (route.gate === undefined) {
            return [`${route.label} pertenece al módulo opcional «${owner}» y NO lleva @ModuleGate('${owner}').`];
          }
          if (!isModuleKey(route.gate)) {
            return [`${route.label} lleva @ModuleGate con una clave inválida: «${String(route.gate)}».`];
          }
          return route.gate === owner
            ? []
            : [`${route.label} pertenece a «${owner}» pero lleva @ModuleGate('${route.gate}').`];
        });
      expect(problems, explain('Rutas de módulos opcionales sin la compuerta correcta:', problems)).toEqual([]);
    });
  });

  describe('(b) los módulos núcleo no se pueden desactivar: sus rutas no llevan @ModuleGate', () => {
    it('ninguna ruta de un módulo núcleo lleva compuerta', () => {
      const problems = routes
        .filter((route) => {
          const owner = ownerOf(route);
          return owner !== undefined && !optionalKeys.has(owner);
        })
        .filter((route) => route.gate !== undefined)
        .map((route) => {
          const owner = ownerOf(route) as ModuleKey;
          return `${route.label} es del módulo núcleo «${owner}» (${findModule(MODULE_CATALOG, owner)?.name}) y lleva @ModuleGate('${String(route.gate)}').`;
        });
      expect(
        problems,
        explain('Rutas del núcleo con compuerta:', problems, [
          '',
          'Cómo corregirlo: si la ruta es de verdad de un módulo opcional (p. ej. acuses de un evento en el controlador de notificaciones),',
          'regístrala por método en OWNERSHIP (campo `methods`) con la clave del módulo opcional. Si es del núcleo, quita @ModuleGate:',
          'administration, directory y notifications no se pueden desactivar (ADR-0019, regla 1).',
        ].join('\n')),
      ).toEqual([]);
    });
  });

  describe('(c) ModuleEnabledGuard va ÚLTIMO y toda ruta con @ModuleGate lo tiene', () => {
    const CANONICAL = ['JwtAuthGuard', 'RolesGuard', 'RequireTotpGuard', 'ModuleEnabledGuard'];

    it('en toda ruta donde aparece, ModuleEnabledGuard es el último guard y sigue a los tres guards de seguridad', () => {
      const problems = routes
        .filter((route) => route.guards.includes(ModuleEnabledGuard.name))
        .filter((route) => route.guards.at(-1) !== ModuleEnabledGuard.name || route.guards.join(',') !== CANONICAL.join(','))
        .map((route) => `${route.label}: guards [${route.guards.join(', ')}]`);
      expect(
        problems,
        explain(
          `ModuleEnabledGuard debe ir ÚLTIMO, tras ${CANONICAL.slice(0, 3).join(', ')}, para que quien no tiene permiso nunca averigüe si el módulo está activo:`,
          problems,
          ['', `Cómo corregirlo: @UseGuards(${CANONICAL.join(', ')})`].join('\n'),
        ),
      ).toEqual([]);
    });

    it('toda ruta con @ModuleGate declara ModuleEnabledGuard (sin el guard, el decorador no protege nada)', () => {
      const problems = routes
        .filter((route) => route.gate !== undefined && !route.guards.includes(ModuleEnabledGuard.name))
        .map((route) => `${route.label}: @ModuleGate('${String(route.gate)}') sin ModuleEnabledGuard`);
      expect(
        problems,
        explain('Compuertas inertes (el decorador solo marca la ruta; quien decide es el guard):', problems, [
          '',
          `Cómo corregirlo: @UseGuards(${CANONICAL.join(', ')}) en el controlador.`,
        ].join('\n')),
      ).toEqual([]);
    });

    it('las clases de los guards son las reales (un renombrado no deja la prueba comparando textos muertos)', () => {
      expect([JwtAuthGuard.name, RolesGuard.name, RequireTotpGuard.name, ModuleEnabledGuard.name]).toEqual(CANONICAL);
    });
  });

  describe('(d) el módulo de Nest que declara el controlador importa CenterModulesModule', () => {
    it('todo módulo con un controlador protegido por ModuleEnabledGuard importa CenterModulesModule', () => {
      const problems = [...modules.values()]
        .filter((entry) => entry.controllers.some((controller) => routesOf(controller).some((route) => route.guards.includes(ModuleEnabledGuard.name))))
        .filter((entry) => entry.name !== CenterModulesModule.name)
        .filter((entry) => !entry.imports.some((imported) => resolveModuleClass(imported)?.moduleClass === CenterModulesModule))
        .map((entry) => `${entry.name} declara controladores con ModuleEnabledGuard pero no importa CenterModulesModule`);
      expect(
        problems,
        explain('Sin CenterModulesModule el guard no puede resolver CenterModulesService y la aplicación no arranca:', problems, [
          '',
          'Cómo corregirlo: agrega CenterModulesModule a `imports` del módulo de Nest (center-modules/center-modules.module.ts).',
        ].join('\n')),
      ).toEqual([]);
    });
  });

  describe('endpoints públicos de módulos opcionales', () => {
    const publicEntries = Object.entries(OWNERSHIP).filter(([, entry]) => entry.public === true);

    it('los controladores marcados como públicos no tienen sesión ni compuerta HTTP y son de un módulo opcional', () => {
      expect(publicEntries.length).toBeGreaterThan(0);
      const problems = publicEntries.flatMap(([name, entry]) => {
        const own = routes.filter((route) => route.controllerName === name);
        const found: string[] = [];
        if (!optionalKeys.has(entry.module)) {
          found.push(`${name}: marcado como público pero su módulo «${entry.module}» es núcleo; quita la marca.`);
        }
        for (const route of own) {
          if (route.guards.includes(JwtAuthGuard.name)) {
            found.push(`${route.label}: marcado como público pero exige sesión (JwtAuthGuard); quita la marca public.`);
          }
          if (route.gate !== undefined || route.guards.includes(ModuleEnabledGuard.name)) {
            found.push(
              `${route.label}: un endpoint SIN sesión no puede usar @ModuleGate/ModuleEnabledGuard (no hay usuario ni centro: el guard respondería 500). ` +
                `Resuelve el centro desde el recurso y consulta CenterModulesService.isEnabled en el servicio; con el módulo inactivo responde 404.`,
            );
          }
        }
        return found;
      });
      expect(problems).toEqual([]);
    });
  });

  describe('cobertura del catálogo', () => {
    it('todo módulo opcional con código y HTTP tiene al menos una ruta con compuerta', () => {
      const gatedKeys = new Set(routes.map((route) => route.gate).filter(isModuleKey));
      const missing = MODULE_CATALOG.filter(
        (definition) =>
          !definition.core &&
          definition.implemented &&
          !OPTIONAL_MODULES_WITHOUT_HTTP.includes(definition.key) &&
          !gatedKeys.has(definition.key),
      ).map((definition) => definition.key);
      expect(
        missing,
        explain('Módulos opcionales marcados como implementados que no tienen ninguna ruta con compuerta:', missing, [
          '',
          'Cómo corregirlo: aplica @ModuleGate al controlador del módulo (ver los pasos de arriba). Si el módulo no expone HTTP,',
          'agrégalo a OPTIONAL_MODULES_WITHOUT_HTTP en este archivo y explica por qué en el commit.',
        ].join('\n')),
      ).toEqual([]);
    });

    it('todo módulo opcional implementado tiene controlador registrado', () => {
      const unimplemented = MODULE_CATALOG.filter((definition) => !definition.core && !definition.implemented);
      expect(unimplemented).toEqual([]);
    });
  });

  describe('trabajos periódicos (el guard HTTP no los cubre)', () => {
    const SRC_DIR = join(__dirname, '..');
    const sourceFiles = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
          return entry.name === 'test-utils' ? [] : sourceFiles(path);
        }
        return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') ? [path] : [];
      });
    const found = sourceFiles(SRC_DIR)
      .filter((path) => PERIODIC_PATTERN.test(readFileSync(path, 'utf8')))
      .map((path) => relative(SRC_DIR, path).split(sep).join('/'))
      .sort();

    it('todo archivo con un temporizador, una cola o un @Cron está inventariado en PERIODIC_JOBS', () => {
      const unknown = found.filter((file) => PERIODIC_JOBS[file] === undefined);
      expect(
        unknown,
        explain('Trabajos periódicos sin clasificar (un planificador puede actuar sobre un módulo apagado):', unknown, [
          '',
          'Cómo corregirlo (ADR-0019, regla 3): decide una de dos cosas y agrégalo a PERIODIC_JOBS con la razón y la prueba.',
          '  a) Si GENERA avisos o efectos por sí solo (recordatorios, publicación programada, informes): antes de actuar,',
          '     filtra los centros con CenterModulesService.filterEnabled(centros, \'<clave>\'). Un centro omitido no se marca ni se cuenta;',
          '     al reactivar el módulo se retoma lo pendiente sin perder nada. Ver MeetingsService.runReminders.',
          '  b) Si solo ENTREGA lo ya comprometido (el relay del outbox), no se gatea a propósito: explica por qué.',
        ].join('\n')),
      ).toEqual([]);
    });

    it('el inventario no tiene archivos que ya no existen ni que dejaron de ser periódicos', () => {
      const stale = Object.keys(PERIODIC_JOBS).filter((file) => !found.includes(file));
      expect(stale, `Quita de PERIODIC_JOBS lo que ya no es un trabajo periódico: ${stale.join(', ')}`).toEqual([]);
    });

    it('cada trabajo inventariado nombra su razón (módulo y prueba)', () => {
      for (const [file, reason] of Object.entries(PERIODIC_JOBS)) {
        expect(reason, file).toMatch(/\.spec\.ts/);
      }
    });
  });
});
