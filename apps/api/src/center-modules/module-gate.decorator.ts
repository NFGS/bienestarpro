import { SetMetadata } from '@nestjs/common';
import { MODULE_KEYS, isModuleKey } from './module-catalog';
import type { ModuleKey } from './module-catalog';

export const MODULE_GATE_KEY = 'module_gate';

/**
 * Asocia un controlador o una ruta a un módulo opcional (ADR-0019). Con `ModuleEnabledGuard`,
 * si el módulo no está activo para el centro de quien llama la respuesta es 403 `MODULE_DISABLED`.
 *
 * Va en la clase o en el método; si están los dos, manda el del método (como `@Roles`).
 * Una clave desconocida detiene el arranque: una errata no puede dejar una ruta sin compuerta.
 *
 * USO (el orden de los guards importa: el de módulos va el ÚLTIMO, así un rol sin permiso
 * nunca averigua si el módulo está activo):
 *
 *   @Controller('surveys')
 *   @ModuleGate('surveys')
 *   @UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard)
 *   export class SurveysController { … }
 *
 * Los endpoints públicos (sin sesión) no usan este guard: resuelven el centro desde el recurso,
 * consultan `CenterModulesService.isEnabled` y responden 404 si está inactivo (ver
 * `EventsService.confirmByToken`; si ya tienen una transacción abierta, pasan su conexión como
 * tercer argumento). Los trabajos en segundo plano usan `CenterModulesService.filterEnabled`
 * (ver `MeetingsService.runReminders`).
 */
export const ModuleGate = (key: ModuleKey): MethodDecorator & ClassDecorator => {
  if (!isModuleKey(key)) {
    throw new Error(
      `@ModuleGate: «${String(key)}» no es una clave de módulo conocida (${MODULE_KEYS.join(', ')}).`,
    );
  }
  return SetMetadata(MODULE_GATE_KEY, key);
};
