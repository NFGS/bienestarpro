import { describe, expect, it } from 'vitest';
import {
  APP_SHELL_URL,
  CACHE_PREFIX,
  OFFLINE_URL,
  RUNTIME_CACHE_NAME,
  SHELL_CACHE_NAME,
  hasAuthorization,
  isApiPath,
  isCacheToClearOnSignOut,
  isNavigationFallbackAllowed,
  isNetworkOnlyRequest,
  isShellCache,
  isStaleAppCache,
} from './sw-policy';

const NAVIGATE = { mode: 'navigate' } as const;
const NO_AUTH = { headers: new Headers() };
const WITH_AUTH = { headers: new Headers({ Authorization: 'Bearer token-de-prueba' }) };

/** URL del mismo origen. Se concatena (no se resuelve) para conservar rutas como `//api/x`. */
function url(pathname: string): Pick<URL, 'pathname'> {
  return new URL(`http://localhost:3000${pathname}`);
}

describe('reglas de red del service worker: qué es de la API', () => {
  it.each([
    '/api',
    '/api/',
    '/api/auth/me',
    '/api/me/modules',
    '/api/users/1/emergency-contacts',
    '/API/auth/me',
    '/Api/centers',
    '//api/centers',
    '/%61pi/auth/me',
    '/api%2Fcenters',
  ])('%s es de la API', (path) => {
    expect(isApiPath(url(path).pathname)).toBe(true);
  });

  it.each([
    '/',
    '/index.html',
    '/apix',
    '/apiary/x',
    '/apis',
    '/application',
    '/assets/api.js',
    '/static/api/x',
    '/groups/api',
  ])('%s no es de la API', (path) => {
    expect(isApiPath(url(path).pathname)).toBe(false);
  });

  it('una secuencia % inválida no rompe la comprobación', () => {
    expect(isApiPath('/api/%E0%A4%A')).toBe(true);
    expect(isApiPath('/otra/%E0%A4%A')).toBe(false);
  });
});

describe('reglas de red del service worker: solo red', () => {
  it('toda petición con cabecera Authorization es solo red, sea cual sea su dirección u origen', () => {
    expect(hasAuthorization(WITH_AUTH)).toBe(true);
    expect(hasAuthorization(NO_AUTH)).toBe(false);
    for (const path of ['/', '/assets/index-abc.js', '/groups/3', '/api/me/modules', '/otra.png']) {
      expect(isNetworkOnlyRequest(url(path), WITH_AUTH), path).toBe(true);
    }
    expect(isNetworkOnlyRequest(new URL('https://otro.example/foto.png'), WITH_AUTH)).toBe(true);
  });

  it('la API es solo red aunque la petición no lleve Authorization', () => {
    expect(isNetworkOnlyRequest(url('/api/auth/login'), NO_AUTH)).toBe(true);
    expect(isNetworkOnlyRequest(new URL('http://localhost:3001/api/auth/me'), NO_AUTH)).toBe(true);
  });

  it('los recursos públicos sin credenciales no entran en la regla', () => {
    expect(isNetworkOnlyRequest(url('/assets/index-abc.js'), NO_AUTH)).toBe(false);
    expect(isNetworkOnlyRequest(url('/'), NO_AUTH)).toBe(false);
  });
});

describe('reglas de navegación de la SPA', () => {
  it.each(['/', '/groups', '/groups/7/learners', '/centros'])(
    'una navegación a %s recibe index.html',
    (path) => {
      expect(isNavigationFallbackAllowed(url(path), NAVIGATE)).toBe(true);
    },
  );

  it.each(['/api', '/api/', '/api/auth/me', '/API/me/modules', '/%61pi/auth/me'])(
    'una navegación a %s NUNCA recibe index.html',
    (path) => {
      expect(isNavigationFallbackAllowed(url(path), NAVIGATE)).toBe(false);
    },
  );

  it.each(['/sw.js', '/manifest.webmanifest', '/robots.txt', '/assets/index-abc.js', '/icons/icon-192.png'])(
    'una navegación a %s, que parece un archivo, no recibe index.html',
    (path) => {
      expect(isNavigationFallbackAllowed(url(path), NAVIGATE)).toBe(false);
    },
  );

  it.each(['cors', 'no-cors', 'same-origin'] as const)(
    'solo las navegaciones reciben el cascarón: una petición de modo %s no',
    (mode) => {
      expect(isNavigationFallbackAllowed(url('/groups'), { mode })).toBe(false);
    },
  );
});

describe('nombres de caché', () => {
  it('están versionados y llevan el prefijo de la aplicación', () => {
    expect(SHELL_CACHE_NAME).toBe('bienestarpro-shell-v1');
    expect(RUNTIME_CACHE_NAME).toBe('bienestarpro-runtime-v1');
    expect(SHELL_CACHE_NAME.startsWith(`${CACHE_PREFIX}-`)).toBe(true);
    expect(APP_SHELL_URL).toBe('/index.html');
    expect(OFFLINE_URL).toBe('/offline.html');
  });

  it('al activar se consideran viejas las cachés propias de otra versión, y solo ellas', () => {
    expect(isStaleAppCache('bienestarpro-shell-v0')).toBe(true);
    expect(isStaleAppCache('bienestarpro-runtime-v0')).toBe(true);
    expect(isStaleAppCache('bienestarpro-datos-v1')).toBe(true);
    expect(isStaleAppCache(SHELL_CACHE_NAME)).toBe(false);
    expect(isStaleAppCache(RUNTIME_CACHE_NAME)).toBe(false);
    // Cachés de otras aplicaciones del mismo origen: no se tocan.
    expect(isStaleAppCache('workbox-precache-v2-http://localhost/')).toBe(false);
    expect(isStaleAppCache('otra-app-v3')).toBe(false);
  });

  it('al cerrar sesión se borra todo menos el cascarón (de cualquier versión), sin importar el nombre', () => {
    expect(isShellCache(SHELL_CACHE_NAME)).toBe(true);
    expect(isShellCache('bienestarpro-shell-v0')).toBe(true);
    expect(isCacheToClearOnSignOut(SHELL_CACHE_NAME)).toBe(false);
    expect(isCacheToClearOnSignOut('bienestarpro-shell-v2')).toBe(false);

    for (const name of [
      RUNTIME_CACHE_NAME,
      'bienestarpro-datos-v1',
      'api-cache',
      'workbox-runtime',
      'cualquier-nombre',
      'bienestarpro-shellfish',
    ]) {
      expect(isCacheToClearOnSignOut(name), name).toBe(true);
    }
  });
});
