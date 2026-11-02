/**
 * Reglas de red y de caché de la PWA (ADR-0008, RNF-12).
 *
 * Las usan el service worker (`sw.ts`) y la página (`clear-app-caches.ts`), por eso viven en
 * código puro, sin acceso a APIs del navegador, y se prueban sin navegador.
 *
 * Política en una frase: lo único que se guarda en caché es el cascarón (recursos públicos con
 * hash, `index.html` y `offline.html`). Ningún dato de la API se guarda jamás.
 */

/** Todas las cachés de la aplicación empiezan con este prefijo. */
export const CACHE_PREFIX = 'bienestarpro';

/**
 * Versión del esquema de cachés. Súbela si cambia la estructura de lo que se guarda: al activarse
 * el service worker nuevo se borran las cachés de otra versión.
 */
export const CACHE_VERSION = 'v1';

/**
 * Caché del cascarón (la «precaché» de Workbox): solo recursos públicos de la compilación, iguales
 * para todas las personas. Es la única que sobrevive al cierre de sesión, porque sin ella la
 * aplicación no abriría sin conexión (RNF-02) y no contiene datos de nadie.
 */
export const SHELL_CACHE_NAME = `${CACHE_PREFIX}-shell-${CACHE_VERSION}`;

/** Caché de ejecución. Hoy ninguna regla escribe en ella; se reserva el nombre. */
export const RUNTIME_CACHE_NAME = `${CACHE_PREFIX}-runtime-${CACHE_VERSION}`;

/** Página que se sirve para toda navegación de la aplicación (SPA). */
export const APP_SHELL_URL = '/index.html';

/** Página en español que se muestra si una navegación falla sin conexión. */
export const OFFLINE_URL = '/offline.html';

/** Mensaje que la página envía al service worker en espera para que tome el control. */
export const SKIP_WAITING_MESSAGE = 'SKIP_WAITING';

/**
 * Normaliza una ruta antes de decidir si es de la API: decodifica el porcentaje, pasa a
 * minúsculas y colapsa barras repetidas, para que `/%61pi/…`, `/API/…` o `//api/…` no esquiven la
 * regla si un proxy los reenvía a la API.
 */
function normalizePath(pathname: string): string {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // Secuencia % inválida: se evalúa tal cual.
  }
  return path.toLowerCase().replace(/\/{2,}/g, '/');
}

/** `true` si la ruta pertenece a la API (`/api` o cualquier cosa debajo de `/api/`). */
export function isApiPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return path === '/api' || path.startsWith('/api/');
}

/** `true` si la petición lleva credenciales de sesión (cabecera `Authorization`). */
export function hasAuthorization(request: Pick<Request, 'headers'>): boolean {
  return request.headers.has('Authorization');
}

/**
 * Peticiones que SOLO van a la red y jamás pasan por una caché: la API y todo lo que lleve
 * `Authorization`, sea cual sea su dirección u origen.
 */
export function isNetworkOnlyRequest(
  url: Pick<URL, 'pathname'>,
  request: Pick<Request, 'headers'>,
): boolean {
  return isApiPath(url.pathname) || hasAuthorization(request);
}

/** Último segmento con extensión (`/sw.js`, `/foto.png`): parece un archivo, no una ruta de la SPA. */
const LOOKS_LIKE_FILE = /\/[^/?]+\.[^/?]+$/;

/**
 * `true` si la petición debe recibir `index.html` como respuesta (rutas de la SPA). Solo
 * navegaciones; nunca la API ni direcciones que parecen archivos (no se les puede servir HTML
 * en lugar de su contenido).
 */
export function isNavigationFallbackAllowed(
  url: Pick<URL, 'pathname'>,
  request: Pick<Request, 'mode'>,
): boolean {
  return (
    request.mode === 'navigate' &&
    !isApiPath(url.pathname) &&
    !LOOKS_LIKE_FILE.test(url.pathname)
  );
}

/**
 * Cachés propias de una versión anterior: llevan el prefijo de la aplicación pero no son las
 * vigentes. El service worker nuevo las borra al activarse.
 */
export function isStaleAppCache(name: string): boolean {
  return (
    name.startsWith(`${CACHE_PREFIX}-`) &&
    name !== SHELL_CACHE_NAME &&
    name !== RUNTIME_CACHE_NAME
  );
}

/** `true` si es la caché del cascarón de cualquier versión (la actual o la que está por irse). */
export function isShellCache(name: string): boolean {
  return name.startsWith(`${CACHE_PREFIX}-shell-`);
}

/**
 * Cachés que se borran al cerrar sesión (o al expirar): todas menos las del cascarón. No importa
 * cómo se llamen, para que una caché futura con un nombre distinto tampoco sobreviva.
 */
export function isCacheToClearOnSignOut(name: string): boolean {
  return !isShellCache(name);
}
