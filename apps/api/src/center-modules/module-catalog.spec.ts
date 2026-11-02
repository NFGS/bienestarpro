import { describe, expect, it } from 'vitest';
import {
  MODULE_CATALOG,
  MODULE_KEYS,
  availableModuleKeys,
  dependentsOf,
  describeModules,
  findModule,
  isModuleKey,
  resolveModuleStates,
  validateCatalog,
  validateToggle,
  withRolloutDefaults,
} from './module-catalog';
import type { ModuleCatalog, ModuleDefinition, ModuleKey, ModuleStates, RolloutDefault } from './module-catalog';

/** Módulo de prueba con valores neutros: opcional, implementado y activo por defecto. */
function mod(key: string, requires: string[] = [], overrides: Partial<ModuleDefinition> = {}): ModuleDefinition {
  return {
    id: key.toUpperCase(),
    key,
    name: key.charAt(0).toUpperCase() + key.slice(1),
    core: false,
    mvp: true,
    defaultEnabled: true,
    requires,
    implemented: true,
    ...overrides,
  };
}

/** Estados armados a mano (sin pasar por `resolveModuleStates`) para probar `validateToggle`. */
function statesOf(
  catalog: ModuleCatalog,
  overrides: Record<string, { available?: boolean; enabled?: boolean }> = {},
): ModuleStates {
  const states: Record<string, { available: boolean; enabled: boolean }> = {};
  for (const definition of catalog) {
    states[definition.key] = { available: true, enabled: true, ...overrides[definition.key] };
  }
  return states;
}

/** Todos los subconjuntos de una lista (conservando el orden). */
function subsets<T>(items: readonly T[]): T[][] {
  return items.reduce<T[][]>((all, item) => [...all, ...all.map((subset) => [...subset, item])], [[]]);
}

const NO_ROWS: ReadonlyMap<string, boolean> = new Map();
const DEFAULT_AVAILABLE = availableModuleKeys(MODULE_CATALOG);
const keysOf = (catalog: ModuleCatalog): string[] => catalog.map((definition) => definition.key);

describe('Catálogo de módulos: las once entradas de ADR-0019 §Registro de módulos', () => {
  // [id, clave, nombre, núcleo, MVP, activo por defecto, requiere, implementado]
  const SPEC: readonly (readonly [string, string, string, boolean, boolean, boolean, string[], boolean])[] = [
    ['M4', 'administration', 'Administración', true, true, true, [], true],
    ['M9', 'directory', 'Fichas por jornada', true, true, true, ['administration'], true],
    ['M2', 'notifications', 'Notificaciones', true, true, true, ['directory'], true],
    ['M10', 'emergency_contacts', 'Contactos de emergencia', false, true, true, ['directory'], true],
    ['M6', 'publications', 'Noticias y campañas', false, true, true, ['notifications', 'directory'], true],
    ['M7', 'surveys', 'Encuestas', false, true, true, ['notifications', 'directory'], true],
    ['M8', 'meetings', 'Reuniones y agenda', false, true, true, ['notifications', 'directory'], true],
    ['M5', 'reports', 'Informes', false, true, true, ['directory'], true],
    ['M11', 'local_ai', 'IA Local', false, true, true, ['administration'], true],
    ['M1', 'snacks', 'Servicio de alimentación (refrigerios)', false, false, false, ['notifications', 'directory'], true],
    ['M3', 'equipment', 'Control de equipos portátiles (portería)', false, false, false, ['directory'], false],
  ];

  it('coincide, fila por fila y en el mismo orden, con la tabla de la especificación', () => {
    expect(
      MODULE_CATALOG.map((definition) => [
        definition.id,
        definition.key,
        definition.name,
        definition.core,
        definition.mvp,
        definition.defaultEnabled,
        [...definition.requires],
        definition.implemented,
      ]),
    ).toEqual(SPEC.map((row) => [...row]));
  });

  it('MODULE_KEYS lista las mismas claves, en el mismo orden', () => {
    expect([...MODULE_KEYS]).toEqual(keysOf(MODULE_CATALOG));
    expect(MODULE_KEYS).toHaveLength(11);
  });

  it('es consistente: validateCatalog no encuentra ningún problema', () => {
    expect(validateCatalog(MODULE_CATALOG)).toEqual([]);
  });

  it('las claves son únicas, en minúsculas con guion bajo, y los identificadores son M1…M11 sin repetir', () => {
    const keys = keysOf(MODULE_CATALOG);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(/^[a-z][a-z0-9_]*$/);
    }
    const ids = MODULE_CATALOG.map((definition) => definition.id).sort();
    expect(ids).toEqual(Array.from({ length: 11 }, (_unused, index) => `M${index + 1}`).sort());
  });

  it('toda dependencia existe en el catálogo, no se repite y nadie depende de sí mismo', () => {
    const keys = new Set(keysOf(MODULE_CATALOG));
    for (const definition of MODULE_CATALOG) {
      expect(new Set(definition.requires).size, definition.key).toBe(definition.requires.length);
      for (const dependency of definition.requires) {
        expect(keys.has(dependency), `${definition.key} depende de «${dependency}»`).toBe(true);
        expect(dependency, `${definition.key} depende de sí mismo`).not.toBe(definition.key);
      }
    }
  });

  it('no tiene ciclos: se puede ordenar topológicamente', () => {
    const pending = new Map(MODULE_CATALOG.map((definition) => [definition.key as string, [...definition.requires] as string[]]));
    const ordered: string[] = [];
    while (pending.size > 0) {
      const ready = [...pending].filter(([, dependencies]) => dependencies.every((dependency) => ordered.includes(dependency)));
      expect(ready.length, `ciclo entre: ${[...pending.keys()].join(', ')}`).toBeGreaterThan(0);
      for (const [key] of ready) {
        ordered.push(key);
        pending.delete(key);
      }
    }
    expect(ordered).toHaveLength(11);
  });

  it('los núcleo son exactamente M4, M9 y M2: activos por defecto, implementados y sin depender de opcionales', () => {
    const core = MODULE_CATALOG.filter((definition) => definition.core);
    expect(core.map((definition) => definition.id)).toEqual(['M4', 'M9', 'M2']);
    for (const definition of core) {
      expect(definition.defaultEnabled, definition.key).toBe(true);
      expect(definition.implemented, definition.key).toBe(true);
      for (const dependency of definition.requires) {
        expect(findModule(MODULE_CATALOG, dependency)?.core, `${definition.key} → ${dependency}`).toBe(true);
      }
    }
  });

  it('el MVP son los nueve módulos de la ponencia; M1 y M3 son posteriores y nacen inactivos', () => {
    const mvp = MODULE_CATALOG.filter((definition) => definition.mvp);
    expect(mvp).toHaveLength(9);
    const afterMvp = MODULE_CATALOG.filter((definition) => !definition.mvp);
    expect(afterMvp.map((definition) => definition.id)).toEqual(['M1', 'M3']);
    for (const definition of afterMvp) {
      expect(definition.defaultEnabled, definition.key).toBe(false);
      expect(definition.core, definition.key).toBe(false);
    }
    for (const definition of mvp) {
      expect(definition.defaultEnabled, definition.key).toBe(true);
    }
  });

  it('isModuleKey acepta las once claves y rechaza todo lo demás', () => {
    for (const key of MODULE_KEYS) {
      expect(isModuleKey(key)).toBe(true);
    }
    for (const value of ['', 'Surveys', 'survey', 'emergency-contacts', 'constructor', '__proto__', 'toString', null, undefined, 3, {}]) {
      expect(isModuleKey(value), String(value)).toBe(false);
    }
  });

  it('findModule y dependentsOf', () => {
    expect(findModule(MODULE_CATALOG, 'surveys')?.id).toBe('M7');
    expect(findModule(MODULE_CATALOG, 'nada')).toBeUndefined();
    expect(dependentsOf(MODULE_CATALOG, 'notifications').map((definition) => definition.key)).toEqual([
      'publications',
      'surveys',
      'meetings',
      'snacks',
    ]);
    expect(dependentsOf(MODULE_CATALOG, 'surveys')).toEqual([]);
    expect(dependentsOf(MODULE_CATALOG, 'administration').map((definition) => definition.key)).toEqual([
      'directory',
      'local_ai',
    ]);
  });
});

