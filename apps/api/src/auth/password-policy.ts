/**
 * Política de contraseñas de PERSONAS (SEG-12, ADR-0021 §9): la aplica el cambio de contraseña.
 * Reutiliza las heurísticas de `config/secret-quality.ts` (marcadores de ejemplo, incluidas las
 * claves de demostración que estuvieron versionadas, y patrones repetitivos) con umbrales pensados
 * para una frase que una persona recuerda, no para un secreto de máquina. Mensajes en español,
 * sin repetir el valor recibido.
 */
import { findPlaceholderMarker, isRepetitivePattern } from '../config/secret-quality';

export const PERSON_PASSWORD_MIN_LENGTH = 12;
export const PERSON_PASSWORD_MAX_LENGTH = 128;
/** Caracteres distintos mínimos («aaaaaaaaaaa1» o «abababababab» no sirven). */
const MIN_DISTINCT_CHARACTERS = 6;
/** Un documento o la parte local de un correo más cortos no se buscan dentro de la clave. */
const MIN_IDENTIFIER_LENGTH = 4;

/**
 * Claves comunes de 12 o más caracteres (comparación exacta, sin distinguir mayúsculas). Las más
 * cortas ya las descarta la longitud mínima y las de ejemplo, `findPlaceholderMarker`. Incluye las
 * que aparecen en el repositorio público (pruebas y documentación): cualquiera puede probarlas.
 */
const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  '123456789012',
  '1234567890123',
  '12345678901234',
  '123456789abc',
  'abcdefghijkl',
  'abc123456789',
  'qwertyuiopas',
  'iloveyou1234',
  'contrasena12',
  'contrasena123',
  'contrasena1234',
  'micontrasena1',
  'micontrasena123',
  'bienestarpro',
  'bienestarpro1',
  'bienestarpro123',
  'bienestarpro2026',
  'bienestar123',
  'bienestar1234',
  'aprendizsena',
  'aprendizsena1',
  'senaquindio1',
  'senaquindio123',
  'sena12345678',
  'clavesegura123',
  'clavesegura123*',
  'claveincorrecta1*',
  'clavetemporal123',
  'temporal123456',
  'colombia1234',
  'colombia2026',
  'armenia12345',
  'quindio12345',
]);

export interface PasswordOwner {
  email?: string | null;
  document?: string | null;
}

function identifiersOf(owner: PasswordOwner): string[] {
  const local = owner.email?.split('@')[0] ?? '';
  return [owner.document ?? '', local]
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length >= MIN_IDENTIFIER_LENGTH);
}

/** Primer problema de la contraseña, o `undefined` si cumple la política. */
export function personPasswordProblem(password: string, owner: PasswordOwner = {}): string | undefined {
  if (password.length < PERSON_PASSWORD_MIN_LENGTH) {
    return `La contraseña debe tener al menos ${PERSON_PASSWORD_MIN_LENGTH} caracteres.`;
  }
  if (password.length > PERSON_PASSWORD_MAX_LENGTH) {
    return `La contraseña no puede superar ${PERSON_PASSWORD_MAX_LENGTH} caracteres.`;
  }
  const lowered = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lowered) || findPlaceholderMarker(password) !== undefined) {
    return 'Esa contraseña es muy común o de ejemplo. Elige otra que no uses en otros sitios.';
  }
  if (isRepetitivePattern(password) || new Set(password).size < MIN_DISTINCT_CHARACTERS) {
    return 'La contraseña repite demasiado los mismos caracteres. Combina más letras, números o símbolos.';
  }
  if (identifiersOf(owner).some((identifier) => lowered.includes(identifier))) {
    return 'La contraseña no puede contener tu documento ni tu correo.';
  }
  return undefined;
}
