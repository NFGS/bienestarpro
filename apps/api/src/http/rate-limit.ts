/**
 * Límites de uso por IP (SEG-10, L3) con @fastify/rate-limit.
 *
 * Cuatro grupos independientes, cada uno con su propio contador por IP:
 *   - `login`  : POST /api/auth/login (cada intento cuesta una verificación Argon2 de 64 MiB).
 *   - `session`: POST /api/auth/refresh, /api/auth/logout y /api/auth/change-password (ADR-0021).
 *                Mismo límite estricto que el ingreso, con contador propio: renovar la sesión no
 *                gasta los intentos de ingreso de quienes comparten la conexión del centro.
 *   - `public` : /api/public/* (sin sesión; el token del enlace es la única barrera).
 *   - `global` : todo lo demás.
 * Se clasifica por el PATRÓN de la ruta que Fastify resolvió, no por la URL cruda: una
 * ruta inexistente o con otra mayúscula/barra cae en `global` y nunca llega a un
 * controlador. El contador vive en Redis si hay REDIS_URL (varias instancias) o en
 * memoria si no.
 */
import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import fastifyRateLimit, { normalizeIP } from '@fastify/rate-limit';
import type { FastifyRequest } from 'fastify';
import IORedis from 'ioredis';
import { formatWaitTime } from '../common/wait-time';
import type { RateLimitSettings } from '../config/http-config';

export type RateLimitBucket = 'login' | 'session' | 'public' | 'global';

export const LOGIN_ROUTE = '/api/auth/login';
/** Rutas de sesión del grupo estricto (ADR-0021): renovación, cierre y cambio de contraseña. */
export const SESSION_ROUTES: ReadonlySet<string> = new Set([
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/auth/change-password',
]);
export const PUBLIC_ROUTE_PREFIX = '/api/public/';

/** Espera máxima por la conexión a Redis al arrancar; después se continúa sin bloquear la API. */
const REDIS_READY_TIMEOUT_MS = 2_000;
const REDIS_NAMESPACE = 'bienestarpro:rate-limit:';

export function classifyRoute(
  method: string,
  routePattern: string | undefined,
): RateLimitBucket {
  if (method === 'POST' && routePattern === LOGIN_ROUTE) {
    return 'login';
  }
  if (method === 'POST' && routePattern !== undefined && SESSION_ROUTES.has(routePattern)) {
    return 'session';
  }
  if (routePattern?.startsWith(PUBLIC_ROUTE_PREFIX)) {
    return 'public';
  }
  return 'global';
}

function bucketOf(request: FastifyRequest): RateLimitBucket {
  return classifyRoute(request.method, request.routeOptions?.url);
}

/** Cuerpo y mensaje del 429, en español. Los datos de espera salen del almacén de contadores. */
export function buildRateLimitError(
  bucket: RateLimitBucket,
  retryAfterSeconds: number,
): HttpException {
  const wait = formatWaitTime(retryAfterSeconds);
  const message =
    bucket === 'login'
      ? `Hiciste demasiados intentos de ingreso desde esta conexión. Espera ${wait} e inténtalo de nuevo.`
      : bucket === 'session'
        ? `Hiciste demasiadas solicitudes de sesión desde esta conexión. Espera ${wait} e inténtalo de nuevo.`
        : `Hiciste demasiadas solicitudes desde esta conexión. Espera ${wait} e inténtalo de nuevo.`;
  return new HttpException(
    {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      error: 'Too Many Requests',
      code: 'rate_limited',
      message,
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

/**
 * Conexión propia para el limitador, con fallo rápido (recomendación del plugin). Si Redis
 * cae, el limitador deja pasar las peticiones (`skipOnError`) y lo avisa una sola vez: la
 * API sigue disponible y el bloqueo por cuenta de /auth/login sigue activo.
 */
async function connectRedis(url: string, logger: Logger): Promise<IORedis> {
  const client = new IORedis(url, {
    connectTimeout: 500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  let degraded = false;
  client.on('error', (error: Error) => {
    if (!degraded) {
      degraded = true;
      logger.warn(
        `Redis del limitador de uso no responde (${error.message}); mientras tanto no se limitan las peticiones.`,
      );
    }
  });
  client.on('ready', () => {
    if (degraded) {
      degraded = false;
      logger.log('Redis del limitador de uso recuperado.');
    }
  });
  await new Promise<void>((resolve) => {
    if (client.status === 'ready') {
      resolve();
      return;
    }
    const finish = (): void => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, REDIS_READY_TIMEOUT_MS);
    // Listo, o el primer error de conexión: en ambos casos no hay nada más que esperar.
    client.once('ready', finish);
    client.once('error', finish);
  });
  return client;
}

/**
 * Registra el limitador. Debe llamarse ANTES de `app.init()` / `app.listen()`: el plugin
 * solo cubre las rutas que se registran después de él.
 */
export async function registerRateLimit(
  app: NestFastifyApplication,
  settings: RateLimitSettings,
): Promise<void> {
  const logger = new Logger('RateLimit');
  if (!settings.enabled) {
    logger.warn('Limitador de uso DESACTIVADO (RATE_LIMIT_ENABLED=false).');
    return;
  }

  const limits: Record<RateLimitBucket, number> = {
    global: settings.max,
    login: settings.loginMax,
    session: settings.loginMax,
    public: settings.publicMax,
  };

  let redis: IORedis | undefined;
  if (settings.redisUrl) {
    redis = await connectRedis(settings.redisUrl, logger);
    const client = redis;
    app
      .getHttpAdapter()
      .getInstance()
      .addHook('onClose', async () => {
        await client.quit().catch(() => client.disconnect());
      });
  }

  await app.register(fastifyRateLimit, {
    global: true,
    max: (request: FastifyRequest) => limits[bucketOf(request)],
    timeWindow: settings.windowSeconds * 1000,
    keyGenerator: (request: FastifyRequest) =>
      `${bucketOf(request)}:${normalizeIP(request.ip)}`,
    errorResponseBuilder: (request, context) =>
      buildRateLimitError(bucketOf(request), Math.ceil(context.ttl / 1000)),
    skipOnError: true,
    ...(redis ? { redis, nameSpace: REDIS_NAMESPACE } : {}),
  });
  logger.log(
    `Límites por IP y ${settings.windowSeconds} s: general ${settings.max}, ingreso ${settings.loginMax}, sesión ${settings.loginMax}, públicos ${settings.publicMax} (almacén: ${redis ? 'Redis' : 'memoria'}).`,
  );
}
