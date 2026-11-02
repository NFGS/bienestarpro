import { describe, expect, it } from 'vitest';
import {
  LOG_CENSOR,
  REDACT_PATHS,
  createRootLogger,
  resolveLogLevel,
} from './logger';

function capture(level = 'trace') {
  const lines: string[] = [];
  const logger = createRootLogger(
    { LOG_LEVEL: level },
    { write: (line: string) => void lines.push(line) },
  );
  return {
    logger,
    lines,
    text: () => lines.join(''),
    entries: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

describe('resolveLogLevel', () => {
  it('usa info por defecto y con valores desconocidos', () => {
    expect(resolveLogLevel({})).toBe('info');
    expect(resolveLogLevel({ LOG_LEVEL: '' })).toBe('info');
    expect(resolveLogLevel({ LOG_LEVEL: 'ruidoso' })).toBe('info');
  });

  it('acepta los niveles de pino sin distinguir mayúsculas ni espacios', () => {
    expect(resolveLogLevel({ LOG_LEVEL: ' DEBUG ' })).toBe('debug');
    expect(resolveLogLevel({ LOG_LEVEL: 'silent' })).toBe('silent');
  });

  it('con silent no escribe nada', () => {
    const { logger, lines } = capture('silent');
    logger.error('no debe salir');
    expect(lines).toHaveLength(0);
  });
});

describe('formato JSON', () => {
  it('escribe una línea JSON con nivel como texto, hora ISO y servicio', () => {
    const { logger, entries } = capture();
    logger.info({ context: 'Prueba' }, 'hola');
    const [entry] = entries();
    expect(entry).toMatchObject({ level: 'info', msg: 'hola', context: 'Prueba', service: 'bienestarpro-api' });
    expect(Number.isNaN(Date.parse(String(entry.time)))).toBe(false);
    expect(String(entry.time)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe('redacción de credenciales (SEG-18)', () => {
  const SECRETS = {
    bearer: 'Bearer eyJ-token-de-acceso-secreto',
    cookie: 'refresh=cookie-de-sesion-secreta',
    password: 'ClaveSuperSecreta-123*',
    token: 'token-de-un-solo-uso-9f8e7d',
    secret: 'secreto-compartido-abc',
  };

  it('las cabeceras authorization y cookie no salen aunque se registre la petición completa', () => {
    const { logger, text } = capture();
    // `req` pasa por el serializador (descarta las cabeceras); otros nombres, por la redacción.
    logger.info(
      { req: { method: 'GET', headers: { authorization: SECRETS.bearer, cookie: SECRETS.cookie } } },
      'petición',
    );
    logger.info(
      { request: { method: 'GET', headers: { authorization: SECRETS.bearer, cookie: SECRETS.cookie, host: 'api.local' } } },
      'petición copiada',
    );
    expect(text()).not.toContain(SECRETS.bearer);
    expect(text()).not.toContain(SECRETS.cookie);
    expect(text()).toContain(LOG_CENSOR);
    expect(text()).toContain('api.local');
  });

  it('oculta las cabeceras sueltas y set-cookie de la respuesta', () => {
    const { logger, text } = capture();
    logger.info({ headers: { authorization: SECRETS.bearer, cookie: SECRETS.cookie } }, 'cabeceras');
    logger.info({ res: { headers: { 'set-cookie': ['sid=valor-de-cookie-nueva; HttpOnly'] } } }, 'respuesta');
    logger.info({ upstream: { headers: { authorization: SECRETS.bearer, cookie: SECRETS.cookie } } }, 'anidadas');
    expect(text()).not.toContain('eyJ-token');
    expect(text()).not.toContain('cookie-de-sesion-secreta');
    expect(text()).not.toContain('valor-de-cookie-nueva');
  });

  it.each([
    ['password', 'password'],
    ['passwordHash', 'passwordHash'],
    ['token', 'token'],
    ['accessToken', 'accessToken'],
    ['refreshToken', 'refreshToken'],
    ['secret', 'secret'],
    ['totpSecret', 'totpSecret'],
    ['totpCode', 'totpCode'],
  ])('oculta el campo %s a cualquier profundidad hasta cuatro niveles', (_caso, field) => {
    const { logger, text } = capture();
    const value = `valor-confidencial-de-${field}`;
    logger.info({ [field]: value }, 'nivel 0');
    logger.info({ body: { [field]: value } }, 'nivel 1');
    logger.info({ a: { b: { [field]: value } } }, 'nivel 2');
    logger.info({ a: { b: { c: { [field]: value } } } }, 'nivel 3');
    expect(text()).not.toContain(value);
    expect(text().split(LOG_CENSOR).length - 1).toBe(4);
  });

  it('no oculta los campos corrientes', () => {
    const { logger, entries } = capture();
    logger.info({ userId: 'u-1', role: 'coordinacion', statusCode: 200 }, 'visible');
    expect(entries()[0]).toMatchObject({ userId: 'u-1', role: 'coordinacion', statusCode: 200 });
  });

  it('las rutas de redacción son únicas', () => {
    expect(new Set(REDACT_PATHS).size).toBe(REDACT_PATHS.length);
  });
});

describe('serializadores', () => {
  it('req: solo método, ruta sin consulta y dirección; nunca cabeceras', () => {
    const { logger, entries, text } = capture();
    logger.info(
      {
        req: {
          method: 'POST',
          url: '/api/learners?document=1234567&token=abc',
          ip: '203.0.113.9',
          headers: { authorization: 'Bearer abc', cookie: 'x=y' },
          body: { password: 'no-se-registra' },
        },
      },
      'incoming request',
    );
    expect(entries()[0].req).toEqual({ method: 'POST', url: '/api/learners', remoteAddress: '203.0.113.9' });
    expect(text()).not.toContain('1234567');
    expect(text()).not.toContain('no-se-registra');
  });

  it('res: solo el código de estado', () => {
    const { logger, entries } = capture();
    logger.info({ res: { statusCode: 429, getHeaders: () => ({ a: 1 }), secret: 'x' } }, 'request completed');
    expect(entries()[0].res).toEqual({ statusCode: 429 });
  });

  it('err: un error de consulta de drizzle no filtra parámetros ni el detalle de PostgreSQL', () => {
    const cause = Object.assign(new Error('duplicate key value violates unique constraint "users_email_unique"'), {
      code: '23505',
      detail: 'Key (email)=(ana@sena.edu.co) already exists.',
      constraint_name: 'users_email_unique',
    });
    const error = Object.assign(new Error('Failed query: insert into "users" values ($1)\nparams: ana@sena.edu.co,hash-secreto'), {
      query: 'insert into "users" values ($1)',
      params: ['ana@sena.edu.co', 'hash-secreto'],
      cause,
    });
    const { logger, text, entries } = capture();
    // Como lo hace Fastify: el objeto de error y su propio mensaje.
    logger.error({ err: error }, error.message);
    expect(text()).not.toContain('ana@sena.edu.co');
    expect(text()).not.toContain('hash-secreto');
    expect(text()).not.toContain('already exists');
    const [entry] = entries();
    expect(entry.msg).toContain('params: [omitidos]');
    expect(entry.err).toMatchObject({ cause: { code: '23505', constraint: 'users_email_unique' } });
  });

  it('un Error pasado como primer argumento también se limpia', () => {
    const error = new Error('Failed query: select 1\nparams: secreto-en-el-mensaje');
    const { logger, text, entries } = capture();
    logger.error(error);
    expect(text()).not.toContain('secreto-en-el-mensaje');
    expect(entries()[0].err).toMatchObject({ type: 'Error' });
  });

  it('un mensaje de texto con parámetros se limpia', () => {
    const { logger, text } = capture();
    logger.error('Failed query: select 1\nparams: otro-secreto');
    expect(text()).not.toContain('otro-secreto');
  });
});
