import { ApiError } from './api';

/**
 * Estados HTTP cuyo mensaje el servidor redacta en español para la persona: sin permiso (403),
 * recurso inexistente (404) y conflicto de reglas (409, p. ej. dependencias entre módulos).
 * Los demás (400 de validación, 5xx, red caída) pueden traer texto técnico o en inglés
 * ("Failed to fetch", "Internal server error"); en la interfaz nunca se muestran tal cual.
 */
const READABLE_STATUSES: ReadonlySet<number> = new Set([403, 404, 409]);

/**
 * Mensaje en español claro para mostrar ante un fallo. Usa el del servidor solo cuando es
 * seguro mostrarlo (ver `READABLE_STATUSES`); en cualquier otro caso, el texto de respaldo.
 */
export function describeError(err: unknown, fallback: string): string {
  if (
    err instanceof ApiError &&
    err.status !== undefined &&
    READABLE_STATUSES.has(err.status) &&
    err.message.trim() !== ''
  ) {
    return err.message;
  }
  return fallback;
}
