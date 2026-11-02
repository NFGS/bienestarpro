/**
 * Catálogo estático de módulos del producto y reglas puras del registro de módulos
 * activables por centro (ADR-0019, paquete C1a).
 *
 * Este archivo no importa Nest, base de datos ni configuración: es el núcleo de dominio del
 * registro y se prueba sin infraestructura. Todas las funciones reciben el catálogo como
 * parámetro (por defecto se usa `MODULE_CATALOG`); así las dependencias entre módulos
 * opcionales, que hoy no existen en el catálogo real, se prueban con catálogos de prueba
 * (ADR-0019, «Deuda técnica asumida»).
 *
 * CÓMO AGREGAR UN MÓDULO
 *   1. Agrega su clave a `MODULE_KEYS` y su entrada a `MODULE_CATALOG` (mismo orden).
 *   2. `implemented: false` hasta que exista su código; con `true` pasa a estar disponible
 *      en el despliegue (salvo que `MODULES_AVAILABLE` lo excluya).
 *   3. Protege sus controladores con `@ModuleGate('<clave>')` (ver `module-gate.decorator.ts`)
 *      y regístralos en `module-gate.architecture.spec.ts`; esa prueba falla si falta alguno.
 *   4. Si el módulo es nuevo y `defaultEnabled` es true, decláralo con `rolloutDefault` (abajo).
 *
 * CÓMO LANZAR UN MÓDULO NUEVO SIN ENCENDERLO EN LOS CENTROS EXISTENTES (M5 `reports`, M11 `local_ai`)
 *   Riesgo (ADR-0019, «Riesgos»): un módulo con `defaultEnabled: true` queda ACTIVO en cada centro
 *   que no tiene fila propia en cuanto pasa a `implemented: true`, sin que nadie lo decida. La
 *   salvaguarda es el campo `rolloutDefault`. En el MISMO cambio que pone `implemented: true`:
 *
 *     rolloutDefault: { existingCentersBefore: '<fecha y hora ISO 8601 con zona del lanzamiento>',
 *                       existingCentersEnabled: false },
 *
 *   - Centros creados ANTES de esa fecha y sin fila: el módulo aparece APAGADO (ningún centro
 *     existente lo recibe por sorpresa).
 *   - Centros creados DESDE esa fecha y sin fila: toman `defaultEnabled` (encendido).
 *   - Usa la hora del despliegue o una posterior, nunca una anterior: un centro creado entre una
 *     fecha anterior y el despliegue contaría como «nuevo» y recibiría el módulo encendido.
 *   - El superadmin lo enciende centro por centro desde «Centros». Cada cambio se audita y deja la
 *     fila propia del centro, que desde entonces manda sobre el campo.
 *   - No hace falta ninguna migración: «existente» se decide con `centers.created_at`. Mientras
 *     algún centro anterior al lanzamiento no tenga fila propia, NO quites el campo: ese centro
 *     encendería el módulo de golpe.
 *   - `module-catalog.spec.ts` falla si un módulo fuera de los cuatro anteriores al registro
 *     (M10, M6, M7, M8) llega a `implemented: true` con `defaultEnabled: true` y sin este campo.
 *   Alternativa descartada: una migración de datos que siembre `enabled = false` para los centros
 *   existentes. Funciona, pero exige una migración por lanzamiento y no cubre al centro que se
 *   cree entre la migración y el despliegue.
 *
 * Vocabulario (no confundir):
 *   - disponible (`available`): el despliegue lo incluye. Núcleo: siempre. Resto: está
 *     implementado y `MODULES_AVAILABLE` lo permite (vacío o ausente = todos los implementados).
 *   - activo (`enabled`): el centro lo usa. Es la fila de `center_modules` si existe; si no, el
 *     valor por defecto del catálogo. Un módulo no disponible nunca está activo, y uno cuya
 *     dependencia está inactiva tampoco.
 */

