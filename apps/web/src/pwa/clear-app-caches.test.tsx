import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeCacheStorage } from '../test/cache-storage';
import { clearAppCaches, registerSignOutCleaner } from './clear-app-caches';
import { RUNTIME_CACHE_NAME, SHELL_CACHE_NAME } from './sw-policy';

const storage = new FakeCacheStorage();

beforeEach(() => {
  storage.reset();
  vi.stubGlobal('caches', storage);
  // Los fallos esperados se registran con console.error: aquí se silencian y se comprueban.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const isApiUrl = (url: string): boolean => /\/api(\/|$)/i.test(new URL(url, 'http://localhost').pathname);

describe('clearAppCaches: cachés', () => {
  it('borra todas las cachés de datos y deja solo el cascarón público, sin ninguna dirección de la API', async () => {
    storage.seed(SHELL_CACHE_NAME, ['/index.html', '/offline.html', '/assets/index-abc.js']);
    storage.seed(RUNTIME_CACHE_NAME, ['/api/me/modules', '/api/users']);
    storage.seed('bienestarpro-datos-v1', ['/api/learners/1/emergency-contacts']);
    storage.seed('api-cache', ['/api/auth/me']);
    storage.seed('workbox-runtime', ['/api/centers']);

    await clearAppCaches();

    expect(await storage.keys()).toEqual([SHELL_CACHE_NAME]);
    expect(storage.allUrls().filter(isApiUrl)).toEqual([]);
    expect(storage.allUrls()).toHaveLength(3);
  });

  it('borra cualquier caché que no sea del cascarón, se llame como se llame', async () => {
    storage.seed(SHELL_CACHE_NAME, ['/index.html']);
    for (const name of ['datos', 'DATOS', 'x', 'bienestarpro-shellfish', 'sin-prefijo-v9']) {
      storage.seed(name, ['/algo']);
    }

    await clearAppCaches();

    expect(await storage.keys()).toEqual([SHELL_CACHE_NAME]);
  });

  it('conserva el cascarón de otra versión que aún espera su limpieza al activarse el service worker', async () => {
    storage.seed('bienestarpro-shell-v0', ['/index.html']);
    storage.seed(SHELL_CACHE_NAME, ['/index.html']);
    storage.seed(RUNTIME_CACHE_NAME, ['/api/me/modules']);

    await clearAppCaches();

    expect(await storage.keys()).toEqual(['bienestarpro-shell-v0', SHELL_CACHE_NAME]);
  });

  it('sin cachés no hace nada y no falla', async () => {
    await expect(clearAppCaches()).resolves.toBeUndefined();
    expect(await storage.keys()).toEqual([]);
  });

  it('sin CacheStorage (HTTP sin cifrar, jsdom) termina sin error', async () => {
    vi.stubGlobal('caches', undefined);

    await expect(clearAppCaches()).resolves.toBeUndefined();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('un fallo al borrar una caché no impide borrar las demás ni hace fallar el cierre de sesión', async () => {
    storage.seed(SHELL_CACHE_NAME, ['/index.html']);
    storage.seed('datos-a', ['/api/a']);
    storage.seed('datos-b', ['/api/b']);
    storage.seed('datos-c', ['/api/c']);
    storage.failDelete.add('datos-b');

    await expect(clearAppCaches()).resolves.toBeUndefined();

    expect(await storage.keys()).toEqual([SHELL_CACHE_NAME, 'datos-b']);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it('si ni siquiera se pueden listar las cachés, el fallo se registra y no se lanza', async () => {
    vi.spyOn(storage, 'keys').mockRejectedValue(new Error('SecurityError'));

    await expect(clearAppCaches()).resolves.toBeUndefined();

    expect(console.error).toHaveBeenCalledTimes(1);
  });
});

describe('clearAppCaches: colas locales futuras', () => {
  it('ejecuta las limpiezas registradas junto con el borrado de cachés', async () => {
    storage.seed('datos', ['/api/x']);
    const clearQueue = vi.fn();
    const unregister = registerSignOutCleaner(clearQueue);

    await clearAppCaches();

    expect(clearQueue).toHaveBeenCalledTimes(1);
    expect(await storage.keys()).toEqual([]);
    unregister();
  });

  it('una limpieza retirada deja de ejecutarse', async () => {
    const clearQueue = vi.fn();
    const unregister = registerSignOutCleaner(clearQueue);
    unregister();

    await clearAppCaches();

    expect(clearQueue).not.toHaveBeenCalled();
  });

  it('espera a las limpiezas asíncronas (p. ej. vaciar IndexedDB) antes de terminar', async () => {
    let finished = false;
    const unregister = registerSignOutCleaner(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      finished = true;
    });

    await clearAppCaches();

    expect(finished).toBe(true);
    unregister();
  });

  it('una limpieza que falla no impide las demás ni el borrado de cachés, y se registra', async () => {
    storage.seed('datos', ['/api/x']);
    const failing = vi.fn(() => {
      throw new Error('IndexedDB bloqueada');
    });
    const healthy = vi.fn();
    const unregisterFailing = registerSignOutCleaner(failing);
    const unregisterHealthy = registerSignOutCleaner(healthy);

    await expect(clearAppCaches()).resolves.toBeUndefined();

    expect(failing).toHaveBeenCalledTimes(1);
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(await storage.keys()).toEqual([]);
    expect(console.error).toHaveBeenCalledTimes(1);
    unregisterFailing();
    unregisterHealthy();
  });
});
