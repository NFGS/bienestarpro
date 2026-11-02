import type {
  CenterModule,
  CenterModulesResponse,
  CenterRow,
  ModuleKey,
  MyModule,
  MyModulesResponse,
  SessionResponse,
  SessionUser,
} from '../lib/api';

interface CatalogEntry {
  id: string;
  key: ModuleKey;
  name: string;
  core: boolean;
  mvp: boolean;
  requires: ModuleKey[];
}

/** Copia de prueba del catálogo del servidor (ADR-0019): claves, nombres y dependencias. */
const CATALOG: readonly CatalogEntry[] = [
  { id: 'M4', key: 'administration', name: 'Administración', core: true, mvp: true, requires: [] },
  { id: 'M9', key: 'directory', name: 'Fichas por jornada', core: true, mvp: true, requires: ['administration'] },
  { id: 'M2', key: 'notifications', name: 'Notificaciones', core: true, mvp: true, requires: ['directory'] },
  { id: 'M10', key: 'emergency_contacts', name: 'Contactos de emergencia', core: false, mvp: true, requires: ['directory'] },
  { id: 'M6', key: 'publications', name: 'Noticias y campañas', core: false, mvp: true, requires: ['notifications', 'directory'] },
  { id: 'M7', key: 'surveys', name: 'Encuestas', core: false, mvp: true, requires: ['notifications', 'directory'] },
  { id: 'M8', key: 'meetings', name: 'Reuniones y agenda', core: false, mvp: true, requires: ['notifications', 'directory'] },
  { id: 'M5', key: 'reports', name: 'Informes', core: false, mvp: true, requires: ['directory'] },
  { id: 'M11', key: 'local_ai', name: 'IA Local', core: false, mvp: true, requires: ['administration'] },
  { id: 'M1', key: 'snacks', name: 'Servicio de alimentación (refrigerios)', core: false, mvp: false, requires: ['notifications', 'directory'] },
  { id: 'M3', key: 'equipment', name: 'Control de equipos portátiles (portería)', core: false, mvp: false, requires: ['directory'] },
];

/** Módulos que el despliegue de hoy no incluye (todavía no están construidos). */
export const NOT_BUILT: readonly ModuleKey[] = ['reports', 'local_ai', 'equipment'];

interface StateOptions {
  /** Módulos opcionales activos; el núcleo siempre lo está. */
  enabled?: readonly ModuleKey[];
  /** Módulos que el despliegue no incluye (por defecto, los que aún no existen). */
  unavailable?: readonly ModuleKey[];
}

export function nameOf(moduleKey: ModuleKey): string {
  return CATALOG.find((entry) => entry.key === moduleKey)!.name;
}

/** Respuesta de `GET /api/me/modules`. */
export function myModules(
  options: StateOptions & { centerId?: string | null } = {},
): MyModulesResponse {
  const unavailable = options.unavailable ?? NOT_BUILT;
  const enabled = options.enabled ?? [];
  const modules: MyModule[] = CATALOG.map((entry) => {
    const available = entry.core || !unavailable.includes(entry.key);
    return {
      id: entry.id,
      key: entry.key,
      name: entry.name,
      core: entry.core,
      available,
      enabled: entry.core || (available && enabled.includes(entry.key)),
    };
  });
  return { centerId: options.centerId === undefined ? 'c1' : options.centerId, modules };
}

/** Respuesta de `GET /api/centers/:id/modules`, con los permisos de cambio que calcula el servidor. */
export function centerModules(
  centerId: string,
  options: StateOptions & {
    /** Ajustes puntuales de un módulo (p. ej. un motivo de bloqueo). */
    overrides?: Partial<Record<ModuleKey, Partial<CenterModule>>>;
  } = {},
): CenterModulesResponse {
  const unavailable = options.unavailable ?? NOT_BUILT;
  const enabled = options.enabled ?? [];
  const modules: CenterModule[] = CATALOG.map((entry) => {
    const available = entry.core || !unavailable.includes(entry.key);
    const isEnabled = entry.core || (available && enabled.includes(entry.key));
    const base: CenterModule = {
      id: entry.id,
      key: entry.key,
      name: entry.name,
      core: entry.core,
      mvp: entry.mvp,
      enabled: isEnabled,
      available,
      requires: entry.requires,
      requiredBy: CATALOG.filter((other) => other.requires.includes(entry.key)).map(
        (other) => other.key,
      ),
      canEnable: isEnabled
        ? { allowed: false, reason: 'Ya está activo.' }
        : available
          ? { allowed: true, reason: null }
          : {
              allowed: false,
              reason: `No se puede activar «${entry.name}» porque este despliegue no lo incluye.`,
            },
      canDisable: !isEnabled
        ? { allowed: false, reason: 'Ya está inactivo.' }
        : entry.core
          ? {
              allowed: false,
              reason: `No se puede desactivar «${entry.name}» porque es un módulo núcleo y siempre debe estar activo.`,
            }
          : { allowed: true, reason: null },
    };
    return { ...base, ...options.overrides?.[entry.key] };
  });
  return { centerId, modules };
}

export const CCYT: CenterRow = {
  id: 'c1',
  name: 'Centro de Comercio y Turismo',
  region: 'Quindío',
  code: 'CCYT',
  createdAt: '2026-10-01T00:00:00.000Z',
};

export const AGRO: CenterRow = {
  id: 'c2',
  name: 'Centro Agroindustrial',
  region: 'Quindío',
  code: null,
  createdAt: '2026-10-02T00:00:00.000Z',
};

export function sessionUser(role: string, centerId: string | null = 'c1'): SessionUser {
  return {
    id: `u-${role}`,
    name: `Usuario ${role}`,
    email: `${role}@bienestarpro.local`,
    role,
    centerId,
  };
}

/** Respuesta de `POST /api/auth/refresh` (y de login) para las pruebas de la aplicación. */
export function sessionResponse(
  user: SessionUser,
  options: Partial<Omit<SessionResponse, 'user'>> = {},
): SessionResponse {
  return {
    accessToken: 'tok',
    expiresIn: 900,
    user,
    totpEnrollmentRequired: false,
    mustChangePassword: false,
    sharedDevice: false,
    idleTimeoutSeconds: null,
    ...options,
  };
}
