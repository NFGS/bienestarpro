/**
 * Utilidades para que nada sensible llegue a los registros (SEG-18).
 *
 * - `maskEmail`: oculta casi toda la parte local de un correo.
 * - `sanitizeLogText`: elimina los parámetros que drizzle-orm pega al mensaje de
 *   un error de consulta (`Failed query: ...\nparams: <valores>`), que pueden ser
 *   correos, hashes o claves.
 * - `serializeError`: serializa un error con una lista blanca de campos. No copia
 *   `params`, `query` ni `detail` de PostgreSQL (este último trae valores como
 *   `Key (email)=(a@b.co) already exists`).
 */

/** a***@dominio. Si el texto no parece un correo se devuelve `***`. */
export function maskEmail(address: string): string {
  const at = address.lastIndexOf('@');
  if (at < 1 || at === address.length - 1) {
    return '***';
  }
  return `${address.slice(0, 1)}***${address.slice(at)}`;
}

const OMITTED_PARAMS = '\nparams: [omitidos]';

/**
 * Sustituye los valores de `params:` por un marcador. Termina en la primera línea
 * de pila (`    at ...`) o al final del texto.
 */
export function sanitizeLogText(text: string): string {
  if (!text.includes('params:')) {
    return text;
  }
  return text.replace(/\nparams:[\s\S]*?(?=\n\s+at |$)/g, OMITTED_PARAMS);
}

/** Ruta sin parámetros de consulta (`?token=...`, `?document=...`). */
export function stripQuery(url: string): string {
  const mark = url.indexOf('?');
  return mark === -1 ? url : url.slice(0, mark);
}

export interface SerializedError {
  type: string;
  message: string;
  code?: string | number;
  constraint?: string;
  table?: string;
  stack?: string;
  cause?: SerializedError;
}

const MAX_CAUSE_DEPTH = 3;

function pickString(source: object, key: string): string | undefined {
  const value = (source as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : undefined;
}

export function serializeError(error: unknown, depth = 0): SerializedError {
  if (!(error instanceof Error)) {
    return {
      type: typeof error,
      message: typeof error === 'string' ? sanitizeLogText(error) : 'Valor no estándar lanzado como error',
    };
  }
  const serialized: SerializedError = {
    type: error.name,
    message: sanitizeLogText(error.message),
  };
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' || typeof code === 'number') {
    serialized.code = code;
  }
  const constraint = pickString(error, 'constraint_name');
  if (constraint !== undefined) {
    serialized.constraint = constraint;
  }
  const table = pickString(error, 'table_name');
  if (table !== undefined) {
    serialized.table = table;
  }
  if (error.stack) {
    serialized.stack = sanitizeLogText(error.stack);
  }
  if (error.cause !== undefined && depth < MAX_CAUSE_DEPTH) {
    serialized.cause = serializeError(error.cause, depth + 1);
  }
  return serialized;
}

/**
 * Resumen de una línea para el log: el mensaje y, si existe, la causa interna con su código
 * (p. ej. el SQLSTATE que Drizzle oculta). Sin parámetros de consulta ni datos personales.
 */
export function errorSummary(error: unknown): string {
  const serialized = serializeError(error);
  const cause = serialized.cause;
  if (!cause) {
    return serialized.message;
  }
  const code = cause.code !== undefined ? ` [${cause.code}]` : '';
  return `${serialized.message} · causa:${code} ${cause.message}`;
}