describe('validateCatalog: detecta catálogos mal formados', () => {
  it('claves o identificadores duplicados', () => {
    const problems = validateCatalog([mod('a'), mod('a', [], { id: 'OTRO' }), mod('b', [], { id: 'A' })]);
    expect(problems.join('\n')).toContain('«a»: clave duplicada.');
    expect(problems.join('\n')).toContain('A: identificador duplicado.');
  });

  it('claves con mayúsculas, guiones o vacías, y nombre vacío', () => {
    const problems = validateCatalog([mod('Alfa'), mod('beta-gamma'), mod('c', [], { name: '  ' })]);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toContain('«Alfa»');
    expect(problems[1]).toContain('«beta-gamma»');
    expect(problems[2]).toContain('falta el nombre');
  });

  it('dependencia inexistente, a sí mismo y repetida', () => {
    const problems = validateCatalog([mod('a', ['zeta']), mod('b', ['b']), mod('c', ['a', 'a'])]);
    expect(problems).toContain('«a»: depende de «zeta», que no existe en el catálogo.');
    expect(problems).toContain('«b»: depende de sí mismo.');
    expect(problems).toContain('«c»: la dependencia «a» está repetida.');
  });

  it('ciclos de dos y de tres módulos, una sola vez cada uno', () => {
    const two = validateCatalog([mod('a', ['b']), mod('b', ['a'])]);
    expect(two.filter((problem) => problem.startsWith('Dependencia circular'))).toHaveLength(1);
    const three = validateCatalog([mod('a', ['b']), mod('b', ['c']), mod('c', ['a']), mod('d')]);
    expect(three.filter((problem) => problem.startsWith('Dependencia circular'))).toHaveLength(1);
    expect(three.join('\n')).toMatch(/«a» → «b» → «c» → «a»/);
  });

  it('un núcleo debe estar activo por defecto, implementado y no depender de un opcional', () => {
    const problems = validateCatalog([
      mod('opcional'),
      mod('n1', [], { core: true, defaultEnabled: false }),
      mod('n2', [], { core: true, implemented: false }),
      mod('n3', ['opcional'], { core: true }),
    ]);
    expect(problems).toContain('«n1»: un módulo núcleo debe estar activo por defecto.');
    expect(problems).toContain('«n2»: un módulo núcleo debe estar implementado.');
    expect(problems).toContain('«n3»: un módulo núcleo no puede depender del opcional «opcional».');
  });

  it('un catálogo sano de prueba no produce problemas', () => {
    expect(validateCatalog([mod('base', [], { core: true }), mod('x', ['base']), mod('y', ['x', 'base'])])).toEqual([]);
  });
});