/** Claves de módulo, en el orden de presentación del catálogo (ADR-0019, «Registro de módulos»). */
export const MODULE_KEYS = [
  'administration',
  'directory',
  'notifications',
  'emergency_contacts',
  'publications',
  'surveys',
  'meetings',
  'reports',
  'local_ai',
  'snacks',
  'equipment',
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

/**
 * Lanzamiento escalonado de un módulo nuevo (ver «CÓMO LANZAR UN MÓDULO NUEVO» en la cabecera).
 * Aplica solo a los centros que NO tienen fila propia para el módulo.
 */
export interface RolloutDefault {
  /** Fecha y hora ISO 8601 CON zona (p. ej. `2026-12-01T00:00:00-05:00`). Los centros creados antes son «existentes». */
  readonly existingCentersBefore: string;
  /** Estado inicial de los centros existentes sin fila. Lo habitual es `false` (apagado). */
  readonly existingCentersEnabled: boolean;
}

export interface ModuleDefinition<K extends string = string> {
  /** Identificador corto del producto (M1…M11). */
  readonly id: string;
  /** Clave estable en inglés: se guarda en `center_modules.module_key` y en `@ModuleGate`. */
  readonly key: K;
  /** Nombre que ve la persona en la interfaz (español). */
  readonly name: string;
  /** Núcleo: siempre disponible y activo; no se puede desactivar. */
  readonly core: boolean;
  /** Pertenece al MVP (los nueve módulos de la ponencia). */
  readonly mvp: boolean;
  /** Estado de un centro que no tiene fila para este módulo. */
  readonly defaultEnabled: boolean;
  /**
   * Lanzamiento escalonado: si existe, los centros creados antes del lanzamiento y sin fila toman
   * `existingCentersEnabled` en lugar de `defaultEnabled`. Solo para módulos nuevos no núcleo.
   */
  readonly rolloutDefault?: RolloutDefault;
  /** Módulos que deben estar activos para activar este (y mientras esté activo). */
  readonly requires: readonly K[];
  /** `true` cuando el código del módulo existe en esta versión. */
  readonly implemented: boolean;
}

export type ModuleCatalog<K extends string = string> = readonly ModuleDefinition<K>[];

export interface ModuleState {
  readonly available: boolean;
  readonly enabled: boolean;
}

export type ModuleStates<K extends string = string> = Readonly<Record<K, ModuleState>>;

export const MODULE_CATALOG: ModuleCatalog<ModuleKey> = [
  {
    id: 'M4',
    key: 'administration',
    name: 'Administración',
    core: true,
    mvp: true,
    defaultEnabled: true,
    requires: [],
    implemented: true,
  },
  {
    id: 'M9',
    key: 'directory',
    name: 'Fichas por jornada',
    core: true,
    mvp: true,
    defaultEnabled: true,
    requires: ['administration'],
    implemented: true,
  },
  {
    id: 'M2',
    key: 'notifications',
    name: 'Notificaciones',
    core: true,
    mvp: true,
    defaultEnabled: true,
    requires: ['directory'],
    implemented: true,
  },
  {
    id: 'M10',
    key: 'emergency_contacts',
    name: 'Contactos de emergencia',
    core: false,
    mvp: true,
    defaultEnabled: true,
    requires: ['directory'],
    implemented: true,
  },
  {
    id: 'M6',
    key: 'publications',
    name: 'Noticias y campañas',
    core: false,
    mvp: true,
    defaultEnabled: true,
    requires: ['notifications', 'directory'],
    implemented: true,
  },
  {
    id: 'M7',
    key: 'surveys',
    name: 'Encuestas',
    core: false,
    mvp: true,
    defaultEnabled: true,
    requires: ['notifications', 'directory'],
    implemented: true,
  },
  {
    id: 'M8',
    key: 'meetings',
    name: 'Reuniones y agenda',
    core: false,
    mvp: true,
    defaultEnabled: true,
    requires: ['notifications', 'directory'],
    implemented: true,
  },
  {
    // Se pasa a `implemented: true` cuando se construya el paquete H1, JUNTO con `rolloutDefault`
    // (cabecera, «CÓMO LANZAR UN MÓDULO NUEVO»): si no, queda activo en todos los centros existentes.
    id: 'M5',
    key: 'reports',
    name: 'Informes',
    core: false,
    mvp: true,
    defaultEnabled: true,
    requires: ['directory'],
    implemented: false,
  },
  {
    // «Activo solo si está disponible en el despliegue»: con `implemented: false` (o fuera de
    // MODULES_AVAILABLE) no está disponible y por lo tanto nunca está activo. Se pasa a `true`
    // cuando se construya el paquete G1, JUNTO con `rolloutDefault` (cabecera, «CÓMO LANZAR UN
    // MÓDULO NUEVO»): la IA Local no debe aparecer encendida en los centros existentes.
    id: 'M11',
    key: 'local_ai',
    name: 'IA Local',
    core: false,
    mvp: true,
    defaultEnabled: true,
    requires: ['administration'],
    implemented: false,
  },
  {
    // Posterior al MVP. El código ya existe (apps/api/src/events): nace inactivo (SEG-08 / L10).
    id: 'M1',
    key: 'snacks',
    name: 'Servicio de alimentación (refrigerios)',
    core: false,
    mvp: false,
    defaultEnabled: false,
    requires: ['notifications', 'directory'],
    implemented: true,
  },
  {
    // Posterior al MVP y todavía sin código: inactivo y no disponible hasta que exista.
    id: 'M3',
    key: 'equipment',
    name: 'Control de equipos portátiles (portería)',
    core: false,
    mvp: false,
    defaultEnabled: false,
    requires: ['directory'],
    implemented: false,
  },
];

const KEY_SET: ReadonlySet<string> = new Set(MODULE_KEYS);

/** `true` si el valor es una clave de módulo del catálogo real. */
export function isModuleKey(value: unknown): value is ModuleKey {
  return typeof value === 'string' && KEY_SET.has(value);
}

export function findModule<K extends string>(
  catalog: ModuleCatalog<K>,
  key: string,
): ModuleDefinition<K> | undefined {
  return catalog.find((definition) => definition.key === key);
}

/** Módulos que dependen DIRECTAMENTE de `key`, en el orden del catálogo. */
export function dependentsOf<K extends string>(
  catalog: ModuleCatalog<K>,
  key: string,
): ModuleDefinition<K>[] {
  return catalog.filter((definition) => (definition.requires as readonly string[]).includes(key));
}

/** Fecha y hora ISO 8601 con zona obligatoria: sin zona, el momento del corte dependería de la máquina. */
const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

function rolloutProblems(definition: ModuleDefinition): string[] {
  const rollout = definition.rolloutDefault;
  if (rollout === undefined) {
    return [];
  }
  const label = `«${definition.key}»`;
  const problems: string[] = [];
  if (definition.core) {
    problems.push(`${label}: un módulo núcleo no tiene lanzamiento escalonado (siempre está activo).`);
  }
  if (!ISO_WITH_ZONE.test(rollout.existingCentersBefore) || Number.isNaN(Date.parse(rollout.existingCentersBefore))) {
    problems.push(
      `${label}: rolloutDefault.existingCentersBefore debe ser una fecha y hora ISO 8601 con zona (p. ej. 2026-12-01T00:00:00-05:00).`,
    );
  }
  if (rollout.existingCentersEnabled === definition.defaultEnabled) {
    problems.push(
      `${label}: rolloutDefault no cambia nada (existingCentersEnabled es igual a defaultEnabled); quítalo o corrígelo.`,
    );
  }
  return problems;
}

/**
 * Problemas de consistencia de un catálogo (vacío = consistente): claves e identificadores
 * duplicados, dependencias inexistentes, a sí mismo o repetidas, ciclos, núcleos que no
 * cumplen su contrato (activos por defecto, implementados y sin depender de opcionales) y
 * lanzamientos escalonados mal formados.
 */
export function validateCatalog(catalog: ModuleCatalog): string[] {
  const problems: string[] = [];
  const byKey = new Map<string, ModuleDefinition>();

  for (const definition of catalog) {
    if (!/^[a-z][a-z0-9_]*$/.test(definition.key)) {
      problems.push(`«${definition.key}»: la clave debe ir en minúsculas, con dígitos y guiones bajos.`);
    }
    if (byKey.has(definition.key)) {
      problems.push(`«${definition.key}»: clave duplicada.`);
    }
    byKey.set(definition.key, definition);
    if (definition.name.trim() === '') {
      problems.push(`«${definition.key}»: falta el nombre.`);
    }
  }
  const ids = catalog.map((definition) => definition.id);
  for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index))) {
    problems.push(`${id}: identificador duplicado.`);
  }

  for (const definition of catalog) {
    const seen = new Set<string>();
    for (const dependency of definition.requires) {
      if (dependency === definition.key) {
        problems.push(`«${definition.key}»: depende de sí mismo.`);
      } else if (!byKey.has(dependency)) {
        problems.push(`«${definition.key}»: depende de «${dependency}», que no existe en el catálogo.`);
      } else if (definition.core && !byKey.get(dependency)?.core) {
        problems.push(`«${definition.key}»: un módulo núcleo no puede depender del opcional «${dependency}».`);
      }
      if (seen.has(dependency)) {
        problems.push(`«${definition.key}»: la dependencia «${dependency}» está repetida.`);
      }
      seen.add(dependency);
    }
    if (definition.core && !definition.defaultEnabled) {
      problems.push(`«${definition.key}»: un módulo núcleo debe estar activo por defecto.`);
    }
    if (definition.core && !definition.implemented) {
      problems.push(`«${definition.key}»: un módulo núcleo debe estar implementado.`);
    }
    if (definition.rolloutDefault !== undefined) {
      problems.push(...rolloutProblems(definition));
    }
  }

  // Ciclos: búsqueda en profundidad con marcas «en curso» y «terminado».
  const finished = new Set<string>();
  const inProgress: string[] = [];
  const reported = new Set<string>();
  const visit = (key: string): void => {
    if (finished.has(key)) {
      return;
    }
    const at = inProgress.indexOf(key);
    if (at !== -1) {
      const cycle = [...inProgress.slice(at), key];
      const signature = [...new Set(cycle)].sort().join('|');
      if (!reported.has(signature)) {
        reported.add(signature);
        problems.push(`Dependencia circular: ${cycle.map((item) => `«${item}»`).join(' → ')}.`);
      }
      return;
    }
    inProgress.push(key);
    for (const dependency of byKey.get(key)?.requires ?? []) {
      if (byKey.has(dependency) && dependency !== key) {
        visit(dependency);
      }
    }
    inProgress.pop();
    finished.add(key);
  };
  for (const definition of catalog) {
    visit(definition.key);
  }
  return problems;
}

