import { parseModulesAvailable } from '../config/env.validation';
import type { EnvSource } from '../config/env.validation';
import type { ModuleKey } from './module-catalog';

/**
 * Token de inyección: claves de módulo disponibles en el despliegue (`MODULES_AVAILABLE` ya
 * interpretada, con el núcleo incluido). Las pruebas lo sustituyen para ejercitar despliegues
 * que no ofrecen todos los módulos.
 */
export const AVAILABLE_MODULE_KEYS = Symbol('AVAILABLE_MODULE_KEYS');

/**
 * Token de inyección: catálogo de módulos que usa el registro. Por defecto es `MODULE_CATALOG`;
 * las pruebas lo sustituyen por un catálogo con dependencias entre opcionales, que el real no
 * tiene todavía (ADR-0019, «Deuda técnica asumida»).
 */
export const MODULE_CATALOG_TOKEN = Symbol('MODULE_CATALOG');

/**
 * Lee `MODULES_AVAILABLE` del entorno. La validación de arranque (`config/env.validation.ts`)
 * ya detuvo el proceso ante una clave desconocida con un mensaje detallado; esta guarda
 * evita arrancar con una lista a medias si el módulo se carga sin esa validación (pruebas,
 * herramientas), porque una clave mal escrita dejaría el módulo apagado sin que nadie lo note.
 */
export function readAvailableModuleKeys(env: EnvSource): ReadonlySet<ModuleKey> {
  const { unknown, available } = parseModulesAvailable(env.MODULES_AVAILABLE);
  if (unknown.length > 0) {
    throw new Error(
      `MODULES_AVAILABLE contiene ${unknown.length} clave(s) de módulo desconocida(s). Revisa la variable (plantilla: apps/api/.env.example).`,
    );
  }
  return new Set(available);
}
