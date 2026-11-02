/**
 * Adaptador entre el `Logger` de Nest y pino. Todo el código usa
 * `new Logger(Clase.name)` de `@nestjs/common`; en el arranque (main.ts) Nest delega
 * en esta clase, de modo que las líneas de la aplicación y las de Fastify comparten
 * formato JSON, redacción y el identificador de petición.
 */
import type { LoggerService } from '@nestjs/common';
import type { Logger } from 'pino';
import { currentRequestId } from './request-context';
import { sanitizeLogText } from './sanitize';

type PinoMethod = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace';

interface ParsedParams {
  context?: string;
  stack?: string;
  extra: unknown[];
}

/** Misma heurística que ConsoleLogger de Nest para distinguir una pila de un contexto. */
function looksLikeStack(value: string): boolean {
  return /^(.)+\n\s+at .+:\d+:\d+/.test(value);
}

/**
 * Convenciones de Nest: `log(mensaje, contexto)` y `error(mensaje, pila, contexto)`.
 * `new Logger('X')` agrega el contexto al final de los parámetros.
 */
function parseParams(level: PinoMethod, params: unknown[]): ParsedParams {
  const extra: unknown[] = [];
  let context: string | undefined;
  let stack: string | undefined;
  const list = [...params];

  if (level === 'error' || level === 'fatal') {
    if (list.length === 1 && typeof list[0] === 'string') {
      if (looksLikeStack(list[0])) {
        stack = list[0];
      } else {
        context = list[0];
      }
      list.length = 0;
    } else if (list.length >= 2) {
      const last = list.pop();
      if (typeof last === 'string') {
        context = last;
      } else if (last !== undefined) {
        extra.push(last);
      }
      const first = list.shift();
      if (typeof first === 'string') {
        stack = first;
      } else if (first !== undefined) {
        extra.push(first);
      }
    }
  } else if (typeof list[list.length - 1] === 'string') {
    context = list.pop() as string;
  }

  extra.push(...list.filter((item) => item !== undefined));
  return { context, stack, extra };
}

export class PinoNestLogger implements LoggerService {
  constructor(private readonly logger: Logger) {}

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.write('info', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.write('warn', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.write('debug', message, optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.write('trace', message, optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    this.write('fatal', message, optionalParams);
  }

  private write(level: PinoMethod, message: unknown, params: unknown[]): void {
    const { context, stack, extra } = parseParams(level, params);
    const fields: Record<string, unknown> = {};
    if (context !== undefined) {
      fields.context = context;
    }
    const reqId = currentRequestId();
    if (reqId !== undefined) {
      fields.reqId = reqId;
    }
    if (stack !== undefined) {
      fields.stack = sanitizeLogText(stack);
    }
    if (extra.length > 0) {
      fields.extra = extra;
    }

    if (message instanceof Error) {
      this.logger[level]({ ...fields, err: message }, message.message);
    } else if (typeof message === 'object' && message !== null) {
      this.logger[level]({ ...fields, data: message });
    } else {
      this.logger[level](fields, String(message));
    }
  }
}