describe('availableModuleKeys: disponibilidad en el despliegue', () => {
  const IMPLEMENTED = ['administration', 'directory', 'notifications', 'emergency_contacts', 'publications', 'surveys', 'meetings', 'reports', 'local_ai', 'snacks'];

  it.each([
    ['ausente (undefined)', undefined],
    ['null', null],
    ['lista vacía', []],
  ])('con MODULES_AVAILABLE %s están disponibles todos los implementados', (_label, listed) => {
    expect([...availableModuleKeys(MODULE_CATALOG, listed)]).toEqual(IMPLEMENTED);
  });

  it('con una lista explícita: el núcleo (siempre) más lo implementado que se liste', () => {
    expect([...availableModuleKeys(MODULE_CATALOG, ['surveys'])]).toEqual(['administration', 'directory', 'notifications', 'surveys']);
    expect([...availableModuleKeys(MODULE_CATALOG, ['meetings', 'snacks', 'surveys'])]).toEqual([
      'administration',
      'directory',
      'notifications',
      'surveys',
      'meetings',
      'snacks',
    ]);
  });

  it('el núcleo está disponible aunque la lista no lo incluya', () => {
    const available = availableModuleKeys(MODULE_CATALOG, ['snacks']);
    for (const key of ['administration', 'directory', 'notifications']) {
      expect(available.has(key as ModuleKey), key).toBe(true);
    }
    expect(available.has('surveys')).toBe(false);
  });

  it('un módulo no implementado no está disponible aunque se liste', () => {
    const available = availableModuleKeys(MODULE_CATALOG, ['equipment', 'surveys']);
    expect([...available]).toEqual(['administration', 'directory', 'notifications', 'surveys']);
    // Y con una lista que solo nombra no implementados, quedan solo los núcleo.
    expect([...availableModuleKeys(MODULE_CATALOG, ['reports'])]).toEqual(['administration', 'directory', 'notifications', 'reports']);
  });

  it('las claves desconocidas se ignoran', () => {
    expect([...availableModuleKeys(MODULE_CATALOG, ['nada', 'surveys'])]).toEqual(['administration', 'directory', 'notifications', 'surveys']);
  });

  it('conserva el orden del catálogo y no depende del orden de la lista', () => {
    expect([...availableModuleKeys(MODULE_CATALOG, ['snacks', 'surveys'])]).toEqual([...availableModuleKeys(MODULE_CATALOG, ['surveys', 'snacks'])]);
  });
});

describe('resolveModuleStates: estado efectivo de un centro', () => {
  it('sin filas, cada módulo toma su valor por defecto (y lo no disponible queda inactivo)', () => {
    const states = resolveModuleStates(MODULE_CATALOG, DEFAULT_AVAILABLE, NO_ROWS);
    const summary = Object.fromEntries(
      MODULE_KEYS.map((key) => [key, `${states[key].available ? 'disponible' : 'no disponible'}/${states[key].enabled ? 'activo' : 'inactivo'}`]),
    );
    expect(summary).toEqual({
      administration: 'disponible/activo',
      directory: 'disponible/activo',
      notifications: 'disponible/activo',
      emergency_contacts: 'disponible/activo',
      publications: 'disponible/activo',
      surveys: 'disponible/activo',
      meetings: 'disponible/activo',
      reports: 'disponible/activo', // disponible; el rollout lo apaga en centros existentes
      local_ai: 'disponible/activo', // disponible; el rollout lo apaga en centros existentes
      snacks: 'disponible/inactivo', // M1 nace inactivo
      equipment: 'no disponible/inactivo', // M3: inactivo y no disponible
    });
  });

  it('una fila prevalece sobre el valor por defecto, en los dos sentidos', () => {
    const states = resolveModuleStates(
      MODULE_CATALOG,
      DEFAULT_AVAILABLE,
      new Map([
        ['surveys', false],
        ['snacks', true],
      ]),
    );
    expect(states.surveys).toEqual({ available: true, enabled: false });
    expect(states.snacks).toEqual({ available: true, enabled: true });
    expect(states.meetings.enabled).toBe(true);
  });

  it('un módulo no disponible nunca está activo, tenga fila o valor por defecto activo', () => {
    const states = resolveModuleStates(
      MODULE_CATALOG,
      DEFAULT_AVAILABLE,
      new Map([
        ['equipment', true],
      ]),
    );
    for (const key of ['equipment'] as const) {
      expect(states[key], key).toEqual({ available: false, enabled: false });
    }
  });

  it('MODULES_AVAILABLE apaga un módulo aunque su fila diga true; al volver a incluirlo, vuelve a estar activo', () => {
    const rows = new Map([['surveys', true]]);
    const without = resolveModuleStates(MODULE_CATALOG, availableModuleKeys(MODULE_CATALOG, ['meetings']), rows);
    expect(without.surveys).toEqual({ available: false, enabled: false });
    expect(without.meetings).toEqual({ available: true, enabled: true });
    const withIt = resolveModuleStates(MODULE_CATALOG, availableModuleKeys(MODULE_CATALOG, ['meetings', 'surveys']), rows);
    expect(withIt.surveys).toEqual({ available: true, enabled: true });
  });

  it('el núcleo siempre está disponible y activo, aunque una fila (manipulada) diga false', () => {
    const states = resolveModuleStates(
      MODULE_CATALOG,
      availableModuleKeys(MODULE_CATALOG, ['surveys']),
      new Map([
        ['administration', false],
        ['directory', false],
        ['notifications', false],
      ]),
    );
    for (const key of ['administration', 'directory', 'notifications'] as const) {
      expect(states[key], key).toEqual({ available: true, enabled: true });
    }
  });

  it('ignora las filas de claves que no están en el catálogo y el resultado cubre solo el catálogo', () => {
    const states = resolveModuleStates(MODULE_CATALOG, DEFAULT_AVAILABLE, new Map([['modulo_retirado', true]]));
    expect(Object.keys(states)).toEqual([...MODULE_KEYS]);
  });

  it('el resultado es inmutable', () => {
    const states = resolveModuleStates(MODULE_CATALOG, DEFAULT_AVAILABLE, NO_ROWS);
    expect(Object.isFrozen(states)).toBe(true);
    expect(Object.isFrozen(states.surveys)).toBe(true);
  });

  describe('dependencias entre opcionales (catálogo de prueba: c → b → a)', () => {
    const chain: ModuleCatalog = [mod('base', [], { core: true }), mod('a'), mod('b', ['a']), mod('c', ['b', 'base'])];
    const all = availableModuleKeys(chain);

    it('con todo activo, todo está activo', () => {
      const states = resolveModuleStates(chain, all, NO_ROWS);
      expect(Object.values(states).every((state) => state.enabled)).toBe(true);
    });

    it('desactivar la base desactiva en cascada a quien depende de ella, aunque sus filas digan true', () => {
      const states = resolveModuleStates(
        chain,
        all,
        new Map([
          ['a', false],
          ['b', true],
          ['c', true],
        ]),
      );
      expect(states.a.enabled).toBe(false);
      expect(states.b).toEqual({ available: true, enabled: false });
      expect(states.c).toEqual({ available: true, enabled: false });
      expect(states.base.enabled).toBe(true);
    });

    it('al reactivar la base, los dependientes con fila true vuelven solos (reactivar restaura)', () => {
      const states = resolveModuleStates(chain, all, new Map([['a', true], ['b', true], ['c', true]]));
      expect(states.c.enabled).toBe(true);
    });

    it('un módulo no disponible arrastra a sus dependientes, que siguen «disponibles»', () => {
      const states = resolveModuleStates(chain, new Set(['base', 'b', 'c']), NO_ROWS);
      expect(states.a).toEqual({ available: false, enabled: false });
      expect(states.b).toEqual({ available: true, enabled: false });
      expect(states.c).toEqual({ available: true, enabled: false });
    });

    it('un valor por defecto inactivo cuenta como «no deseado» para sus dependientes', () => {
      const catalog: ModuleCatalog = [mod('base', [], { core: true }), mod('opt', ['base'], { defaultEnabled: false }), mod('dep', ['opt'])];
      expect(resolveModuleStates(catalog, availableModuleKeys(catalog), NO_ROWS).dep.enabled).toBe(false);
      expect(resolveModuleStates(catalog, availableModuleKeys(catalog), new Map([['opt', true]])).dep.enabled).toBe(true);
    });
  });

  it('lanza un error claro ante un ciclo o una dependencia inexistente (errores de programación)', () => {
    const cyclic: ModuleCatalog = [mod('a', ['b']), mod('b', ['a'])];
    expect(() => resolveModuleStates(cyclic, availableModuleKeys(cyclic), NO_ROWS)).toThrow(/Dependencia circular/);
    const dangling: ModuleCatalog = [mod('a', ['zeta'])];
    expect(() => resolveModuleStates(dangling, availableModuleKeys(dangling), NO_ROWS)).toThrow(/Módulo desconocido.*zeta/);
  });
});

