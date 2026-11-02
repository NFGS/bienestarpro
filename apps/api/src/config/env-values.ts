/** Lectura de valores sencillos de variables de entorno (sin acceder a `process.env`). */

/** `true`/`false` (sin distinguir mayúsculas); `undefined` si el texto no es un booleano. */
export function parseBoolean(raw: string | undefined): boolean | undefined {
  const value = (raw ?? '').trim().toLowerCase();
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return undefined;
}

/** Problema de una variable booleana, o `undefined` si está ausente o es válida. */
export function booleanProblem(name: string, raw: string | undefined): string | undefined {
  if (raw === undefined || raw.trim() === '' || parseBoolean(raw) !== undefined) {
    return undefined;
  }
  return `${name}: debe ser true o false (valor recibido: «${raw}»).`;
}
