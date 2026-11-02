/**
 * Descripción segura del identificador tecleado en el ingreso (SEG-18).
 *
 * Quien falla el ingreso puede haber escrito su contraseña en el campo del documento o el
 * correo. Por eso la auditoría guarda el TIPO de identificador y un HMAC-SHA256, nunca el
 * valor. El HMAC permite correlacionar intentos repetidos contra el mismo identificador sin
 * poder recuperarlo. La clave se deriva de JWT_SECRET con HKDF y un contexto propio, de modo
 * que no sirve para firmar tokens ni para ningún otro HMAC del sistema.
 */
import { createHmac, hkdfSync } from 'node:crypto';

export type LoginIdentifierType = 'email' | 'document' | 'other';

export interface LoginIdentifierDescription {
  identifierType: LoginIdentifierType;
  /** HMAC-SHA256 hexadecimal del identificador normalizado (recortado y en minúsculas). */
  identifierHmac: string;
}

/** Contexto de derivación (parámetro `info` de HKDF); cambiarlo invalida las correlaciones previas. */
export const LOGIN_IDENTIFIER_KEY_CONTEXT = 'bienestarpro/audit/login-identifier/v1';

export function classifyLoginIdentifier(identifier: string): LoginIdentifierType {
  const value = identifier.trim();
  if (value.includes('@')) {
    return 'email';
  }
  return /^\d+$/.test(value) ? 'document' : 'other';
}

export function deriveLoginIdentifierKey(secret: string): Buffer {
  return Buffer.from(
    hkdfSync('sha256', secret, '', LOGIN_IDENTIFIER_KEY_CONTEXT, 32),
  );
}

function requireSecret(secret: string | undefined): string {
  if (secret === undefined || secret.trim() === '') {
    throw new Error(
      'JWT_SECRET no está definida: no se puede derivar la clave de la auditoría de ingresos.',
    );
  }
  return secret;
}

export function hashLoginIdentifier(identifier: string, secret: string): string {
  return createHmac('sha256', deriveLoginIdentifierKey(secret))
    .update(identifier.trim().toLowerCase())
    .digest('hex');
}

export function describeLoginIdentifier(
  identifier: string,
  secret: string | undefined = process.env.JWT_SECRET,
): LoginIdentifierDescription {
  return {
    identifierType: classifyLoginIdentifier(identifier),
    identifierHmac: hashLoginIdentifier(identifier, requireSecret(secret)),
  };
}
