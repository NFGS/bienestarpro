import { vi } from 'vitest';

/** Una llamada que hizo la aplicación al API simulado. */
export interface RecordedCall {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
}

/** Respuesta simulada. Sin `status` es 200; `networkError` hace fallar el propio `fetch`. */
export interface Reply {
  status?: number;
  json?: unknown;
  networkError?: boolean;
}

type Handler = Reply | ((call: RecordedCall, index: number) => Reply | Promise<Reply>);

/**
 * Rutas por «MÉTODO /ruta» (p. ej. `GET /api/me/modules`). Un arreglo responde en secuencia:
 * la 1.ª llamada con el 1.er elemento, la 2.ª con el 2.º… y la última se repite.
 */
export type Routes = Record<string, Handler | Handler[]>;

export interface ApiMock {
  calls: RecordedCall[];
  /** Llamadas hechas a una ruta («MÉTODO /ruta»). */
  callsTo: (route: string) => RecordedCall[];
}

function toResponse(reply: Reply) {
  const status = reply.status ?? 200;
  return { ok: status >= 200 && status < 300, status, json: async () => reply.json };
}

/**
 * Sustituye `fetch` por un API simulado que distingue método y ruta, registra cada llamada y
 * puede responder en secuencia o con una promesa que la prueba resuelve cuando quiere. Una
 * ruta sin definir responde 404, como las simulaciones de las demás pruebas de la web.
 */
export function installApiMock(routes: Routes): ApiMock {
  const calls: RecordedCall[] = [];
  const counters = new Map<string, number>();

  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      // La aplicación usa rutas relativas (`/api/...`): la base solo sirve para resolverlas.
      const path = new URL(url, 'http://localhost').pathname;
      const route = `${method} ${path}`;
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
      const headers = {
        ...((init?.headers as Record<string, string> | undefined) ?? {}),
      };
      const call: RecordedCall = { method, path, body, headers };
      calls.push(call);

      const entry = routes[route];
      if (entry === undefined) {
        return toResponse({ status: 404, json: { message: 'No encontrado' } });
      }
      const index = counters.get(route) ?? 0;
      counters.set(route, index + 1);
      const handler = Array.isArray(entry) ? entry[Math.min(index, entry.length - 1)]! : entry;
      const reply = typeof handler === 'function' ? await handler(call, index) : handler;
      if (reply.networkError) {
        throw new TypeError('Failed to fetch');
      }
      return toResponse(reply);
    }),
  );

  return {
    calls,
    callsTo: (route) => calls.filter((call) => `${call.method} ${call.path}` === route),
  };
}

/** Promesa que la prueba resuelve a mano (para ver el estado «cargando» o «guardando»). */
export function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
