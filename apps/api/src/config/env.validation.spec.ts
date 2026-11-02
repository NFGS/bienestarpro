import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { MODULE_KEYS } from '../center-modules/module-catalog';
import {
  APP_DB_PASSWORD_MIN_LENGTH,
  EnvValidationError,
  JWT_SECRET_MIN_LENGTH,
  checkAppDbPassword,
  isProductionEnv,
  parseCorsOrigins,
  parseModulesAvailable,
  validateEnv,
} from './env.validation';
import type { EnvSource } from './env.validation';

// Valores de prueba sin significado: no son secretos reales.
const STRONG_JWT = 'nYOWhkGx1SE0O1qx30iQPnI_Pt8E2NL3nzdslsNCHE4';
const STRONG_TOTP = '59836c0205d256ec35d372a2b0e3253ac5087ea2e5c106efdab117087c4fee48';
const STRONG_DB_PASSWORD = 'DQd3-KfMAX_zYZx6EolOcGlUiXwq2Qgv';

const devEnv: EnvSource = {
  DATABASE_URL: 'postgres://bienestarpro_app:bienestarpro_app_dev@127.0.0.1:5434/bienestarpro',
  JWT_SECRET: STRONG_JWT,
  TOTP_ENCRYPTION_KEY: STRONG_TOTP,
};

const prodEnv: EnvSource = {
  NODE_ENV: 'production',
  DATABASE_URL: `postgres://bienestarpro_app:${STRONG_DB_PASSWORD}@db.interno:5432/bienestarpro`,
  JWT_SECRET: STRONG_JWT,
  TOTP_ENCRYPTION_KEY: STRONG_TOTP,
  REDIS_URL: 'redis://redis.interno:6379',
  SMTP_URL: 'smtps://usuario:clave@smtp.interno:465',
  CORS_ORIGINS: 'https://bienestarpro.ejemplo.edu.co',
  HOST: '0.0.0.0',
  TRUST_PROXY: 'uniquelocal',
};

