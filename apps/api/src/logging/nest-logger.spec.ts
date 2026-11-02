import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { createRootLogger } from './logger';
import { PinoNestLogger } from './nest-logger';
import { runWithRequestContext } from './request-context';

function setup() {
  const lines: string[] = [];
  const pino = createRootLogger({ LOG_LEVEL: 'trace' }, { write: (line: string) => void lines.push(line) });
  const nest = new PinoNestLogger(pino);
  return { nest, lines, entries: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>) };
}

describe('PinoNestLogger', () => {
  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('log(mensaje, contexto) escribe nivel info con el contexto', () => {
    const { nest, entries } = setup();
    nest.log('Aplicación iniciada', 'NestFactory');
    expect(entries()[0]).toMatchObject({ level: 'info', msg: 'Aplicación iniciada', context: 'NestFactory' });
  });

  it('asigna el nivel de pino que corresponde a cada método', () => {
    const { nest, entries } = setup();
    nest.log('a');
    nest.error('b');
    nest.warn('c');
    nest.debug('d');
    nest.verbose('e');
    nest.fatal('f');
    expect(entries().map((entry) => entry.level)).toEqual(['info', 'error', 'warn', 'debug', 'trace', 'fatal']);
  });

  it('error(mensaje, pila, contexto) separa pila y contexto', () => {
    const { nest, entries } = setup();
    nest.error('Fallo', 'Error: Fallo\n    at f (/app/x.ts:1:1)', 'ExceptionsHandler');
    expect(entries()[0]).toMatchObject({
      level: 'error',
      msg: 'Fallo',
      context: 'ExceptionsHandler',
      stack: 'Error: Fallo\n    at f (/app/x.ts:1:1)',
    });
  });

  it('error(mensaje, undefined, contexto) —como lo envía new Logger(contexto)— conserva el contexto', () => {
    const { nest, entries } = setup();
    nest.error('Fallo', undefined, 'Servicio');
    const [entry] = entries();
    expect(entry.context).toBe('Servicio');
    expect(entry).not.toHaveProperty('stack');
  });

  it('error con un solo texto que parece pila lo trata como pila', () => {
    const { nest, entries } = setup();
    nest.error('Fallo', 'Error: Fallo\n    at f (/app/x.ts:1:1)');
    expect(entries()[0]).toHaveProperty('stack');
    expect(entries()[0]).not.toHaveProperty('context');
  });

  it('limpia los parámetros de consulta de drizzle en el mensaje y en la pila', () => {
    const { nest, lines } = setup();
    nest.error(
      'Failed query: select 1\nparams: ana@sena.edu.co',
      'Error: Failed query: select 1\nparams: ana@sena.edu.co\n    at f (/app/x.ts:1:1)',
      'ExceptionsHandler',
    );
    expect(lines.join('')).not.toContain('ana@sena.edu.co');
  });

  it('un Error como mensaje se serializa en la lista blanca', () => {
    const { nest, entries } = setup();
    nest.error(Object.assign(new Error('boom'), { params: ['secreto'] }), 'Ctx');
    const [entry] = entries();
    expect(entry.msg).toBe('boom');
    expect(entry.err).toMatchObject({ type: 'Error', message: 'boom' });
    expect(JSON.stringify(entry)).not.toContain('secreto');
  });

  it('un objeto como mensaje se guarda en data y se redacta', () => {
    const { nest, lines, entries } = setup();
    nest.log({ evento: 'alta', body: { password: 'ClaveObjeto123*', nombre: 'Ana' } }, 'Auditoría');
    expect(lines.join('')).not.toContain('ClaveObjeto123*');
    expect(entries()[0]).toMatchObject({ context: 'Auditoría', data: { evento: 'alta', body: { nombre: 'Ana' } } });
  });

  it('agrega el identificador de la petición en curso', () => {
    const { nest, entries } = setup();
    nest.log('fuera de petición', 'Ctx');
    runWithRequestContext({ reqId: 'req-dentro-0001' }, () => nest.log('dentro de petición', 'Ctx'));
    const [outside, inside] = entries();
    expect(outside).not.toHaveProperty('reqId');
    expect(inside.reqId).toBe('req-dentro-0001');
  });

  it('funciona como registrador estático de Nest (new Logger(contexto))', () => {
    const { nest, entries } = setup();
    Logger.overrideLogger(nest);
    const logger = new Logger('MiServicio');
    logger.log('desde el servicio');
    logger.warn('advertencia');
    logger.error('con error', 'pila-en-una-linea');
    const [log, warn, error] = entries();
    expect(log).toMatchObject({ level: 'info', context: 'MiServicio', msg: 'desde el servicio' });
    expect(warn).toMatchObject({ level: 'warn', context: 'MiServicio' });
    expect(error).toMatchObject({ level: 'error', context: 'MiServicio', msg: 'con error' });
  });
});
