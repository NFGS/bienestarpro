/**
 * Cabeceras de seguridad para una API JSON (SEG-11) con @fastify/helmet.
 *
 * - CSP `default-src 'none'`: ninguna respuesta de la API carga ni incrusta nada.
 * - `X-Frame-Options: DENY` y `frame-ancestors 'none'`: no se muestra dentro de marcos.
 * - `Referrer-Policy: no-referrer`.
 * - HSTS solo con NODE_ENV=production: en desarrollo la API se sirve por HTTP y un HSTS
 *   enviado desde `localhost` quedaría guardado en el navegador del desarrollador.
 * Las demás cabeceras (nosniff, COOP/CORP same-origin, etc.) son las de helmet. El
 * `fetch` con CORS de la interfaz no se ve afectado por CORP.
 */
import fastifyHelmet from '@fastify/helmet';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

/** Un año; incluye subdominios. Sin `preload`: inscribir el dominio es decisión de quien lo opera. */
const HSTS_MAX_AGE_SECONDS = 31_536_000;

export interface SecurityHeadersOptions {
  /** Enviar Strict-Transport-Security (solo producción). */
  hsts: boolean;
}

export async function registerSecurityHeaders(
  app: NestFastifyApplication,
  options: SecurityHeadersOptions,
): Promise<void> {
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    xFrameOptions: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
    strictTransportSecurity: options.hsts
      ? { maxAge: HSTS_MAX_AGE_SECONDS, includeSubDomains: true }
      : false,
  });
}