/**
 * Claves disponibles en el despliegue.
 *
 * - Núcleo: siempre.
 * - Resto: solo si está implementado y `listed` (MODULES_AVAILABLE ya separada por comas) lo
 *   incluye. `listed` ausente o vacío significa «todos los implementados».
 * - Las claves de `listed` que no existen en el catálogo se ignoran aquí (la validación de
 *   arranque las reporta como error).
 */
export function availableModuleKeys<K extends string>(
  catalog: ModuleCatalog<K>,
  listed?: readonly string[] | null,
): ReadonlySet<K> {
  const restricted = listed !== undefined && listed !== null && listed.length > 0;
  const available = new Set<K>();
  for (const definition of catalog) {
    if (definition.core) {
      available.add(definition.key);
    } else if (definition.implemented && (!restricted || listed.includes(definition.key))) {
      available.add(definition.key);
    }
  }
  return available;
}

/**
 * Filas «virtuales» del lanzamiento escalonado (`rolloutDefault`). Para cada módulo que lo declara
 * y que el centro NO tiene en `stored`, si el centro se creó antes del lanzamiento se agrega una
 * fila con `existingCentersEnabled`. Una fila real nunca se pisa. Si no se conoce la fecha de
 * creación del centro (`null` o `undefined`) se lo trata como existente: falla hacia lo conservador
 * y el módulo nuevo no se enciende por error.
 *
 * Devuelve `stored` tal cual cuando no hay nada que agregar, y nunca modifica el mapa recibido.
 * Va ANTES de `resolveModuleStates`, que sigue sin saber nada de fechas.
 */