describe('validateToggle: reglas de activar y desactivar', () => {
  const states = resolveModuleStates(MODULE_CATALOG, DEFAULT_AVAILABLE, NO_ROWS);

  it('un módulo opcional sin dependientes activos se puede desactivar y volver a activar', () => {
    expect(validateToggle(MODULE_CATALOG, states, 'surveys', false)).toEqual({ ok: true });
    const off = resolveModuleStates(MODULE_CATALOG, DEFAULT_AVAILABLE, new Map([['surveys', false]]));
    expect(validateToggle(MODULE_CATALOG, off, 'surveys', true)).toEqual({ ok: true });
  });

  it.each([
    ['administration', 'Administración'],
    ['directory', 'Fichas por jornada'],
    ['notifications', 'Notificaciones'],
  ])('el núcleo «%s» no se desactiva', (key, name) => {
    const verdict = validateToggle(MODULE_CATALOG, states, key, false);
    expect(verdict).toEqual({
      ok: false,
      code: 'MODULE_CORE',
      message: `No se puede desactivar «${name}» porque es un módulo núcleo y siempre debe estar activo.`,
      related: [],
    });
  });

  it('activar un núcleo (ya activo) es válido: no cambia nada', () => {
    for (const key of ['administration', 'directory', 'notifications']) {
      expect(validateToggle(MODULE_CATALOG, states, key, true), key).toEqual({ ok: true });
    }
  });

  it('un módulo que no existe se reporta como desconocido', () => {
    expect(validateToggle(MODULE_CATALOG, states, 'nada', true)).toMatchObject({ ok: false, code: 'MODULE_UNKNOWN' });
    expect(validateToggle(MODULE_CATALOG, states, 'nada', false)).toMatchObject({ ok: false, code: 'MODULE_UNKNOWN' });
  });

  describe('no disponible', () => {
    it('un módulo sin código dice que todavía no está construido', () => {
      for (const [key, name] of [['equipment', 'Control de equipos portátiles (portería)']]) {
        expect(validateToggle(MODULE_CATALOG, states, key, true), key).toEqual({
          ok: false,
          code: 'MODULE_NOT_AVAILABLE',
          message: `No se puede activar «${name}» porque todavía no está construido.`,
          related: [],
        });
      }
    });

    it('un módulo implementado que el despliegue no lista dice que el despliegue no lo incluye', () => {
      const restricted = resolveModuleStates(MODULE_CATALOG, availableModuleKeys(MODULE_CATALOG, ['meetings']), NO_ROWS);
      expect(validateToggle(MODULE_CATALOG, restricted, 'surveys', true)).toEqual({
        ok: false,
        code: 'MODULE_NOT_AVAILABLE',
        message: 'No se puede activar «Encuestas» porque este despliegue no lo incluye.',
        related: [],
      });
    });

    it('desactivar un módulo no disponible es válido (limpia una fila vieja)', () => {
      expect(validateToggle(MODULE_CATALOG, states, 'reports', false)).toEqual({ ok: true });
    });
  });

  describe('mensajes de dependencias (catálogo con los nombres reales y «Notificaciones» opcional)', () => {
    // El catálogo real solo tiene dependencias hacia el núcleo; este reproduce la regla con los
    // mismos nombres para fijar los textos que verá el superadmin.
    const variant: ModuleCatalog = MODULE_CATALOG.map((definition) =>
      definition.key === 'notifications' ? { ...definition, core: false } : definition,
    );
    const onlySurveys = (keysOff: string[]): ModuleStates =>
      resolveModuleStates(variant, availableModuleKeys(variant), new Map(keysOff.map((key) => [key, false])));

    it('un dependiente activo: «No se puede desactivar «Notificaciones» porque «Encuestas» depende de él.»', () => {
      const current = onlySurveys(['publications', 'meetings', 'snacks']);
      expect(validateToggle(variant, current, 'notifications', false)).toEqual({
        ok: false,
        code: 'MODULE_DEPENDENTS_ACTIVE',
        message: 'No se puede desactivar «Notificaciones» porque «Encuestas» depende de él.',
        related: ['surveys'],
      });
    });

    it('varios dependientes activos: lista con comas y «y», en el orden del catálogo', () => {
      const three = validateToggle(variant, onlySurveys(['snacks']), 'notifications', false);
      expect(three).toMatchObject({
        ok: false,
        code: 'MODULE_DEPENDENTS_ACTIVE',
        message: 'No se puede desactivar «Notificaciones» porque «Noticias y campañas», «Encuestas» y «Reuniones y agenda» dependen de él.',
        related: ['publications', 'surveys', 'meetings'],
      });
      const two = validateToggle(variant, onlySurveys(['snacks', 'meetings']), 'notifications', false);
      expect(two).toMatchObject({
        message: 'No se puede desactivar «Notificaciones» porque «Noticias y campañas» y «Encuestas» dependen de él.',
      });
    });

    it('los dependientes inactivos no bloquean', () => {
      expect(validateToggle(variant, onlySurveys(['publications', 'surveys', 'meetings', 'snacks']), 'notifications', false)).toEqual({ ok: true });
    });

    it('activar con una dependencia inactiva: nombra cuál falta', () => {
      const current = resolveModuleStates(variant, availableModuleKeys(variant), new Map([['notifications', false], ['surveys', false]]));
      expect(validateToggle(variant, current, 'surveys', true)).toEqual({
        ok: false,
        code: 'MODULE_DEPENDENCY_INACTIVE',
        message: 'No se puede activar «Encuestas» porque necesita que «Notificaciones» esté activo.',
        related: ['notifications'],
      });
    });

    it('activar con varias dependencias inactivas: las nombra todas', () => {
      const catalog: ModuleCatalog = [mod('uno'), mod('dos'), mod('tres', ['uno', 'dos'])];
      const current = statesOf(catalog, { uno: { enabled: false }, dos: { enabled: false }, tres: { enabled: false } });
      expect(validateToggle(catalog, current, 'tres', true)).toEqual({
        ok: false,
        code: 'MODULE_DEPENDENCY_INACTIVE',
        message: 'No se puede activar «Tres» porque necesita que «Uno» y «Dos» estén activos.',
        related: ['uno', 'dos'],
      });
    });
  });

  describe('todas las combinaciones de la tabla de dependencias (catálogo real)', () => {
    it('ACTIVAR: solo es válido cuando TODAS las dependencias están activas; si no, nombra exactamente las que faltan', () => {
      let combinations = 0;
      for (const definition of MODULE_CATALOG.filter((candidate) => !candidate.core)) {
        for (const active of subsets(definition.requires)) {
          const missing = definition.requires.filter((dependency) => !active.includes(dependency));
          const overrides: Record<string, { enabled: boolean }> = { [definition.key]: { enabled: false } };
          for (const dependency of missing) {
            overrides[dependency] = { enabled: false };
          }
          const verdict = validateToggle(MODULE_CATALOG, statesOf(MODULE_CATALOG, overrides), definition.key, true);
          combinations += 1;
          const label = `activar ${definition.key} con activas [${active.join(', ')}]`;
          if (missing.length === 0) {
            expect(verdict, label).toEqual({ ok: true });
          } else {
            expect(verdict, label).toMatchObject({ ok: false, code: 'MODULE_DEPENDENCY_INACTIVE', related: missing });
            const message = (verdict as { message: string }).message;
            for (const dependency of missing) {
              expect(message, label).toContain(`«${findModule(MODULE_CATALOG, dependency)?.name}»`);
            }
            for (const dependency of active) {
              expect(message, label).not.toContain(`«${findModule(MODULE_CATALOG, dependency)?.name}»`);
            }
          }
        }
      }
      // 8 opcionales con 1 o 2 dependencias = 24 combinaciones; se cuenta para que la prueba no pase en vacío.
      expect(combinations).toBeGreaterThanOrEqual(24);
    });

    it('DESACTIVAR: solo es válido sin dependientes activos (y nunca un núcleo); si no, nombra exactamente los activos', () => {
      let combinations = 0;
      for (const definition of MODULE_CATALOG) {
        const dependents = dependentsOf(MODULE_CATALOG, definition.key);
        for (const active of subsets(dependents)) {
          const overrides: Record<string, { enabled: boolean }> = {};
          for (const dependent of dependents) {
            overrides[dependent.key] = { enabled: active.includes(dependent) };
          }
          const verdict = validateToggle(MODULE_CATALOG, statesOf(MODULE_CATALOG, overrides), definition.key, false);
          combinations += 1;
          const label = `desactivar ${definition.key} con dependientes activos [${active.map((item) => item.key).join(', ')}]`;
          if (definition.core) {
            expect(verdict, label).toMatchObject({ ok: false, code: 'MODULE_CORE' });
          } else if (active.length === 0) {
            expect(verdict, label).toEqual({ ok: true });
          } else {
            expect(verdict, label).toMatchObject({
              ok: false,
              code: 'MODULE_DEPENDENTS_ACTIVE',
              related: active.map((item) => item.key),
            });
          }
        }
      }
      // directory tiene 8 dependientes (256 combinaciones) y notifications 4 (16).
      expect(combinations).toBeGreaterThan(256);
    });
  });

  describe('cadena de prueba c → b → a: la validación usa el estado efectivo', () => {
    const chain: ModuleCatalog = [mod('base', [], { core: true }), mod('a'), mod('b', ['a']), mod('c', ['b', 'base'])];
    const resolve = (rows: [string, boolean][]) => resolveModuleStates(chain, availableModuleKeys(chain), new Map(rows));

    it('no se desactiva a mientras b esté activo; sí cuando b está inactivo', () => {
      expect(validateToggle(chain, resolve([]), 'a', false)).toMatchObject({ ok: false, code: 'MODULE_DEPENDENTS_ACTIVE', related: ['b'] });
      expect(validateToggle(chain, resolve([['b', false]]), 'a', false)).toEqual({ ok: true });
    });

    it('no se activa c si b está inactivo, aunque a esté activo', () => {
      const current = resolve([['b', false], ['c', false]]);
      expect(validateToggle(chain, current, 'c', true)).toMatchObject({ ok: false, code: 'MODULE_DEPENDENCY_INACTIVE', related: ['b'] });
      expect(validateToggle(chain, current, 'b', true)).toEqual({ ok: true });
    });

    it('para apagar toda la cadena hay que ir de arriba abajo: c, luego b, luego a', () => {
      expect(validateToggle(chain, resolve([]), 'a', false)).toMatchObject({ ok: false });
      expect(validateToggle(chain, resolve([]), 'b', false)).toMatchObject({ ok: false, related: ['c'] });
      expect(validateToggle(chain, resolve([]), 'c', false)).toEqual({ ok: true });
    });
  });
});

