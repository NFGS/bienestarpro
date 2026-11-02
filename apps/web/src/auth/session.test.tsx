import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adoptSession,
  endSession,
  restoreSession,
} from './session';
import { getAccessToken, setAccessToken } from './token-store';
import { onSessionExpired } from './session-events';
import { listUsers, login, refreshSession, resetSessionCircuit } from '../lib/api';
import { deferred, installApiMock } from '../test/api-mock';
import type { Reply } from '../test/api-mock';
import { sessionResponse, sessionUser } from '../test/fixtures';

const USER = sessionUser('coordinacion');

afterEach(() => {
  setAccessToken(null);
  resetSessionCircuit();
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sesión web (ADR-0021)', () => {
  it('el token de acceso vive solo en memoria: no se escribe en sessionStorage ni localStorage', () => {
    adoptSession(sessionResponse(USER));

    expect(getAccessToken()).toBe('tok');
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.getItem('bienestarpro.session')).toBeNull();
  });

  it('restaura la sesión al abrir con la cookie de renovación', async () => {
    const mock = installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(USER) },
    });

    const session = await restoreSession();

    expect(session?.user.id).toBe(USER.id);
    expect(getAccessToken()).toBe('tok');
    expect(mock.callsTo('POST /api/auth/refresh')).toHaveLength(1);
  });

  it('varias llamadas con 401 comparten una sola renovación y reintentan una vez', async () => {
    adoptSession(sessionResponse(USER, { accessToken: 'viejo' }));
    const pending = deferred<Reply>();
    const mock = installApiMock({
      'POST /api/auth/refresh': () => pending.promise,
      'GET /api/users': [
        { status: 401, json: { message: 'Token vencido' } },
        { status: 401, json: { message: 'Token vencido' } },
        { json: [] },
        { json: [] },
      ],
    });

    const first = listUsers('viejo');
    const second = listUsers('viejo');

    pending.resolve({
      json: sessionResponse(USER, { accessToken: 'nuevo' }),
    });

    await expect(Promise.all([first, second])).resolves.toEqual([[], []]);
    expect(mock.callsTo('POST /api/auth/refresh')).toHaveLength(1);
    expect(mock.callsTo('GET /api/users')).toHaveLength(4);
    expect(getAccessToken()).toBe('nuevo');
  });

  it('el token de memoria manda sobre el que traiga la página', async () => {
    adoptSession(sessionResponse(USER, { accessToken: 'vigente' }));
    const mock = installApiMock({ 'GET /api/users': { json: [] } });

    await listUsers('desactualizado');

    expect(mock.callsTo('GET /api/users')[0]!.headers.Authorization).toBe(
      'Bearer vigente',
    );
  });

  it('si la renovación responde 401 avisa una sola vez y no vuelve a intentar', async () => {
    adoptSession(sessionResponse(USER, { accessToken: 'viejo' }));
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);
    const mock = installApiMock({
      'POST /api/auth/refresh': {
        status: 401,
        json: { code: 'session_expired', message: 'Tu sesión venció.' },
      },
      'GET /api/users': { status: 401, json: { message: 'Token vencido' } },
    });

    await expect(listUsers('viejo')).rejects.toThrow();
    expect(expired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();

    await expect(refreshSession()).rejects.toThrow();
    expect(expired).toHaveBeenCalledTimes(1);
    expect(mock.callsTo('POST /api/auth/refresh')).toHaveLength(1);
    unsubscribe();
  });

  it('un 401 del ingreso no dispara una renovación', async () => {
    const mock = installApiMock({
      'POST /api/auth/login': {
        status: 401,
        json: { message: 'Credenciales inválidas' },
      },
    });

    await expect(login('demo', 'Clave1234*')).rejects.toThrow(
      'Credenciales inválidas',
    );
    expect(mock.callsTo('POST /api/auth/refresh')).toHaveLength(0);
  });

  it('tras renovar solo reintenta una vez: si el reintento vuelve a 401, cierra la sesión', async () => {
    adoptSession(sessionResponse(USER, { accessToken: 'viejo' }));
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);
    const mock = installApiMock({
      'POST /api/auth/refresh': {
        json: sessionResponse(USER, { accessToken: 'nuevo' }),
      },
      'GET /api/users': [
        { status: 401, json: { message: 'Token vencido' } },
        { status: 401, json: { message: 'Token inválido' } },
      ],
    });

    await expect(listUsers('viejo')).rejects.toThrow();
    expect(mock.callsTo('GET /api/users')).toHaveLength(2);
    expect(mock.callsTo('POST /api/auth/refresh')).toHaveLength(1);
    expect(expired).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('el cierre de sesión revoca la cookie sin cuerpo ni Content-Type y limpia el token', async () => {
    adoptSession(sessionResponse(USER));
    const mock = installApiMock({
      'POST /api/auth/logout': { status: 204 },
    });

    await endSession();

    const call = mock.callsTo('POST /api/auth/logout')[0]!;
    expect(call.body).toBeUndefined();
    expect(call.headers['Content-Type']).toBeUndefined();
    expect(getAccessToken()).toBeNull();
  });
});