export function withRolloutDefaults<K extends string>(
  catalog: ModuleCatalog<K>,
  stored: ReadonlyMap<string, boolean>,
  centerCreatedAt: Date | null | undefined,
): ReadonlyMap<string, boolean> {
  let result: Map<string, boolean> | undefined;
  for (const definition of catalog) {
    const rollout = definition.rolloutDefault;
    if (rollout === undefined || stored.has(definition.key)) {
      continue;
    }
    // «Nuevo» solo si se sabe que el centro se creó en el lanzamiento o después. Cualquier duda
    // (fecha desconocida, corte ilegible) cuenta como «existente»: el módulo no se enciende por error.
    const isNew =
      centerCreatedAt !== null &&
      centerCreatedAt !== undefined &&
      centerCreatedAt.getTime() >= Date.parse(rollout.existingCentersBefore);
    if (!isNew) {
      result ??= new Map(stored);
      result.set(definition.key, rollout.existingCentersEnabled);
    }
  }
  return result ?? stored;
}

/**
 * Estado efectivo de cada módulo para un centro.
 *
 * @param available claves disponibles en el despliegue (ver `availableModuleKeys`).
 * @param stored    filas de `center_modules` del centro: clave → `enabled`. Las claves que
 *                  no están en el catálogo se ignoran.
 *
 * Reglas, en este orden:
 *   1. Núcleo: siempre disponible y activo, diga lo que diga una fila.
 *   2. Resto: activo si está disponible, el valor deseado (fila, o el valor por defecto si no
 *      hay fila) es verdadero y todas sus dependencias están activas.
 */
