import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  LOGIN_IDENTIFIER_KEY_CONTEXT,
  classifyLoginIdentifier,
  describeLoginIdentifier,
  deriveLoginIdentifierKey,
  hashLoginIdentifier,
} from './login-identifier';

const SECRET = 'secreto-de-prueba-para-derivar-la-clave-0123456789';

describe('classifyLoginIdentifier', () => {
  it.each([
    ['ana.perez@sena.edu.co', 'email'],
    ['  ANA@SENA.EDU.CO ', 'email'],
    ['1094000111', 'document'],
    ['  1094000111  ', 'document'],
    ['MiClaveTecleada123*', 'other'],
    ['abc123', 'other'],
    ['', 'other'],
  ])('%j es de tipo %s', (identifier, expected) => {
    expect(classifyLoginIdentifier(identifier)).toBe(expected);
  });
});

describe('hashLoginIdentifier', () => {
  it('es un HMAC-SHA256 hexadecimal de 64 caracteres y determinista', () => {
    const first = hashLoginIdentifier('ana@sena.edu.co', SECRET);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(hashLoginIdentifier('ana@sena.edu.co', SECRET)).toBe(first);
  });

  it('normaliza espacios y mayúsculas, igual que la búsqueda de la cuenta', () => {
    expect(hashLoginIdentifier('  ANA@Sena.edu.co ', SECRET)).toBe(hashLoginIdentifier('ana@sena.edu.co', SECRET));
  });

  it('identificadores distintos dan resultados distintos', () => {
    expect(hashLoginIdentifier('ana@sena.edu.co', SECRET)).not.toBe(hashLoginIdentifier('luis@sena.edu.co', SECRET));
  });

  it('depende de la clave', () => {
    expect(hashLoginIdentifier('ana@sena.edu.co', SECRET)).not.toBe(
      hashLoginIdentifier('ana@sena.edu.co', `${SECRET}-otra`),
    );
  });

  it('usa una clave derivada con un contexto propio, no JWT_SECRET directamente', () => {
    const direct = createHmac('sha256', SECRET).update('ana@sena.edu.co').digest('hex');
    expect(hashLoginIdentifier('ana@sena.edu.co', SECRET)).not.toBe(direct);

    const derived = deriveLoginIdentifierKey(SECRET);
    expect(derived).toHaveLength(32);
    expect(derived.equals(Buffer.from(SECRET))).toBe(false);
    expect(createHmac('sha256', derived).update('ana@sena.edu.co').digest('hex')).toBe(
      hashLoginIdentifier('ana@sena.edu.co', SECRET),
    );
    expect(LOGIN_IDENTIFIER_KEY_CONTEXT).toContain('login-identifier');
  });

  it('no contiene el identificador', () => {
    expect(hashLoginIdentifier('ana@sena.edu.co', SECRET)).not.toContain('ana');
  });
});

describe('describeLoginIdentifier', () => {
  it('devuelve el tipo y el HMAC', () => {
    expect(describeLoginIdentifier('ana@sena.edu.co', SECRET)).toEqual({
      identifierType: 'email',
      identifierHmac: hashLoginIdentifier('ana@sena.edu.co', SECRET),
    });
  });

  it('falla de forma explícita si no hay clave', () => {
    expect(() => describeLoginIdentifier('ana@sena.edu.co', '')).toThrow(/JWT_SECRET no está definida/);
  });
});
