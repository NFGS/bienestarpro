/**
 * Hash Argon2 ficticio para igualar los tiempos del ingreso (SEG-19).
 *
 * Cuando el identificador no existe se verifica la contraseña contra este hash, de modo que
 * la petición cuesta lo mismo que una con usuario real y no revela si la cuenta existe. Se
 * calcula con los parámetros por defecto de la librería (los mismos con que se crean las
 * claves reales) a partir de una clave aleatoria que nadie conoce, una sola vez por proceso.
 */
import { hash } from 'argon2';
import { randomBytes } from 'node:crypto';

let dummyHash: Promise<string> | undefined;

export function getDummyPasswordHash(): Promise<string> {
  dummyHash ??= hash(randomBytes(24).toString('base64url'));
  return dummyHash;
}
