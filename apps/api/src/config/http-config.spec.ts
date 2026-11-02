import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BODY_LIMIT_BYTES,
  DEFAULT_DEV_HOST,
  hostProblem,
  isValidHost,
  parseTrustProxy,
  readHttpConfig,
  trustProxyProblem,
} from './http-config';

describe('parseTrustProxy / trustProxyProblem', () => {
  it('por defecto no confía en ningún proxy', () => {
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('')).toBe(false);
    expect(parseTrustProxy('  ')).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('FALSE')).toBe(false);
  });

  it('true confía en todos', () => {
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy(' True ')).toBe(true);
  });

  it('una lista de IP, CIDR y preajustes se entrega como arreglo', () => {
    expect(parseTrustProxy('loopback, 172.18.0.0/16 ,10.0.0.5')).toEqual(['loopback', '172.18.0.0/16', '10.0.0.5']);
    expect(parseTrustProxy('uniquelocal')).toEqual(['uniquelocal']);
  });

  it.each([
    'false',
    'true',
    'loopback',
    'uniquelocal',
    'linklocal',
    '127.0.0.1',
    '172.18.0.0/16',
    '::1',
    'fd00::/8',
    'loopback,uniquelocal,203.0.113.7',
  ])('acepta %s', (value) => {
    expect(trustProxyProblem(value)).toBeUndefined();
  });

  it('una variable vacía no es un problema', () => {
    expect(trustProxyProblem(undefined)).toBeUndefined();
    expect(trustProxyProblem('')).toBeUndefined();
  });

  it.each(['1', '2', '32'])(
    'rechaza el número de saltos «%s» (Fastify 5 no confiaría en ningún proxy)',
    (value) => {
      expect(trustProxyProblem(value)).toMatch(/número de saltos .* no es admitido/);
    },
  );

  it.each([
    ['un nombre', 'caddy'],
    ['un CIDR fuera de rango', '10.0.0.0/33'],
    ['un CIDR IPv6 fuera de rango', 'fd00::/129'],
    ['una IP inválida', '999.1.1.1'],
    ['un preajuste desconocido', 'loopback,privada'],
    ['una ruta con dos barras', '10.0.0.0/8/8'],
  ])('rechaza %s', (_caso, value) => {
    expect(trustProxyProblem(value)).toMatch(/no es una IP, un CIDR ni un preajuste válido/);
  });

  it('una lista sin elementos se rechaza', () => {
    expect(trustProxyProblem(' , ')).toMatch(/la lista está vacía/);
  });
});

describe('HOST', () => {
  it.each(['127.0.0.1', '0.0.0.0', '::1', '::', '192.168.1.20', 'localhost'])('acepta %s', (host) => {
    expect(isValidHost(host)).toBe(true);
    expect(hostProblem(host)).toBeUndefined();
  });

  it.each(['mi-equipo', 'api.ejemplo.edu.co', '999.0.0.1', '0.0.0.0:3001', 'http://127.0.0.1'])(
    'rechaza %s',
    (host) => {
      expect(hostProblem(host)).toMatch(/no es una dirección IP válida/);
    },
  );

  it('ausente o en blanco no es un problema (lo decide la validación según el entorno)', () => {
    expect(hostProblem(undefined)).toBeUndefined();
    expect(hostProblem('  ')).toBeUndefined();
  });
});

describe('readHttpConfig', () => {
  it('fuera de producción: escucha en 127.0.0.1, puerto 3001, 1 MiB, 300/min, 10 ingresos y 30 públicos', () => {
    expect(readHttpConfig({}, false)).toEqual({
      host: '127.0.0.1',
      port: 3001,
      trustProxy: false,
      bodyLimit: 1_048_576,
      rateLimit: {
        enabled: true,
        max: 300,
        windowSeconds: 60,
        loginMax: 10,
        publicMax: 30,
        redisUrl: undefined,
      },
      hsts: false,
    });
    expect(DEFAULT_DEV_HOST).toBe('127.0.0.1');
    expect(DEFAULT_BODY_LIMIT_BYTES).toBe(1024 * 1024);
  });

  it('lee todas las variables', () => {
    const config = readHttpConfig(
      {
        HOST: '0.0.0.0',
        PORT: '8080',
        TRUST_PROXY: 'uniquelocal',
        BODY_LIMIT_BYTES: '524288',
        RATE_LIMIT_ENABLED: 'false',
        RATE_LIMIT_MAX: '120',
        RATE_LIMIT_WINDOW: '30',
        RATE_LIMIT_LOGIN_MAX: '20',
        RATE_LIMIT_PUBLIC_MAX: '60',
        REDIS_URL: ' redis://redis.interno:6379 ',
      },
      true,
    );
    expect(config).toEqual({
      host: '0.0.0.0',
      port: 8080,
      trustProxy: ['uniquelocal'],
      bodyLimit: 524_288,
      rateLimit: {
        enabled: false,
        max: 120,
        windowSeconds: 30,
        loginMax: 20,
        publicMax: 60,
        redisUrl: 'redis://redis.interno:6379',
      },
      hsts: true,
    });
  });

  it('en producción HSTS queda activo y HOST es obligatorio', () => {
    expect(readHttpConfig({ HOST: '127.0.0.1' }, true).hsts).toBe(true);
    expect(() => readHttpConfig({}, true)).toThrow(/HOST es obligatorio con NODE_ENV=production/);
    expect(() => readHttpConfig({ HOST: '  ' }, true)).toThrow(/HOST es obligatorio/);
  });

  it('sin REDIS_URL el contador queda en memoria', () => {
    expect(readHttpConfig({}, false).rateLimit.redisUrl).toBeUndefined();
    expect(readHttpConfig({ REDIS_URL: '   ' }, false).rateLimit.redisUrl).toBeUndefined();
  });

  it('el entorno de pruebas deja el limitador apagado (test-setup.ts)', () => {
    expect(readHttpConfig(process.env, false).rateLimit.enabled).toBe(false);
  });
});