describe('describeModules: lo que necesita la interfaz de administración', () => {
  const describeDefault = (rows: [string, boolean][] = [], listed: string[] | null = null) =>
    describeModules(MODULE_CATALOG, resolveModuleStates(MODULE_CATALOG, availableModuleKeys(MODULE_CATALOG, listed), new Map(rows)));
  const byKey = (list: ReturnType<typeof describeDefault>, key: string) => {
    const found = list.find((item) => item.key === key);
    if (!found) {
      throw new Error(`falta ${key}`);
    }
    return found;
  };

  it('devuelve las once entradas, en orden, con id, clave, nombre, núcleo, MVP, activo y disponible', () => {
    const list = describeDefault();
    expect(list.map((item) => item.key)).toEqual([...MODULE_KEYS]);
    expect(byKey(list, 'surveys')).toMatchObject({
      id: 'M7',
      name: 'Encuestas',
      core: false,
      mvp: true,
      enabled: true,
      available: true,
      requires: ['notifications', 'directory'],
      requiredBy: [],
    });
  });

  it('requiredBy lista los dependientes directos, estén activos o no', () => {
    const list = describeDefault([['meetings', false]]);
    expect(byKey(list, 'notifications').requiredBy).toEqual(['publications', 'surveys', 'meetings', 'snacks']);
    expect(byKey(list, 'administration').requiredBy).toEqual(['directory', 'local_ai']);
  });

  it('un módulo activo: canEnable dice que ya está activo y canDisable decide con las dependencias', () => {
    const list = describeDefault();
    expect(byKey(list, 'surveys').canEnable).toEqual({ allowed: false, reason: 'Ya está activo.' });
    expect(byKey(list, 'surveys').canDisable).toEqual({ allowed: true, reason: null });
    expect(byKey(list, 'notifications').canDisable).toEqual({
      allowed: false,
      reason: 'No se puede desactivar «Notificaciones» porque es un módulo núcleo y siempre debe estar activo.',
    });
  });

  it('un módulo inactivo: canDisable dice que ya está inactivo y canEnable decide con disponibilidad y dependencias', () => {
    const list = describeDefault();
    expect(byKey(list, 'snacks').enabled).toBe(false);
    expect(byKey(list, 'snacks').canDisable).toEqual({ allowed: false, reason: 'Ya está inactivo.' });
    expect(byKey(list, 'snacks').canEnable).toEqual({ allowed: true, reason: null });
    expect(byKey(list, 'reports').canEnable).toEqual({
      allowed: false,
      reason: 'Ya está activo.',
    });
    expect(byKey(list, 'reports').available).toBe(true);
  });

  it('apagar y volver a encender se refleja en las capacidades', () => {
    const list = describeDefault([['surveys', false]]);
    expect(byKey(list, 'surveys')).toMatchObject({
      enabled: false,
      canDisable: { allowed: false, reason: 'Ya está inactivo.' },
      canEnable: { allowed: true, reason: null },
    });
  });

  it('en el catálogo real ningún módulo opcional disponible tiene bloqueos por dependencias (todas apuntan al núcleo)', () => {
    for (const item of describeDefault()) {
      if (!item.core && item.available) {
        expect(item.enabled ? item.canDisable.allowed : item.canEnable.allowed, item.key).toBe(true);
      }
    }
  });

  it('con una cadena de prueba, el bloqueo aparece en canDisable con el nombre de quien depende', () => {
    const chain: ModuleCatalog = [mod('base', [], { core: true }), mod('a'), mod('b', ['a'])];
    const list = describeModules(chain, resolveModuleStates(chain, availableModuleKeys(chain), NO_ROWS));
    const a = list.find((item) => item.key === 'a');
    expect(a?.canDisable).toEqual({ allowed: false, reason: 'No se puede desactivar «A» porque «B» depende de él.' });
    expect(list.find((item) => item.key === 'b')?.canDisable.allowed).toBe(true);
  });
});

