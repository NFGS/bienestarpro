/**
 * Cookie del token de renovación (ADR-0021), sin dependencias: `@fastify/cookie` no está instalado y
 * la API solo necesita leer UNA cookie y emitir UNA cabecera `Set-Cookie`.
 *
 * Atributos: `HttpOnly` (la página no la lee), `SameSite=Strict` (no viaja en peticiones de otro
 * sitio), `Path=/api/auth` (solo la reciben ingreso, renovación y cierre), sin `Domain` (solo este
 * host) y `Secure` según `SessionConfig.secureCookie`. `Max-Age` es la vida restante del token; en
 * computador compartido se omite y la cookie muere al cerrar el navegador.
 */
import { createHash, randomBytes } from 'node:crypto';

export const REFRESH_COOKIE_NAME = 'bp_refresh';
export const REFRESH_COOKIE_PATH = '/api/auth';
/** 32 bytes aleatorios en base64url sin relleno: 43 caracteres. */
const REFRESH_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Token de renovación nuevo: 256 bits aleatorios (un hash lento no aporta nada con esa entropía). */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hexadecimal: lo único que se guarda; permite buscar por índice. */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function isWellFormedRefreshToken(value: string | undefined): value is string {
  return value !== undefined && REFRESH_TOKEN_PATTERN.test(value);
}

/**
 * Valor de la cookie `name` en una cabecera `Cookie` (RFC 6265 §5.4: pares `nombre=valor` separados
 * por `;`). Ignora pares mal formados y devuelve la PRIMERA aparición, que es la de ruta más
 * específica según el orden que exige la RFC a los navegadores. Sin decodificar: el token es
 * base64url y nunca lleva caracteres que requieran escape.
 */
export function readCookie(header: string | string[] | undefined, name: string): string | undefined {
  if (header === undefined) {
    return undefined;
  }
  const text = Array.isArray(header) ? header.join('; ') : header;
  for (const part of text.split(';')) {
    const separator = part.indexOf('=');
    if (separator <= 0) {
      continue;
    }
    if (part.slice(0, separator).trim() !== name) {
      continue;
    }
    let value = part.slice(separator + 1).trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

export interface RefreshCookieOptions {
  secure: boolean;
  /** Vida restante en segundos; `null` = cookie de sesión (computador compartido). */
  maxAgeSeconds: number | null;
}

function attributes(secure: boolean): string[] {
  return [`Path=${REFRESH_COOKIE_PATH}`, 'HttpOnly', 'SameSite=Strict', ...(secure ? ['Secure'] : [])];
}

export function serializeRefreshCookie(token: string, options: RefreshCookieOptions): string {
  const maxAge =
    options.maxAgeSeconds === null ? [] : [`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`];
  return [`${REFRESH_COOKIE_NAME}=${token}`, ...attributes(options.secure), ...maxAge].join('; ');
}

/** Borra la cookie en el navegador (mismo nombre, ruta y atributos; `Max-Age=0`). */
export function clearRefreshCookie(secure: boolean): string {
  return [`${REFRESH_COOKIE_NAME}=`, ...attributes(secure), 'Max-Age=0'].join('; ');
}
