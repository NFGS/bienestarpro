import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { resetSessionCircuit } from '../lib/api';
import { setAccessToken } from '../auth/token-store';
import { installApiMock } from '../test/api-mock';
import { FakeCacheStorage } from '../test/cache-storage';
import { myModules, sessionResponse, sessionUser } from '../test/fixtures';
import { registerSignOutCleaner } from './clear-app-caches';
import { RUNTIME_CACHE_NAME, SHELL_CACHE_NAME } from './sw-policy';

/**
 * ADR-0008 / RNF-12: al cerrar sesión (y al expirar) no queda ninguna caché de datos en el
 * dispositivo. Prueba de extremo a extremo de la interfaz: la aplicación real, un CacheStorage
 * simulado con datos de la API adentro y el botón «Cerrar sesión».
 */

const SESSION_KEY = 'bienestarpro.session';
const storage = new FakeCacheStorage();

beforeEach(() => {
  storage.reset();
  storage.seed(SHELL_CACHE_NAME, ['/index.html', '/offline.html', '/assets/index-abc.js']);
  // Lo que una versión futura con cachés de ejecución podría haber dejado: datos personales.
  storage.seed(RUNTIME_CACHE_NAME, ['/api/me/modules', '/api/users', '/api/learners/1/emergency-contacts']);
  storage.seed('datos-personales', ['/api/auth/me']);
  vi.stubGlobal('caches', storage);
});

afterEach(() => {
  cleanup();
  setAccessToken(null);
  resetSessionCircuit();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function startSession(role = 'coordinacion') {
  return sessionUser(role);
}

const apiEntries = (): string[] =>
  storage.allUrls().filter((url) => /\/api(\/|$)/.test(new URL(url, 'http://localhost').pathname));

describe('cierre de sesión y cachés', () => {
  it('al cerrar sesión no queda ninguna caché de datos: solo el cascarón público, sin una sola dirección de la API', async () => {
    const user = startSession();
    installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'POST /api/auth/logout': { status: 204 },
      'GET /api/me/modules': { json: myModules({ enabled: [] }) },
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));

    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeTruthy();
    await waitFor(async () => {
      expect(await storage.keys()).toEqual([SHELL_CACHE_NAME]);
    });
    expect(apiEntries()).toEqual([]);
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('al expirar la sesión (la API responde 401) también se borran las cachés de datos', async () => {
    startSession();
    installApiMock({
      'POST /api/auth/refresh': {
        status: 401,
        json: { code: 'session_expired', message: 'La sesión expiró.' },
      },
    });
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeTruthy();
    await waitFor(async () => {
      expect(await storage.keys()).toEqual([SHELL_CACHE_NAME]);
    });
    expect(apiEntries()).toEqual([]);
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('mientras la sesión sigue activa no se borra nada', async () => {
    const user = startSession();
    installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'GET /api/me/modules': { json: myModules({ enabled: [] }) },
    });
    render(<App />);
    await screen.findByRole('button', { name: 'Cerrar sesión' });

    expect(await storage.keys()).toHaveLength(3);
  });

  it('al terminar la sesión se ejecutan las limpiezas de colas locales registradas', async () => {
    const clearQueue = vi.fn();
    const unregister = registerSignOutCleaner(clearQueue);
    const user = startSession();
    installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'GET /api/me/modules': { json: myModules({ enabled: [] }) },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => expect(clearQueue).toHaveBeenCalledTimes(1));
    unregister();
  });
});
