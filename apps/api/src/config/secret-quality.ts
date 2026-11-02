/**
 * Heurísticas puras para detectar secretos de ejemplo o de baja calidad.
 *
 * Las comparten la validación de arranque (env.validation.ts), el
 * aprovisionamiento del rol de aplicación (db/provision.ts) y el seed
 * (db/seed.ts). No sustituyen a un gestor de secretos: solo evitan que un
 * valor de la plantilla `.env.example` o de las pruebas llegue a producción.
 */

/** Fragmentos (en minúsculas) que delatan un valor de ejemplo, de CI o de desarrollo. */
const PLACEHOLDER_MARKERS: readonly string[] = [
  'cambia-este',
  'cambia_este',
  'cambia-esta',
  'cambia_esta',
  'changeme',
  'change-me',
  'change_me',
  'changethis',
  'change-this',
  'replace-me',
  'replace_me',
  'secreto-solo-desarrollo',
  'solo-desarrollo',
  'solo_desarrollo',
  'no-productivo',
  'no_productivo',
  'verificacion-local',
  'ci-secret',
  'tu-secreto',
  'tu_secreto',
  'mi-secreto',
  'your-secret',
  'your_secret',
  'ejemplo',
  'example',
  'placeholder',
  'dummy',
  'default',
  'password',
  'passwd',
  'contrasena',
  'contraseña',
  'qwerty',
  'bienestarpro_dev',
  'bienestarpro_app_dev',
  // Contraseñas de demostración que estuvieron versionadas (historial público de git):
  // cualquiera puede probarlas contra un despliegue, así que no sirven en ninguna parte.
  'demo1234',
  'instructor123',
  'aprendiz123',
];

/** Cantidad mínima de caracteres distintos para considerar que hay entropía razonable. */
const MIN_DISTINCT_CHARACTERS = 8;

export type LowQualityReason = 'placeholder' | 'repetitive' | 'low-diversity';

/** Devuelve el marcador conocido que contiene el valor, si lo hay. */
export function findPlaceholderMarker(value: string): string | undefined {
  const normalized = value.toLowerCase();
  return PLACEHOLDER_MARKERS.find((marker) => normalized.includes(marker));
}

/**
 * Detecta cadenas formadas por un bloque que se repite de forma exacta
 * («abab…», «0123456789abcdef» × 4, «aaaa…»). Un secreto aleatorio no cumple
 * esta condición salvo con probabilidad despreciable.
 */
export function isRepetitivePattern(value: string): boolean {
  const length = value.length;
  for (let period = 1; period <= length / 2; period += 1) {
    if (length % period === 0 && value.slice(0, period).repeat(length / period) === value) {
      return true;
    }
  }
  return false;
}

/** `true` si el valor usa muy pocos caracteres distintos. */
export function hasLowDiversity(value: string): boolean {
  return new Set(value).size < MIN_DISTINCT_CHARACTERS;
}

/** Primera razón por la que el valor no sirve como secreto, o `undefined` si pasa las heurísticas. */
export function detectLowQualitySecret(value: string): LowQualityReason | undefined {
  if (findPlaceholderMarker(value) !== undefined) {
    return 'placeholder';
  }
  if (isRepetitivePattern(value)) {
    return 'repetitive';
  }
  if (hasLowDiversity(value)) {
    return 'low-diversity';
  }
  return undefined;
}

/** Texto en español para mensajes de error o advertencia. */
export function describeLowQuality(reason: LowQualityReason): string {
  switch (reason) {
    case 'placeholder':
      return 'parece un valor de ejemplo o de desarrollo (contiene un marcador conocido)';
    case 'repetitive':
      return 'tiene un patrón repetitivo (típico de un valor de ejemplo)';
    case 'low-diversity':
      return 'usa muy pocos caracteres distintos (baja entropía)';
  }
}
