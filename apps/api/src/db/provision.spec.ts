import { describe, expect, it } from 'vitest';
import { EnvValidationError } from '../config/env.validation';
import { APP_ROLE, resolveProvisionOptions } from './provision';

const OWNER_URL = 'postgres://bienestarpro:clave_propietario@127.0.0.1:5434/bienestarpro';
// Valor de prueba sin significado (32 caracteres, sin marcadores).
const STRONG_PASSWORD = 'DQd3-KfMAX_zYZx6EolOcGlUiXwq2Qgv';

function problemsOf(env: Record<string, string | undefined>): readonly string[] {
  try {
    resolveProvisionOptions(env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe('resolveProvisionOptions', () => {
  it('nombra el rol de aplicación que crea la migración 0005', () => {
    expect(APP_ROLE).toBe('bienestarpro_app');
  });

  it('devuelve la URL del propietario y la clave cuando ambas existen', () => {
    expect(
      resolveProvisionOptions({
        MIGRATIONS_DATABASE_URL: OWNER_URL,
        APP_DB_PASSWORD: 'bienestarpro_app_dev',
      }),
    ).toEqual({ migrationsUrl: OWNER_URL, password: 'bienestarpro_app_dev' });
  });

  it('falla y lista ambos problemas si faltan las dos variables', () => {
    const problems = problemsOf({});
    expect(problems).toHaveLength(2);
    expect(problems.join('\n')).toContain('MIGRATIONS_DATABASE_URL: falta');
    expect(problems.join('\n')).toContain('APP_DB_PASSWORD: falta');
  });

  it('no usa DATABASE_URL como sustituto de la conexión del propietario', () => {
    const problems = problemsOf({
      DATABASE_URL: 'postgres://bienestarpro_app:x@127.0.0.1:5434/bienestarpro',
      APP_DB_PASSWORD: STRONG_PASSWORD,
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('MIGRATIONS_DATABASE_URL: falta');
  });

  it('trata una clave en blanco como ausente', () => {
    const problems = problemsOf({ MIGRATIONS_DATABASE_URL: OWNER_URL, APP_DB_PASSWORD: '   ' });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('APP_DB_PASSWORD: falta');
  });

  it('fuera de producción acepta una clave corta de desarrollo', () => {
    expect(problemsOf({ MIGRATIONS_DATABASE_URL: OWNER_URL, APP_DB_PASSWORD: 'dev' })).toEqual([]);
    expect(
      problemsOf({ NODE_ENV: 'development', MIGRATIONS_DATABASE_URL: OWNER_URL, APP_DB_PASSWORD: 'dev' }),
    ).toEqual([]);
  });

  it('en producción exige al menos 24 caracteres', () => {
    const problems = problemsOf({
      NODE_ENV: 'production',
      MIGRATIONS_DATABASE_URL: OWNER_URL,
      APP_DB_PASSWORD: 'x7Qm-2Lr9Vb4nR7tY1wC5eH', // 23 caracteres
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/APP_DB_PASSWORD: mide 23 caracteres; en producción se requieren al menos 24/);
  });

  it('en producción rechaza la clave de desarrollo y los marcadores de ejemplo', () => {
    const dev = problemsOf({
      NODE_ENV: 'production',
      MIGRATIONS_DATABASE_URL: OWNER_URL,
      APP_DB_PASSWORD: 'bienestarpro_app_dev',
    });
    expect(dev.join('\n')).toContain('APP_DB_PASSWORD:');
    const marker = problemsOf({
      NODE_ENV: 'production',
      MIGRATIONS_DATABASE_URL: OWNER_URL,
      APP_DB_PASSWORD: 'cambia-esta-clave-por-una-propia-123',
    });
    expect(marker.join('\n')).toMatch(/valor de ejemplo/);
  });

  it('en producción acepta una clave fuerte de 24 o más caracteres', () => {
    expect(
      resolveProvisionOptions({
        NODE_ENV: 'production',
        MIGRATIONS_DATABASE_URL: OWNER_URL,
        APP_DB_PASSWORD: STRONG_PASSWORD,
      }).password,
    ).toBe(STRONG_PASSWORD);
  });

  it('el mensaje de error no incluye la clave ni la URL', () => {
    let message = '';
    try {
      resolveProvisionOptions({
        NODE_ENV: 'production',
        MIGRATIONS_DATABASE_URL: OWNER_URL,
        APP_DB_PASSWORD: 'corta-FILTRADA',
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toBe('');
    expect(message).not.toContain('FILTRADA');
    expect(message).not.toContain('clave_propietario');
  });
});