function problemsOf(env: EnvSource): readonly string[] {
  try {
    validateEnv(env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

function withEnv(base: EnvSource, changes: Record<string, string | undefined>): EnvSource {
  return { ...base, ...changes };
}

describe('validateEnv — desarrollo (reglas no estrictas)', () => {
  it('acepta una configuración mínima válida sin avisos', () => {
    expect(validateEnv(devEnv)).toEqual({ strict: false, warnings: [] });
  });

  it('acumula TODOS los problemas obligatorios en un único error', () => {
    let captured: unknown;
    try {
      validateEnv({});
    } catch (error) {
      captured = error;
    }
    expect(captured).toBeInstanceOf(EnvValidationError);
    const error = captured as EnvValidationError;
    expect(error.problems).toHaveLength(3);
    expect(error.message).toContain('3 problemas');
    expect(error.message).toContain('JWT_SECRET');
    expect(error.message).toContain('TOTP_ENCRYPTION_KEY');
    expect(error.message).toContain('DATABASE_URL');
  });

  it('usa el singular cuando hay un solo problema', () => {
    expect(() => validateEnv(withEnv(devEnv, { JWT_SECRET: undefined }))).toThrow(
      /1 problema en las variables/,
    );
  });

  it('trata una variable en blanco como ausente', () => {
    const problems = problemsOf(withEnv(devEnv, { JWT_SECRET: '   ' }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^JWT_SECRET: falta/);
  });

  it.each([
    ['con letras no hexadecimales', 'z'.repeat(64)],
    ['demasiado corta', STRONG_TOTP.slice(0, 62)],
    ['demasiado larga', `${STRONG_TOTP}ab`],
    ['el marcador de la plantilla anterior', 'cambia-esta-clave-hex-de-64-caracteres'],
  ])('rechaza TOTP_ENCRYPTION_KEY %s en cualquier entorno', (_caso, key) => {
    const problems = problemsOf(withEnv(devEnv, { TOTP_ENCRYPTION_KEY: key }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^TOTP_ENCRYPTION_KEY: debe ser hexadecimal de 32 bytes/);
  });

  it('rechaza una DATABASE_URL que no es de PostgreSQL', () => {
    expect(problemsOf(withEnv(devEnv, { DATABASE_URL: 'mysql://u:p@h/db' }))).toHaveLength(1);
    expect(problemsOf(withEnv(devEnv, { DATABASE_URL: 'no es una url' }))).toHaveLength(1);
  });

  it('acepta el esquema postgresql://', () => {
    expect(
      problemsOf(withEnv(devEnv, { DATABASE_URL: 'postgresql://app:clave@127.0.0.1/bienestarpro' })),
    ).toEqual([]);
  });

  it('un JWT_SECRET corto o con marcador solo genera advertencias', () => {
    const short = validateEnv(withEnv(devEnv, { JWT_SECRET: 'corto-pero-unico-9Xq' }));
    expect(short.strict).toBe(false);
    expect(short.warnings.join(' ')).toMatch(/JWT_SECRET: mide 20 caracteres/);

    const marker = validateEnv(
      withEnv(devEnv, { JWT_SECRET: 'cambia-este-secreto-genera-uno-propio-9Xq3' }),
    );
    expect(marker.warnings.join(' ')).toMatch(/JWT_SECRET: parece un valor de ejemplo/);
  });

  it('una clave TOTP de ejemplo repetitiva solo genera una advertencia', () => {
    const sample = '0123456789abcdef'.repeat(4);
    const result = validateEnv(withEnv(devEnv, { TOTP_ENCRYPTION_KEY: sample }));
    expect(result.warnings.join(' ')).toMatch(/TOTP_ENCRYPTION_KEY: tiene un patrón repetitivo/);
  });

  it('no exige REDIS_URL, SMTP_URL ni CORS_ORIGINS', () => {
    expect(problemsOf(devEnv)).toEqual([]);
  });

  it('una REDIS_URL o SMTP_URL mal formada solo avisa fuera de producción', () => {
    const result = validateEnv(withEnv(devEnv, { REDIS_URL: 'no-es-url', SMTP_URL: 'http://x' }));
    expect(result.warnings).toHaveLength(2);
  });

  it.each([
    ['JWT_ACCESS_TTL', '15m'],
    ['JWT_ACCESS_TTL', '0'],
    ['JWT_ACCESS_TTL', '-5'],
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['PORT', '0'],
    ['DATABASE_POOL_MAX', '0'],
    ['DATABASE_POOL_MAX', '201'],
    ['DATABASE_POOL_MAX', 'muchas'],
  ])('rechaza %s=%s', (name, value) => {
    const problems = problemsOf(withEnv(devEnv, { [name]: value }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`${name}: debe ser un entero`);
  });

  it('acepta PORT y JWT_ACCESS_TTL válidos', () => {
    expect(problemsOf(withEnv(devEnv, { PORT: '3001', JWT_ACCESS_TTL: '900' }))).toEqual([]);
  });

  it('acepta un DATABASE_POOL_MAX entre 1 y 200 (tamaño del pool de conexiones)', () => {
    for (const value of ['1', '10', '200']) {
      expect(problemsOf(withEnv(devEnv, { DATABASE_POOL_MAX: value }))).toEqual([]);
    }
  });

  it('advierte de un NODE_ENV desconocido y lo trata como desarrollo', () => {
    const result = validateEnv(withEnv(devEnv, { NODE_ENV: 'staging' }));
    expect(result.strict).toBe(false);
    expect(result.warnings.join(' ')).toMatch(/NODE_ENV: «staging» no es un valor reconocido/);
  });

  it.each(['prod', 'Prod', 'productivo'])(
    'rechaza la errata NODE_ENV=%s para no degradar la seguridad en silencio',
    (value) => {
      const problems = problemsOf(withEnv(devEnv, { NODE_ENV: value }));
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/errata de «production»/);
    },
  );
});

describe('validateEnv — producción (reglas estrictas)', () => {
  it('acepta una configuración de producción completa', () => {
    expect(validateEnv(prodEnv)).toEqual({ strict: true, warnings: [] });
  });

  it('reconoce NODE_ENV sin distinguir mayúsculas ni espacios', () => {
    expect(isProductionEnv({ NODE_ENV: ' Production ' })).toBe(true);
    expect(validateEnv(withEnv(prodEnv, { NODE_ENV: 'PRODUCTION' })).strict).toBe(true);
    expect(isProductionEnv({ NODE_ENV: 'development' })).toBe(false);
    expect(isProductionEnv({})).toBe(false);
  });

  it('exige REDIS_URL, SMTP_URL y CORS_ORIGINS', () => {
    const problems = problemsOf(
      withEnv(prodEnv, { REDIS_URL: undefined, SMTP_URL: undefined, CORS_ORIGINS: undefined }),
    );
    expect(problems).toHaveLength(3);
    expect(problems.join('\n')).toMatch(/REDIS_URL: falta/);
    expect(problems.join('\n')).toMatch(/SMTP_URL: falta/);
    expect(problems.join('\n')).toMatch(/CORS_ORIGINS: falta/);
  });

  it('rechaza un JWT_SECRET de menos de 32 caracteres', () => {
    const short = 'Xq9-aB3dE7gH1jK5mN8pR2tV';
    expect(short.length).toBeLessThan(JWT_SECRET_MIN_LENGTH);
    const problems = problemsOf(withEnv(prodEnv, { JWT_SECRET: short }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/JWT_SECRET: mide 24 caracteres y se requieren al menos 32/);
  });

  it.each([
    'cambia-este-secreto-genera-uno-propio-9Xq3nYOWhk',
    'secreto-solo-desarrollo-secreto-solo-desarrollo',
    'CHANGEME-CHANGEME-CHANGEME-CHANGEME-CHANGEME',
    'verificacion-local-no-productivo-0123456789abcdef-xyz',
    'ci-secret-no-productivo-ci-secret-no-productivo',
  ])('rechaza el marcador conocido en JWT_SECRET (%s)', (secret) => {
    const problems = problemsOf(withEnv(prodEnv, { JWT_SECRET: secret }));
    expect(problems.length).toBeGreaterThanOrEqual(1);
    expect(problems.join('\n')).toMatch(/JWT_SECRET: parece un valor de ejemplo/);
  });

  it('rechaza un JWT_SECRET repetitivo o de baja entropía', () => {
    const repeated = problemsOf(withEnv(prodEnv, { JWT_SECRET: 'a'.repeat(48) }));
    expect(repeated.join('\n')).toMatch(/JWT_SECRET: tiene un patrón repetitivo/);
    const lowDiversity = problemsOf(withEnv(prodEnv, { JWT_SECRET: 'abcabcabcabcabcabcabcabcabcabcabcabcabcabcab1' }));
    expect(lowDiversity.join('\n')).toMatch(/JWT_SECRET: usa muy pocos caracteres distintos/);
  });

  it.each([
    ['la clave de ejemplo de la plantilla', '0123456789abcdef'.repeat(4)],
    ['la clave de CI', 'ab'.repeat(32)],
    ['todo ceros', '0'.repeat(64)],
  ])('rechaza TOTP_ENCRYPTION_KEY: %s', (_caso, key) => {
    const problems = problemsOf(withEnv(prodEnv, { TOTP_ENCRYPTION_KEY: key }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^TOTP_ENCRYPTION_KEY: tiene un patrón repetitivo/);
  });

  it.each([
    ['con comodín', '*', /usa comodín/],
    ['con comodín en subdominio', 'https://*.sena.edu.co', /usa comodín/],
    ['con http', 'http://bienestarpro.ejemplo.edu.co', /debe usar https/],
    ['localhost con http', 'http://localhost:5173', /debe usar https/],
    ['con ruta', 'https://bienestarpro.ejemplo.edu.co/app', /incluye ruta/],
    ['con barra final', 'https://bienestarpro.ejemplo.edu.co/', /debe escribirse como «https:\/\/bienestarpro\.ejemplo\.edu\.co»/],
    ['con puerto 443 explícito', 'https://bienestarpro.ejemplo.edu.co:443', /debe escribirse como «https:\/\/bienestarpro\.ejemplo\.edu\.co»/],
    ['con el host en mayúsculas', 'https://BienestarPro.Ejemplo.edu.co', /debe escribirse como «https:\/\/bienestarpro\.ejemplo\.edu\.co»/],
    ['no URL', 'bienestarpro', /no es una URL válida/],
    ['solo comas', ' , ,', /no contiene ningún origen/],
  ])('rechaza CORS_ORIGINS %s', (_caso, origins, expected) => {
    const problems = problemsOf(withEnv(prodEnv, { CORS_ORIGINS: origins }));
    expect(problems.length).toBeGreaterThanOrEqual(1);
    expect(problems.join('\n')).toMatch(expected);
  });

  it('acepta varios orígenes https separados por coma', () => {
    const result = validateEnv(
      withEnv(prodEnv, { CORS_ORIGINS: 'https://a.ejemplo.edu.co, https://b.ejemplo.edu.co:8443' }),
    );
    expect(result.warnings).toEqual([]);
  });

  it('parseCorsOrigins recorta espacios y descarta vacíos (igual que lo aplica main.ts)', () => {
    expect(parseCorsOrigins(' https://a.ejemplo.edu.co , ,https://b.ejemplo.edu.co:8443 ')).toEqual([
      'https://a.ejemplo.edu.co',
      'https://b.ejemplo.edu.co:8443',
    ]);
    expect(parseCorsOrigins('')).toEqual([]);
    expect(parseCorsOrigins('http://localhost:5173')).toEqual(['http://localhost:5173']);
  });

  it('no muestra credenciales de un origen https con usuario y clave', () => {
    const problems = problemsOf(
      withEnv(prodEnv, { CORS_ORIGINS: 'https://usuario:claveSecreta@host.interno' }),
    );
    expect(problems.join('\n')).toMatch(/incluye ruta, parámetros o credenciales/);
    expect(problems.join('\n')).not.toContain('claveSecreta');
  });

  it('no muestra credenciales de un origen http mal escrito', () => {
    const problems = problemsOf(
      withEnv(prodEnv, { CORS_ORIGINS: 'http://usuario:claveSecreta@host.interno' }),
    );
    expect(problems.join('\n')).not.toContain('claveSecreta');
  });

  it('rechaza una DATABASE_URL con la clave de desarrollo, una común o sin clave', () => {
    const dev = problemsOf(
      withEnv(prodEnv, { DATABASE_URL: 'postgres://bienestarpro_app:bienestarpro_app_dev@db:5432/bienestarpro' }),
    );
    expect(dev.join('\n')).toMatch(/DATABASE_URL: usa una contraseña de ejemplo o de desarrollo/);

    const common = problemsOf(withEnv(prodEnv, { DATABASE_URL: 'postgres://app:postgres@db:5432/x' }));
    expect(common.join('\n')).toMatch(/DATABASE_URL: usa una contraseña común/);

    const none = problemsOf(withEnv(prodEnv, { DATABASE_URL: 'postgres://app@db:5432/x' }));
    expect(none.join('\n')).toMatch(/DATABASE_URL: no incluye contraseña/);
  });

  it('acepta una contraseña de proveedor corta pero no común en DATABASE_URL', () => {
    expect(
      problemsOf(withEnv(prodEnv, { DATABASE_URL: 'postgres://app:npg_Kx83Lw0qZ1vB@db.proveedor:5432/x' })),
    ).toEqual([]);
  });

  it('valida APP_DB_PASSWORD solo si está definida', () => {
    expect(problemsOf(withEnv(prodEnv, { APP_DB_PASSWORD: STRONG_DB_PASSWORD }))).toEqual([]);
    const weak = problemsOf(withEnv(prodEnv, { APP_DB_PASSWORD: 'bienestarpro_app_dev' }));
    expect(weak.join('\n')).toMatch(/APP_DB_PASSWORD: mide 20 caracteres/);
    const marker = problemsOf(withEnv(prodEnv, { APP_DB_PASSWORD: 'cambia-esta-clave-por-una-propia-123' }));
    expect(marker.join('\n')).toMatch(/APP_DB_PASSWORD: parece un valor de ejemplo/);
  });

  it('en desarrollo no evalúa APP_DB_PASSWORD', () => {
    expect(problemsOf(withEnv(devEnv, { APP_DB_PASSWORD: 'bienestarpro_app_dev' }))).toEqual([]);
  });

  it('acumula todos los problemas de producción en un solo error', () => {
    const problems = problemsOf({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://app:postgres@db:5432/x',
      JWT_SECRET: 'cambia-este-secreto',
      TOTP_ENCRYPTION_KEY: '0123456789abcdef'.repeat(4),
      CORS_ORIGINS: '*',
    });
    const text = problems.join('\n');
    for (const name of [
      'DATABASE_URL',
      'JWT_SECRET',
      'TOTP_ENCRYPTION_KEY',
      'REDIS_URL',
      'SMTP_URL',
      'CORS_ORIGINS',
      'HOST',
    ]) {
      expect(text).toContain(`${name}:`);
    }
    expect(problems.length).toBeGreaterThanOrEqual(8);
  });
});

describe('validateEnv — red, límites de uso y registros (SEG-10, SEG-11, SEG-18)', () => {
  it('en desarrollo no exige HOST, TRUST_PROXY ni ninguna variable de red', () => {
    expect(validateEnv(devEnv)).toEqual({ strict: false, warnings: [] });
  });

  it.each(['127.0.0.1', '0.0.0.0', '::1', 'localhost'])('acepta HOST=%s', (host) => {
    expect(problemsOf(withEnv(devEnv, { HOST: host }))).toEqual([]);
    expect(problemsOf(withEnv(prodEnv, { HOST: host }))).toEqual([]);
  });

  it.each(['mi-equipo', 'api.ejemplo.edu.co', '0.0.0.0:3001', '999.1.1.1'])(
    'rechaza HOST=%s en cualquier entorno',
    (host) => {
      const dev = problemsOf(withEnv(devEnv, { HOST: host }));
      expect(dev).toHaveLength(1);
      expect(dev[0]).toMatch(/^HOST: .* no es una dirección IP válida/);
      expect(problemsOf(withEnv(prodEnv, { HOST: host }))).toHaveLength(1);
    },
  );

  it('en producción HOST es obligatorio y el mensaje explica las dos opciones', () => {
    for (const host of [undefined, '', '   ']) {
      const problems = problemsOf(withEnv(prodEnv, { HOST: host }));
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/^HOST: falta\. En producción debe definirse de forma explícita/);
      expect(problems[0]).toContain('0.0.0.0');
      expect(problems[0]).toContain('127.0.0.1');
    }
  });

  it.each(['false', 'true', 'loopback', 'uniquelocal', '172.18.0.0/16', 'loopback,10.0.0.0/8', '::1'])(
    'acepta TRUST_PROXY=%s',
    (value) => {
      expect(problemsOf(withEnv(devEnv, { TRUST_PROXY: value }))).toEqual([]);
      expect(problemsOf(withEnv(prodEnv, { TRUST_PROXY: value }))).toEqual([]);
    },
  );

  it.each([
    ['un número de saltos', '1', /número de saltos .* no es admitido/],
    ['un nombre', 'caddy', /no es una IP, un CIDR ni un preajuste válido/],
    ['un CIDR fuera de rango', '10.0.0.0/40', /no es una IP, un CIDR ni un preajuste válido/],
  ])('rechaza TRUST_PROXY con %s', (_caso, value, expected) => {
    const problems = problemsOf(withEnv(devEnv, { TRUST_PROXY: value }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^TRUST_PROXY: /);
    expect(problems[0]).toMatch(expected);
  });

  it('en producción, sin TRUST_PROXY avisa de que detrás de un proxy todos comparten la IP (no bloquea)', () => {
    const result = validateEnv(withEnv(prodEnv, { TRUST_PROXY: undefined }));
    expect(result.strict).toBe(true);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatch(/^TRUST_PROXY: no está definida/);
    expect(result.warnings[0]).toContain('Caddy');
    expect(result.warnings[0]).toContain('uniquelocal');
    // Con el valor explícito (incluso false) no hay aviso.
    expect(validateEnv(withEnv(prodEnv, { TRUST_PROXY: 'false' })).warnings).toEqual([]);
  });

  it.each([
    ['BODY_LIMIT_BYTES', '100'],
    ['BODY_LIMIT_BYTES', '2000000000'],
    ['BODY_LIMIT_BYTES', '1MB'],
    ['RATE_LIMIT_MAX', '0'],
    ['RATE_LIMIT_MAX', 'muchos'],
    ['RATE_LIMIT_WINDOW', '0'],
    ['RATE_LIMIT_WINDOW', '1 minute'],
    ['RATE_LIMIT_WINDOW', '100000'],
    ['RATE_LIMIT_LOGIN_MAX', '-1'],
    ['RATE_LIMIT_PUBLIC_MAX', '1.5'],
  ])('rechaza %s=%s', (name, value) => {
    const problems = problemsOf(withEnv(devEnv, { [name]: value }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`${name}: debe ser un entero`);
  });

  it('acepta valores válidos de los límites', () => {
    expect(
      problemsOf(
        withEnv(devEnv, {
          BODY_LIMIT_BYTES: '1048576',
          RATE_LIMIT_MAX: '300',
          RATE_LIMIT_WINDOW: '60',
          RATE_LIMIT_LOGIN_MAX: '10',
          RATE_LIMIT_PUBLIC_MAX: '30',
          RATE_LIMIT_ENABLED: 'true',
        }),
      ),
    ).toEqual([]);
  });

  it('RATE_LIMIT_ENABLED debe ser true o false; apagarlo en producción solo avisa', () => {
    const invalid = problemsOf(withEnv(devEnv, { RATE_LIMIT_ENABLED: 'si' }));
    expect(invalid).toHaveLength(1);
    expect(invalid[0]).toMatch(/^RATE_LIMIT_ENABLED: debe ser true o false/);

    expect(validateEnv(withEnv(devEnv, { RATE_LIMIT_ENABLED: 'false' })).warnings).toEqual([]);
    const prod = validateEnv(withEnv(prodEnv, { RATE_LIMIT_ENABLED: 'false' }));
    expect(prod.warnings).toHaveLength(1);
    expect(prod.warnings[0]).toMatch(/limitador de uso está apagado en producción/);
  });

  it('LOG_LEVEL admite los niveles de pino y rechaza el resto', () => {
    for (const level of ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent', 'DEBUG', ' info ']) {
      expect(problemsOf(withEnv(devEnv, { LOG_LEVEL: level })), level).toEqual([]);
    }
    const problems = problemsOf(withEnv(devEnv, { LOG_LEVEL: 'ruidoso' }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^LOG_LEVEL: «ruidoso» no es válido; usa uno de fatal, error, warn, info, debug, trace, silent/);
  });

  it('NOTIFICATIONS_DEV_ECHO=true se admite en desarrollo y se rechaza en producción', () => {
    expect(problemsOf(withEnv(devEnv, { NOTIFICATIONS_DEV_ECHO: 'true' }))).toEqual([]);
    expect(problemsOf(withEnv(prodEnv, { NOTIFICATIONS_DEV_ECHO: 'false' }))).toEqual([]);
    const prod = problemsOf(withEnv(prodEnv, { NOTIFICATIONS_DEV_ECHO: 'true' }));
    expect(prod).toHaveLength(1);
    expect(prod[0]).toMatch(/^NOTIFICATIONS_DEV_ECHO: no puede ser true en producción/);
    const invalid = problemsOf(withEnv(devEnv, { NOTIFICATIONS_DEV_ECHO: 'quizá' }));
    expect(invalid[0]).toMatch(/^NOTIFICATIONS_DEV_ECHO: debe ser true o false/);
  });
});

describe('validateEnv — los mensajes no filtran secretos', () => {
  it('no incluye los valores de los secretos en el error', () => {
    const secrets = {
      JWT_SECRET: 'cambia-este-secreto-FILTRADO-jwt',
      TOTP_ENCRYPTION_KEY: 'clave-totp-FILTRADA-no-hex',
      DATABASE_URL: 'postgres://app:claveFILTRADA@db:5432/x',
      APP_DB_PASSWORD: 'cambia-esta-clave-FILTRADA',
    };
    let message = '';
    try {
      validateEnv({ NODE_ENV: 'production', ...secrets });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toBe('');
    for (const value of ['FILTRADO', 'FILTRADA']) {
      expect(message).not.toContain(value);
    }
  });
});

describe('checkAppDbPassword', () => {
  it('fuera de producción solo rechaza la clave vacía', () => {
    expect(checkAppDbPassword('', false)).toBe('está vacía');
    expect(checkAppDbPassword('   ', false)).toBe('está vacía');
    expect(checkAppDbPassword('bienestarpro_app_dev', false)).toBeUndefined();
  });

  it('en producción exige longitud mínima y rechaza marcadores', () => {
    expect(checkAppDbPassword('bienestarpro_app_dev', true)).toMatch(/mide 20 caracteres/);
    expect(checkAppDbPassword(STRONG_DB_PASSWORD, true)).toBeUndefined();
    expect(STRONG_DB_PASSWORD.length).toBeGreaterThanOrEqual(APP_DB_PASSWORD_MIN_LENGTH);
    expect(checkAppDbPassword('Cambia-Este-Secreto-Por-Otro-1234', true)).toMatch(/valor de ejemplo/);
    expect(checkAppDbPassword('z'.repeat(30), true)).toMatch(/patrón repetitivo/);
  });
});

describe('plantilla apps/api/.env.example', () => {
  const example = parseEnv(
    readFileSync(join(__dirname, '..', '..', '.env.example'), 'utf8'),
  );

  it('es válida para desarrollo y solo advierte de sus dos valores de ejemplo', () => {
    const result = validateEnv(example);
    expect(result.strict).toBe(false);
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings.join('\n')).toMatch(/JWT_SECRET: parece un valor de ejemplo/);
    expect(result.warnings.join('\n')).toMatch(/TOTP_ENCRYPTION_KEY: tiene un patrón repetitivo/);
  });

  it('su clave TOTP es hexadecimal de 64 caracteres', () => {
    expect(example.TOTP_ENCRYPTION_KEY).toMatch(/^[0-9a-f]{64}$/);
  });

  it('en producción la API rechaza todos sus valores de ejemplo', () => {
    const text = problemsOf({ ...example, NODE_ENV: 'production' }).join('\n');
    for (const expected of [
      /JWT_SECRET: parece un valor de ejemplo/,
      /TOTP_ENCRYPTION_KEY: tiene un patrón repetitivo/,
      /DATABASE_URL: usa una contraseña de ejemplo o de desarrollo/,
      /APP_DB_PASSWORD: mide 20 caracteres/,
      /CORS_ORIGINS: «http:\/\/localhost:5173» debe usar https/,
      /SMTP_URL: falta/,
    ]) {
      expect(text).toMatch(expected);
    }
  });
});

const IMPLEMENTED_KEYS = [
  'administration',
  'directory',
  'notifications',
  'emergency_contacts',
  'publications',
  'surveys',
  'meetings',
  'reports',
  'local_ai',
  'snacks',
];
const CORE_KEYS = ['administration', 'directory', 'notifications'];

describe('parseModulesAvailable (ADR-0019)', () => {
  it.each([
    ['ausente', undefined],
    ['vacía', ''],
    ['solo espacios', '   '],
    ['solo comas y espacios', ' , ,, '],
  ])('con la variable %s están disponibles todos los módulos implementados', (_caso, raw) => {
    const parsed = parseModulesAvailable(raw);
    expect(parsed.available).toEqual(IMPLEMENTED_KEYS);
    expect(parsed.listed).toEqual([]);
    expect(parsed.unknown).toEqual([]);
    expect(parsed.notImplemented).toEqual([]);
  });

  it('con una lista, el núcleo siempre está incluido aunque no se escriba', () => {
    const parsed = parseModulesAvailable('surveys,meetings');
    expect(parsed.listed).toEqual(['surveys', 'meetings']);
    expect(parsed.available).toEqual([...CORE_KEYS, 'surveys', 'meetings']);
  });

  it('una lista que solo nombra núcleo deja disponible únicamente el núcleo', () => {
    expect(parseModulesAvailable('administration').available).toEqual(CORE_KEYS);
  });

  it('recorta espacios, ignora mayúsculas, descarta entradas vacías y elimina repetidos', () => {
    const parsed = parseModulesAvailable(' Surveys , MEETINGS,, surveys ,snacks');
    expect(parsed.listed).toEqual(['surveys', 'meetings', 'snacks']);
    expect(parsed.unknown).toEqual([]);
    expect(parsed.available).toEqual([...CORE_KEYS, 'surveys', 'meetings', 'snacks']);
  });

  it('el orden de la lista no cambia el resultado (siempre el del catálogo)', () => {
    expect(parseModulesAvailable('snacks,surveys,publications')).toEqual(
      parseModulesAvailable('publications,surveys,snacks'),
    );
  });

  it('separa las claves desconocidas, sin repetirlas', () => {
    const parsed = parseModulesAvailable('surveys,encuestas,emergency-contacts,encuestas');
    expect(parsed.unknown).toEqual(['encuestas', 'emergency-contacts']);
    expect(parsed.listed).toEqual(['surveys']);
  });

  it('un módulo que aún no existe se reporta como no implementado y no queda disponible', () => {
    const parsed = parseModulesAvailable('surveys,reports,local_ai,equipment');
    expect(parsed.notImplemented).toEqual(['equipment']);
    expect(parsed.available).toEqual([...CORE_KEYS, 'surveys', 'reports', 'local_ai']);
  });
});

describe('validateEnv — MODULES_AVAILABLE (ADR-0019)', () => {
  it('es opcional: sin ella no hay problemas ni avisos', () => {
    expect(validateEnv(devEnv)).toEqual({ strict: false, warnings: [] });
    expect(problemsOf(withEnv(devEnv, { MODULES_AVAILABLE: '' }))).toEqual([]);
  });

  it('acepta cualquier combinación de claves conocidas e implementadas, en desarrollo y en producción', () => {
    const listed = IMPLEMENTED_KEYS.join(',');
    expect(validateEnv(withEnv(devEnv, { MODULES_AVAILABLE: listed })).warnings).toEqual([]);
    expect(validateEnv(withEnv(prodEnv, { MODULES_AVAILABLE: 'surveys, meetings' })).warnings).toEqual([]);
  });

  it('una clave desconocida es un error claro que lista las claves válidas', () => {
    const problems = problemsOf(withEnv(devEnv, { MODULES_AVAILABLE: 'surveys,encuestas' }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^MODULES_AVAILABLE: «encuestas» no es una clave de módulo conocida\./);
    for (const key of MODULE_KEYS) {
      expect(problems[0], key).toContain(key);
    }
  });

  it('varias claves desconocidas se reportan juntas y en plural', () => {
    const problems = problemsOf(withEnv(devEnv, { MODULES_AVAILABLE: 'foo,surveys,bar-baz' }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('«foo», «bar-baz» no son claves de módulo conocidas');
  });

  it('el error también se da en producción y se acumula con los demás problemas', () => {
    const problems = problemsOf(withEnv(prodEnv, { MODULES_AVAILABLE: 'nada', JWT_SECRET: undefined }));
    expect(problems).toHaveLength(2);
    expect(problems.join('\n')).toMatch(/JWT_SECRET: falta/);
    expect(problems.join('\n')).toMatch(/MODULES_AVAILABLE: «nada»/);
  });

  it('no repite en el mensaje un valor largo pegado por error', () => {
    const pasted = 'x'.repeat(200);
    const text = problemsOf(withEnv(devEnv, { MODULES_AVAILABLE: pasted })).join('\n');
    expect(text).not.toContain(pasted);
    expect(text).toContain('…');
  });

  it('listar un módulo que todavía no existe solo avisa y no detiene el arranque', () => {
    const result = validateEnv(withEnv(devEnv, { MODULES_AVAILABLE: 'surveys,equipment' }));
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toBe(
      'MODULES_AVAILABLE: «equipment» todavía no está construido y se ignora hasta que exista su código.',
    );
    const several = validateEnv(withEnv(devEnv, { MODULES_AVAILABLE: 'local_ai,equipment' }));
    expect(several.warnings[0]).toContain('«equipment» todavía no está construido y se ignora');
  });

  it('la plantilla documenta todas las claves del catálogo y su línea de ejemplo es válida', () => {
    const template = readFileSync(join(__dirname, '..', '..', '.env.example'), 'utf8');
    for (const key of MODULE_KEYS) {
      expect(template, `la plantilla no menciona la clave «${key}»`).toContain(key);
    }
    const example = template.split('\n').find((line) => /^#\s*MODULES_AVAILABLE=/.test(line));
    expect(example, 'falta la línea de ejemplo «# MODULES_AVAILABLE=…»').toBeDefined();
    const value = (example as string).replace(/^#\s*MODULES_AVAILABLE=/, '');
    const parsed = parseModulesAvailable(value);
    expect(parsed.unknown).toEqual([]);
    expect(parsed.notImplemented).toEqual([]);
  });
});
