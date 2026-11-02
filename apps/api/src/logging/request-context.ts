/**
 * Identificador de petición (x-request-id) y contexto asíncrono por petición.
 *
 * - Si el cliente (o el proxy) envía `x-request-id` con un formato seguro, se conserva;
 *   en otro caso se genera un UUID. Un valor largo o con caracteres raros se descarta
 *   para que nadie inyecte texto arbitrario en los registros.
 * - El identificador viaja en un AsyncLocalStorage para que el `Logger` de Nest lo
 *   agregue a cada línea emitida durante la petición, no solo a las de Fastify.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'x-request-id';

const SAFE_REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;

/** x-request-id recibido si es seguro; si no, un UUID nuevo. */
export function resolveRequestId(
  header: string | string[] | undefined,
): string {
  const candidate = Array.isArray(header) ? header[0] : header;
  return typeof candidate === 'string' && SAFE_REQUEST_ID.test(candidate)
    ? candidate
    : randomUUID();
}

export interface RequestContext {
  reqId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Ejecuta `fn` (y todo lo asíncrono que derive de ella) con el contexto de la petición. */
export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function currentRequestId(): string | undefined {
  return storage.getStore()?.reqId;
}
