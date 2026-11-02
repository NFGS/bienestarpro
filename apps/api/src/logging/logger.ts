/**
 * Registro de eventos estructurado (SEG-18, L6): pino con salida JSON, redacción de
 * credenciales y serialización segura de errores. Una sola instancia raíz alimenta
 * a Fastify (`loggerInstance`) y al `Logger` de Nest (ver nest-logger.ts).
 */
import { hostname } from 'node:os';
import pino from 'pino';
import type { DestinationStream, Logger, LoggerOptions } from 'pino';
import type { EnvSource } from '../config/env.validation';
import { DEFAULT_LOG_LEVEL, isLogLevel } from './log-levels';
import type { LogLevel } from './log-levels';
import { sanitizeLogText, serializeError, stripQuery } from './sanitize';

/** Texto que sustituye a los valores redactados. */
export const LOG_CENSOR = '[REDACTED]';

/** Campos que nunca deben aparecer en un registro, a cualquier profundidad razonable. */
const SENSITIVE_FIELDS = [
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'totpSecret',
  'totpCode',
  'authorization',
  'cookie',
] as const;

/** `campo`, `*.campo`, `*.*.campo`, `*.*.*.campo`: hasta cuatro niveles de anidamiento. */
function fieldPaths(field: string): string[] {
  return [field, `*.${field}`, `*.*.${field}`, `*.*.*.${field}`];
}

/**
 * Rutas de redacción de pino. `authorization` y `cookie` se cubren como cabecera
 * (`req.headers.*`, `headers.*`, `*.headers.*`) y como campo suelto; `set-cookie` de la
 * respuesta lleva guion y se escribe entre corchetes.
 */
export const REDACT_PATHS: readonly string[] = [
  ...SENSITIVE_FIELDS.flatMap(fieldPaths),
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'headers["set-cookie"]',
  '*.headers.authorization',
  '*.headers.cookie',
  '*.headers["set-cookie"]',
];

export function resolveLogLevel(env: EnvSource): LogLevel {
  const raw = (env.LOG_LEVEL ?? '').trim().toLowerCase();
  return isLogLevel(raw) ? raw : DEFAULT_LOG_LEVEL;
}

interface SerializableRequest {
  method?: string;
  url?: string;
  ip?: string;
}

interface SerializableReply {
  statusCode?: number;
}

/**
 * Opciones de pino. Sin cabeceras en `req` (las serializa a mano), sin la cadena de
 * consulta de la URL y con `err` en lista blanca.
 */
export function buildLoggerOptions(env: EnvSource): LoggerOptions {
  return {
    level: resolveLogLevel(env),
    base: { service: 'bienestarpro-api', pid: process.pid, hostname: hostname() },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level: (label) => ({ level: label }),
    },
    redact: { paths: [...REDACT_PATHS], censor: LOG_CENSOR },
    serializers: {
      err: (error: unknown) => serializeError(error),
      req: (request: SerializableRequest) => ({
        method: request.method,
        url: stripQuery(request.url ?? ''),
        remoteAddress: request.ip,
      }),
      res: (reply: SerializableReply) => ({ statusCode: reply.statusCode }),
    },
    hooks: {
      // El mensaje de un error de drizzle trae los valores de la consulta (`params: ...`).
      // Fastify llama a `log.error({ err }, err.message)`: el mensaje se limpia aquí.
      logMethod(args, method) {
        const list = [...(args as unknown[])];
        if (list[0] instanceof Error) {
          const error = list[0];
          const message = typeof list[1] === 'string' ? list[1] : error.message;
          return method.apply(this, [{ err: error }, sanitizeLogText(message)] as never);
        }
        const messageIndex = typeof list[0] === 'string' ? 0 : 1;
        const message = list[messageIndex];
        if (typeof message === 'string') {
          list[messageIndex] = sanitizeLogText(message);
        }
        return method.apply(this, list as never);
      },
    },
  };
}

/** Crea un registrador nuevo. `destination` permite capturar la salida en pruebas. */
export function createRootLogger(
  env: EnvSource = process.env,
  destination?: DestinationStream,
): Logger {
  const options = buildLoggerOptions(env);
  return destination ? pino(options, destination) : pino(options);
}

let rootLogger: Logger | undefined;

/**
 * Registrador raíz del proceso, creado la primera vez que se pide (después de que
 * `config/env.ts` haya cargado el archivo de entorno).
 */
export function getRootLogger(): Logger {
  rootLogger ??= createRootLogger(process.env);
  return rootLogger;
}
