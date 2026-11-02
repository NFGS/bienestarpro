/**
 * Piezas HTTP compartidas por main.ts y por las pruebas que necesitan la misma
 * configuración: el adaptador de Fastify (proxy de confianza, límite de cuerpo,
 * identificador de petición, registrador pino) y los plugins de seguridad.
 */
import type { IncomingMessage } from 'node:http';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { Logger } from 'pino';
import type { HttpConfig } from '../config/http-config';
import {
  REQUEST_ID_HEADER,
  resolveRequestId,
  runWithRequestContext,
} from '../logging/request-context';
import { registerRateLimit } from './rate-limit';
import { registerSecurityHeaders } from './security-headers';

/**
 * Adaptador de Fastify con las opciones de red. `requestIdHeader: false` deja que
 * `genReqId` decida: conserva un `x-request-id` seguro o genera un UUID.
 */
export function createFastifyAdapter(
  config: Pick<HttpConfig, 'trustProxy' | 'bodyLimit'>,
  logger?: Logger,
): FastifyAdapter {
  return new FastifyAdapter({
    trustProxy: config.trustProxy,
    bodyLimit: config.bodyLimit,
    requestIdHeader: false,
    genReqId: (request: IncomingMessage) =>
      resolveRequestId(request.headers[REQUEST_ID_HEADER]),
    ...(logger ? { loggerInstance: logger } : {}),
  });
}

/** Devuelve el identificador en la respuesta y lo deja disponible para el `Logger` de Nest. */
export function registerRequestId(app: NestFastifyApplication): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (request, reply, done) => {
      void reply.header(REQUEST_ID_HEADER, request.id);
      runWithRequestContext({ reqId: request.id }, done);
    });
}

/**
 * Registra identificador de petición, cabeceras de seguridad y límites de uso. Debe
 * llamarse antes de `app.init()` / `app.listen()` (los plugins solo cubren las rutas
 * que se registran después).
 */
export async function configureHttp(
  app: NestFastifyApplication,
  config: Pick<HttpConfig, 'rateLimit' | 'hsts'>,
): Promise<void> {
  registerRequestId(app);
  await registerSecurityHeaders(app, { hsts: config.hsts });
  await registerRateLimit(app, config.rateLimit);
}