describe('Lanzamiento escalonado (rolloutDefault): un módulo nuevo no se enciende solo en los centros existentes', () => {
  const CUTOFF = '2026-12-01T00:00:00-05:00';
  const CUTOFF_MS = Date.parse(CUTOFF);
  const OFF_FOR_EXISTING: RolloutDefault = { existingCentersBefore: CUTOFF, existingCentersEnabled: false };
  const before = new Date(CUTOFF_MS - 1);
  const exactly = new Date(CUTOFF_MS);
  const after = new Date(CUTOFF_MS + 86_400_000);

  /** Catálogo de prueba: un núcleo, un módulo antiguo y uno nuevo con lanzamiento escalonado que otro módulo necesita. */
  const launch: ModuleCatalog = [
    mod('base', [], { core: true }),
    mod('antiguo', ['base']),
    mod('nuevo', ['base'], { rolloutDefault: OFF_FOR_EXISTING }),
    mod('depende', ['nuevo']),
  ];
  const resolveFor = (createdAt: Date | null | undefined, rows: [string, boolean][] = []) =>
    resolveModuleStates(launch, availableModuleKeys(launch), withRolloutDefaults(launch, new Map(rows), createdAt));

  describe('withRolloutDefaults', () => {
    it('un centro existente sin fila recibe una fila virtual con existingCentersEnabled', () => {
      const result = withRolloutDefaults(launch, NO_ROWS, before);
      expect([...result]).toEqual([['nuevo', false]]);
    });

    it('un centro creado en el instante del lanzamiento o después NO es existente: no se agrega nada', () => {
      for (const createdAt of [exactly, after]) {
        const result = withRolloutDefaults(launch, NO_ROWS, createdAt);
        expect(result, createdAt.toISOString()).toBe(NO_ROWS);
      }
    });

    it('una fila real manda sobre el lanzamiento, en los dos sentidos', () => {
      expect(withRolloutDefaults(launch, new Map([['nuevo', true]]), before).get('nuevo')).toBe(true);
      expect(withRolloutDefaults(launch, new Map([['nuevo', false]]), after).get('nuevo')).toBe(false);
      const rows = new Map([['nuevo', true]]);
      expect(withRolloutDefaults(launch, rows, before)).toBe(rows);
    });

    it('sin fecha de creación (null o undefined) el centro cuenta como existente: falla hacia lo conservador', () => {
      expect(withRolloutDefaults(launch, NO_ROWS, null).get('nuevo')).toBe(false);
      expect(withRolloutDefaults(launch, NO_ROWS, undefined).get('nuevo')).toBe(false);
    });

    it('un corte ilegible tampoco enciende nada: el centro cuenta como existente', () => {
      const broken: ModuleCatalog = [
        mod('nuevo', [], { rolloutDefault: { existingCentersBefore: 'no es una fecha', existingCentersEnabled: false } }),
      ];
      expect(withRolloutDefaults(broken, NO_ROWS, after).get('nuevo')).toBe(false);
    });

    it('no modifica el mapa recibido y deja intactas las demás filas y los módulos sin lanzamiento', () => {
      const rows = new Map([['antiguo', false]]);
      const result = withRolloutDefaults(launch, rows, before);
      expect([...rows]).toEqual([['antiguo', false]]);
      expect([...result].sort()).toEqual([['antiguo', false], ['nuevo', false]]);
      expect(result.has('depende')).toBe(false);
    });

    it('existingCentersEnabled: true permite el lanzamiento inverso (apagado por defecto, encendido en los existentes)', () => {
      const inverse: ModuleCatalog = [
        mod('base', [], { core: true }),
        mod('x', ['base'], { defaultEnabled: false, rolloutDefault: { existingCentersBefore: CUTOFF, existingCentersEnabled: true } }),
      ];
      const states = (createdAt: Date) =>
        resolveModuleStates(inverse, availableModuleKeys(inverse), withRolloutDefaults(inverse, NO_ROWS, createdAt));
      expect(states(before).x.enabled).toBe(true);
      expect(states(after).x.enabled).toBe(false);
    });
  });

  describe('estado efectivo de punta a punta (withRolloutDefaults + resolveModuleStates)', () => {
    it('centro existente sin fila: el módulo nuevo y quien depende de él quedan APAGADOS; el antiguo sigue activo', () => {
      const states = resolveFor(before);
      expect(states.nuevo).toEqual({ available: true, enabled: false });
      expect(states.depende).toEqual({ available: true, enabled: false });
      expect(states.antiguo.enabled).toBe(true);
    });

    it('centro nuevo sin fila: el módulo nuevo toma defaultEnabled y queda ACTIVO, con su dependiente', () => {
      for (const createdAt of [exactly, after]) {
        const states = resolveFor(createdAt);
        expect(states.nuevo.enabled, createdAt.toISOString()).toBe(true);
        expect(states.depende.enabled, createdAt.toISOString()).toBe(true);
      }
    });

    it('centro existente que lo enciende (fila propia true): queda activo y el campo ya no lo afecta', () => {
      const states = resolveFor(before, [['nuevo', true]]);
      expect(states.nuevo.enabled).toBe(true);
      expect(states.depende.enabled).toBe(true);
    });

    it('centro existente que lo enciende y luego lo apaga (fila propia false): sigue apagado', () => {
      expect(resolveFor(before, [['nuevo', false]]).nuevo.enabled).toBe(false);
    });

    it('un módulo no disponible en el despliegue sigue inactivo aunque el centro sea nuevo', () => {
      const states = resolveModuleStates(launch, new Set(['base', 'antiguo', 'depende']), withRolloutDefaults(launch, NO_ROWS, after));
      expect(states.nuevo).toEqual({ available: false, enabled: false });
    });
  });

  describe('validateCatalog revisa el campo', () => {
    it('un lanzamiento bien formado no produce problemas', () => {
      expect(validateCatalog(launch)).toEqual([]);
    });

    it.each([
      ['sin zona horaria', '2026-12-01T00:00:00'],
      ['solo fecha', '2026-12-01'],
      ['texto libre', 'el primero de diciembre'],
      ['mes imposible', '2026-13-01T00:00:00-05:00'],
      ['vacía', ''],
    ])('rechaza una fecha de corte %s', (_label, existingCentersBefore) => {
      const problems = validateCatalog([
        mod('base', [], { core: true }),
        mod('nuevo', ['base'], { rolloutDefault: { existingCentersBefore, existingCentersEnabled: false } }),
      ]);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/«nuevo»: rolloutDefault\.existingCentersBefore debe ser una fecha y hora ISO 8601 con zona/);
    });

    it('acepta Z, desfase con minutos y fracciones de segundo', () => {
      for (const existingCentersBefore of ['2026-12-01T05:00:00Z', '2026-12-01T00:00-05:00', '2026-12-01T00:00:00.500+01:30']) {
        expect(
          validateCatalog([
            mod('base', [], { core: true }),
            mod('nuevo', ['base'], { rolloutDefault: { existingCentersBefore, existingCentersEnabled: false } }),
          ]),
          existingCentersBefore,
        ).toEqual([]);
      }
    });

    it('rechaza un lanzamiento que no cambia nada (mismo valor que defaultEnabled)', () => {
      const problems = validateCatalog([
        mod('base', [], { core: true }),
        mod('nuevo', ['base'], { rolloutDefault: { existingCentersBefore: CUTOFF, existingCentersEnabled: true } }),
      ]);
      expect(problems).toEqual(['«nuevo»: rolloutDefault no cambia nada (existingCentersEnabled es igual a defaultEnabled); quítalo o corrígelo.']);
    });

    it('rechaza un lanzamiento en un módulo núcleo', () => {
      const problems = validateCatalog([mod('base', [], { core: true, rolloutDefault: OFF_FOR_EXISTING })]);
      expect(problems).toEqual(['«base»: un módulo núcleo no tiene lanzamiento escalonado (siempre está activo).']);
    });
  });

  describe('salvaguarda para M5 (reports) y M11 (local_ai)', () => {
    /** Módulos anteriores al registro: ya estaban activos en todos los centros y no necesitan lanzamiento escalonado. */
    const BEFORE_REGISTRY: readonly string[] = ['emergency_contacts', 'publications', 'surveys', 'meetings'];

    /** Claves que se lanzarían ACTIVAS en los centros existentes: implementadas, opcionales, activas por defecto y sin `rolloutDefault`. */
    const launchedWithoutRollout = (catalog: ModuleCatalog): string[] =>
      catalog
        .filter(
          (definition) =>
            !definition.core &&
            definition.implemented &&
            definition.defaultEnabled &&
            definition.rolloutDefault === undefined &&
            !BEFORE_REGISTRY.includes(definition.key),
        )
        .map((definition) => definition.key);

    /** Copia del catálogo real con `keys` marcados como implementados (lo que haría el paquete que construye el módulo). */
    const implementing = (keys: string[], rollout?: RolloutDefault): ModuleCatalog =>
      MODULE_CATALOG.map((definition) =>
        keys.includes(definition.key)
          ? { ...definition, implemented: true, ...(rollout === undefined ? {} : { rolloutDefault: rollout }) }
          : definition,
      );

    /** Copia con `keys` implementados y SIN rolloutDefault, para probar la salvaguarda. */
    const implementingWithoutRollout = (keys: string[]): ModuleCatalog =>
      MODULE_CATALOG.map((definition) =>
        keys.includes(definition.key)
          ? { ...definition, implemented: true, rolloutDefault: undefined }
          : definition,
      );

    it('hoy el catálogo real no tiene ningún módulo que se lance activo por sorpresa', () => {
      expect(launchedWithoutRollout(MODULE_CATALOG)).toEqual([]);
    });

    it('si M5 o M11 pasan a implemented: true SIN rolloutDefault, la salvaguarda los señala', () => {
      expect(launchedWithoutRollout(implementingWithoutRollout(['reports']))).toEqual(['reports']);
      expect(launchedWithoutRollout(implementingWithoutRollout(['local_ai']))).toEqual(['local_ai']);
      expect(launchedWithoutRollout(implementingWithoutRollout(['reports', 'local_ai']))).toEqual(['reports', 'local_ai']);
    });

    it('con rolloutDefault dejan de señalarse y el catálogo sigue siendo consistente', () => {
      const launched = implementing(['reports', 'local_ai'], OFF_FOR_EXISTING);
      expect(launchedWithoutRollout(launched)).toEqual([]);
      expect(validateCatalog(launched)).toEqual([]);
    });

    it('lanzar M5 y M11: apagados en el centro existente, encendidos en el nuevo, y el superadmin los enciende centro por centro', () => {
      const launched = implementing(['reports', 'local_ai'], OFF_FOR_EXISTING);
      const available = availableModuleKeys(launched);
      const stateFor = (createdAt: Date, rows: [string, boolean][] = []) =>
        resolveModuleStates(launched, available, withRolloutDefaults(launched, new Map(rows), createdAt));

      const existing = stateFor(before);
      expect(existing.reports).toEqual({ available: true, enabled: false });
      expect(existing.local_ai).toEqual({ available: true, enabled: false });
      // Los módulos que ya estaban activos no cambian.
      for (const key of BEFORE_REGISTRY) {
        expect(existing[key as ModuleKey].enabled, key).toBe(true);
      }

      const created = stateFor(after);
      expect(created.reports.enabled).toBe(true);
      expect(created.local_ai.enabled).toBe(true);

      // El superadmin lo enciende en el centro existente: queda una fila propia y nada más cambia.
      const turnedOn = stateFor(before, [['reports', true]]);
      expect(turnedOn.reports.enabled).toBe(true);
      expect(turnedOn.local_ai.enabled).toBe(false);
    });

    it('describeModules ofrece activar el módulo recién lanzado en un centro existente (apagado, pero activable)', () => {
      const launched = implementing(['reports'], OFF_FOR_EXISTING);
      const states = resolveModuleStates(launched, availableModuleKeys(launched), withRolloutDefaults(launched, NO_ROWS, before));
      const reports = describeModules(launched, states).find((item) => item.key === 'reports');
      expect(reports).toMatchObject({ enabled: false, available: true, canEnable: { allowed: true, reason: null } });
    });
  });
});