export function resolveModuleStates<K extends string>(
  catalog: ModuleCatalog<K>,
  available: ReadonlySet<string>,
  stored: ReadonlyMap<string, boolean>,
): ModuleStates<K> {
  const byKey = new Map<string, ModuleDefinition<K>>(
    catalog.map((definition) => [definition.key, definition]),
  );
  const resolved = new Map<string, ModuleState>();
  const inProgress = new Set<string>();

  const resolve = (key: string): ModuleState => {
    const done = resolved.get(key);
    if (done !== undefined) {
      return done;
    }
    const definition = byKey.get(key);
    if (definition === undefined) {
      throw new Error(`Módulo desconocido en el catálogo: «${key}».`);
    }
    if (inProgress.has(key)) {
      throw new Error(`Dependencia circular entre módulos que incluye «${key}».`);
    }
    inProgress.add(key);
    let state: ModuleState;
    if (definition.core) {
      state = { available: true, enabled: true };
    } else {
      const isAvailable = available.has(key);
      // Se resuelven todas las dependencias (sin cortar en la primera inactiva) para
      // detectar ciclos en cualquier posición.
      const dependencies = definition.requires.map((dependency) => resolve(dependency));
      const wanted = stored.get(key) ?? definition.defaultEnabled;
      state = {
        available: isAvailable,
        enabled: isAvailable && wanted && dependencies.every((dependency) => dependency.enabled),
      };
    }
    inProgress.delete(key);
    resolved.set(key, state);
    return state;
  };

  const states: Record<string, ModuleState> = {};
  for (const definition of catalog) {
    states[definition.key] = Object.freeze(resolve(definition.key));
  }
  return Object.freeze(states) as ModuleStates<K>;
}

/** «A», «A» y «B», «A», «B» y «C» (comillas angulares incluidas). */
function quotedList(names: readonly string[]): string {
  const items = names.map((name) => `«${name}»`);
  if (items.length <= 1) {
    return items.join('');
  }
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

export type ToggleErrorCode =
  | 'MODULE_UNKNOWN'
  | 'MODULE_CORE'
  | 'MODULE_NOT_AVAILABLE'
  | 'MODULE_DEPENDENCY_INACTIVE'
  | 'MODULE_DEPENDENTS_ACTIVE';

export type ToggleValidation =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly code: ToggleErrorCode;
      /** Mensaje en español, listo para mostrar a quien administra. */
      readonly message: string;
      /** Claves de los módulos que bloquean el cambio (dependencias inactivas o dependientes activos). */
      readonly related: readonly string[];
    };

const OK: ToggleValidation = Object.freeze({ ok: true });

/**
 * ¿Se puede llevar `key` al estado `enabled` dado el estado actual de todos los módulos?
 *
 *   - Núcleo: no se desactiva (activarlo no cambia nada).
 *   - Activar: exige que el módulo esté disponible y que todas sus dependencias estén activas.
 *   - Desactivar: exige que ningún módulo ACTIVO dependa de él.
 *
 * No decide si el cambio es un no-op: pedir el estado en el que ya está es válido.
 */
