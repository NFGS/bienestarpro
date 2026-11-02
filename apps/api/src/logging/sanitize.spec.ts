import { describe, expect, it } from 'vitest';
import {
  maskEmail,
  sanitizeLogText,
  serializeError,
  stripQuery,
} from './sanitize';

describe('maskEmail', () => {
  it.each([
    ['ana.perez@sena.edu.co', 'a***@sena.edu.co'],
    ['a@x.co', 'a***@x.co'],
    ['NOMBRE.LARGO@Dominio.Org', 'N***@Dominio.Org'],
    ['a@b@c.co', 'a***@c.co'],
  ])('%s se muestra como %s', (input, expected) => {
    expect(maskEmail(input)).toBe(expected);
  });

  it.each(['', 'sin-arroba', '@dominio.co', 'termina@'])(
    'un texto que no parece correo («%s») se oculta por completo',
    (input) => {
      expect(maskEmail(input)).toBe('***');
    },
  );

  it('no deja pasar la parte local', () => {
    expect(maskEmail('persona.secreta@sena.edu.co')).not.toContain('persona');
    expect(maskEmail('persona.secreta@sena.edu.co')).not.toContain('secreta');
  });
});

describe('sanitizeLogText', () => {
  it('reemplaza los parámetros que drizzle agrega al mensaje de una consulta fallida', () => {
    const message =
      'Failed query: insert into "users" ("email", "password_hash") values ($1, $2)\nparams: ana@sena.edu.co,$argon2id$v=19$hash-secreto';
    const clean = sanitizeLogText(message);
    expect(clean).toBe(
      'Failed query: insert into "users" ("email", "password_hash") values ($1, $2)\nparams: [omitidos]',
    );
    expect(clean).not.toContain('ana@sena.edu.co');
    expect(clean).not.toContain('hash-secreto');
  });

  it('conserva la pila que sigue a los parámetros', () => {
    const stack =
      'Error: Failed query: select 1\nparams: valor-secreto\n    at Object.<anonymous> (/app/x.ts:1:1)\n    at next (/app/y.ts:2:2)';
    const clean = sanitizeLogText(stack);
    expect(clean).not.toContain('valor-secreto');
    expect(clean).toContain('params: [omitidos]');
    expect(clean).toContain('    at Object.<anonymous> (/app/x.ts:1:1)');
    expect(clean).toContain('    at next (/app/y.ts:2:2)');
  });

  it('cubre parámetros que contienen saltos de línea hasta la primera línea de la pila', () => {
    const clean = sanitizeLogText('Error: Failed query: q\nparams: a\nclave-en-otra-linea\n    at f (/x.ts:1:1)');
    expect(clean).not.toContain('clave-en-otra-linea');
    expect(clean).toContain('    at f (/x.ts:1:1)');
  });

  it('no toca el texto que no trae parámetros', () => {
    expect(sanitizeLogText('El servidor arrancó')).toBe('El servidor arrancó');
    expect(sanitizeLogText('opción params: 3 en una línea normal')).toBe('opción params: 3 en una línea normal');
  });
});

describe('stripQuery', () => {
  it('quita la cadena de consulta', () => {
    expect(stripQuery('/api/learners?document=123&token=abc')).toBe('/api/learners');
    expect(stripQuery('/api/health')).toBe('/api/health');
    expect(stripQuery('')).toBe('');
  });
});

describe('serializeError', () => {
  class FakeDrizzleQueryError extends Error {
    constructor(
      readonly query: string,
      readonly params: unknown[],
      cause: Error,
    ) {
      super(`Failed query: ${query}\nparams: ${params}`);
      this.name = 'DrizzleQueryError';
      this.cause = cause;
    }
  }

  function postgresError(): Error {
    return Object.assign(new Error('duplicate key value violates unique constraint "users_email_unique"'), {
      name: 'PostgresError',
      code: '23505',
      detail: 'Key (email)=(ana@sena.edu.co) already exists.',
      constraint_name: 'users_email_unique',
      table_name: 'users',
    });
  }

  it('usa una lista blanca: sin params, query ni detail, pero con el código y la restricción', () => {
    const error = new FakeDrizzleQueryError('insert into users values ($1)', ['ana@sena.edu.co'], postgresError());
    const serialized = serializeError(error);
    const text = JSON.stringify(serialized);
    expect(text).not.toContain('ana@sena.edu.co');
    expect(text).not.toContain('already exists');
    expect(serialized.type).toBe('DrizzleQueryError');
    expect(serialized.cause).toMatchObject({
      type: 'PostgresError',
      code: '23505',
      constraint: 'users_email_unique',
      table: 'users',
    });
    expect(serialized).not.toHaveProperty('params');
    expect(serialized).not.toHaveProperty('query');
  });

  it('limita la profundidad de la cadena de causas', () => {
    let error: Error = new Error('nivel 5');
    for (const level of [4, 3, 2, 1]) {
      error = new Error(`nivel ${level}`, { cause: error });
    }
    let depth = 0;
    for (let current = serializeError(error).cause; current; current = current.cause) {
      depth += 1;
    }
    expect(depth).toBeLessThanOrEqual(3);
  });

  it('acepta valores que no son errores', () => {
    expect(serializeError('texto\nparams: secreto')).toEqual({
      type: 'string',
      message: 'texto\nparams: [omitidos]',
    });
    expect(serializeError({ password: 'x' })).toEqual({
      type: 'object',
      message: 'Valor no estándar lanzado como error',
    });
  });
});
