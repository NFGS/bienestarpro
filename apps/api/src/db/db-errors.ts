/** Utilidades de errores de base de datos compartidas. */

interface PgErrorLike {
  code?: string;
  /** postgres-js */
  constraint_name?: string;
  /** node-postgres */
  constraint?: string;
  cause?: unknown;
}

/** Detecta la violación de unicidad de PostgreSQL (23505), incluso envuelta por drizzle. */
export function isUniqueViolation(error: unknown): boolean {
  return uniqueViolation(error) !== undefined;
}

/**
 * Nombre de la restricción o índice único violado (23505), o `undefined` si el error no es una
 * violación de unicidad. Sirve para responder un 409 que diga QUÉ dato se repite.
 */
export function uniqueViolationConstraint(error: unknown): string | undefined {
  const violation = uniqueViolation(error);
  return violation?.constraint_name ?? violation?.constraint;
}

function uniqueViolation(error: unknown): PgErrorLike | undefined {
  let current = error as PgErrorLike | undefined;
  for (let depth = 0; current && depth < 5; depth++) {
    if (current.code === '23505') {
      return current;
    }
    current = current.cause as PgErrorLike | undefined;
  }
  return undefined;
}