export function validateToggle<K extends string>(
  catalog: ModuleCatalog<K>,
  states: ModuleStates<K>,
  key: string,
  enabled: boolean,
): ToggleValidation {
  const definition = findModule(catalog, key);
  if (definition === undefined) {
    return {
      ok: false,
      code: 'MODULE_UNKNOWN',
      message: `El módulo «${key}» no existe.`,
      related: [],
    };
  }

  if (!enabled) {
    if (definition.core) {
      return {
        ok: false,
        code: 'MODULE_CORE',
        message: `No se puede desactivar «${definition.name}» porque es un módulo núcleo y siempre debe estar activo.`,
        related: [],
      };
    }
    const active = dependentsOf(catalog, key).filter((dependent) => states[dependent.key].enabled);
    if (active.length > 0) {
      return {
        ok: false,
        code: 'MODULE_DEPENDENTS_ACTIVE',
        message: `No se puede desactivar «${definition.name}» porque ${quotedList(
          active.map((dependent) => dependent.name),
        )} ${active.length === 1 ? 'depende' : 'dependen'} de él.`,
        related: active.map((dependent) => dependent.key),
      };
    }
    return OK;
  }

  if (definition.core) {
    return OK;
  }
  if (!states[definition.key].available) {
    return {
      ok: false,
      code: 'MODULE_NOT_AVAILABLE',
      message: definition.implemented
        ? `No se puede activar «${definition.name}» porque este despliegue no lo incluye.`
        : `No se puede activar «${definition.name}» porque todavía no está construido.`,
      related: [],
    };
  }
  const missing = definition.requires
    .map((dependency) => findModule(catalog, dependency))
    .filter(
      (dependency): dependency is ModuleDefinition<K> =>
        dependency !== undefined && !states[dependency.key].enabled,
    );
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'MODULE_DEPENDENCY_INACTIVE',
      message: `No se puede activar «${definition.name}» porque necesita que ${quotedList(
        missing.map((dependency) => dependency.name),
      )} ${missing.length === 1 ? 'esté activo' : 'estén activos'}.`,
      related: missing.map((dependency) => dependency.key),
    };
  }
  return OK;
}

export interface ToggleCapability {
  readonly allowed: boolean;
  /** Por qué no se puede (o por qué no aplica); `null` cuando se puede. */
  readonly reason: string | null;
}

export interface ModuleDescription<K extends string = string> {
  readonly id: string;
  readonly key: K;
  readonly name: string;
  readonly core: boolean;
  readonly mvp: boolean;
  readonly enabled: boolean;
  readonly available: boolean;
  readonly requires: readonly K[];
  /** Módulos que dependen directamente de este (estén activos o no). */
  readonly requiredBy: readonly K[];
  readonly canEnable: ToggleCapability;
  readonly canDisable: ToggleCapability;
}

/**
 * Vista completa del estado de los módulos de un centro, con lo que la interfaz necesita para
 * ofrecer (o no) activar y desactivar. `canEnable` solo aplica a un módulo inactivo y
 * `canDisable` solo a uno activo; en el otro caso `allowed` es falso y `reason` lo explica.
 */
export function describeModules<K extends string>(
  catalog: ModuleCatalog<K>,
  states: ModuleStates<K>,
): ModuleDescription<K>[] {
  return catalog.map((definition) => {
    const state = states[definition.key];
    let canEnable: ToggleCapability;
    let canDisable: ToggleCapability;
    if (state.enabled) {
      canEnable = { allowed: false, reason: 'Ya está activo.' };
      const verdict = validateToggle(catalog, states, definition.key, false);
      canDisable = verdict.ok
        ? { allowed: true, reason: null }
        : { allowed: false, reason: verdict.message };
    } else {
      canDisable = { allowed: false, reason: 'Ya está inactivo.' };
      const verdict = validateToggle(catalog, states, definition.key, true);
      canEnable = verdict.ok
        ? { allowed: true, reason: null }
        : { allowed: false, reason: verdict.message };
    }
    return {
      id: definition.id,
      key: definition.key,
      name: definition.name,
      core: definition.core,
      mvp: definition.mvp,
      enabled: state.enabled,
      available: state.available,
      requires: definition.requires,
      requiredBy: dependentsOf(catalog, definition.key).map((dependent) => dependent.key),
      canEnable,
      canDisable,
    };
  });
}
