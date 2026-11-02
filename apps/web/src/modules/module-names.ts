import type { ModuleKey } from '../lib/api';

/** Módulos núcleo (ADR-0019): siempre activos, aunque no se haya podido cargar la lista. */
export const CORE_MODULE_KEYS: ReadonlySet<ModuleKey> = new Set<ModuleKey>([
  'administration',
  'directory',
  'notifications',
]);

/**
 * Nombre del módulo dentro del mensaje del 403, que el servidor fija como
 * «El módulo «<nombre>» no está activo para tu centro.» (ADR-0019, regla 3).
 */
export function moduleNameFromMessage(message: string): string | null {
  return /«([^»]+)»/.exec(message)?.[1] ?? null;
}
