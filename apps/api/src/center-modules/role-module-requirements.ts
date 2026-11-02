import type { ModuleKey } from './module-catalog';

/**
 * Roles ligados a módulos opcionales (ADR-0019, regla 7). Un rol de esta tabla solo se puede
 * ASIGNAR (crear el usuario o cambiarle el rol) en un centro donde esté activo AL MENOS UNO de
 * los módulos que lo usan:
 *
 *   - `cafeteria`: prepara el consolidado de refrigerios, que existe solo con `snacks` (M1).
 *   - `porteria`: entrega refrigerios (`snacks`) o controla equipos portátiles (`equipment`, M3).
 *
 * La regla se aplica al asignar, no después: apagar el módulo NO retira roles ya asignados (los
 * datos y las cuentas se conservan, y reactivar el módulo las deja funcionando). El registro es
 * solo de datos y no importa Nest ni base de datos, como `module-catalog.ts`.
 */
export const ROLE_MODULE_REQUIREMENTS: Readonly<Record<string, readonly ModuleKey[]>> = {
  cafeteria: ['snacks'],
  porteria: ['snacks', 'equipment'],
};

/**
 * Módulos entre los que debe haber uno activo para asignar `role`, o `undefined` si el rol no
 * depende de ningún módulo (todos los demás roles). Compara con `Object.hasOwn`: un rol como
 * `constructor` o `__proto__` no puede colarse por la cadena de prototipos.
 */
export function modulesRequiredForRole(role: string): readonly ModuleKey[] | undefined {
  return Object.hasOwn(ROLE_MODULE_REQUIREMENTS, role) ? ROLE_MODULE_REQUIREMENTS[role] : undefined;
}
