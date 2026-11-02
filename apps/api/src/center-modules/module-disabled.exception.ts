import { ForbiddenException } from '@nestjs/common';
import type { ModuleKey } from './module-catalog';

/** Valor de `code` en la respuesta 403 de un módulo inactivo. El cliente web lo reconoce. */
export const MODULE_DISABLED_CODE = 'MODULE_DISABLED';

/**
 * 403 de un módulo que no está activo (o no está disponible) para el centro de quien llama
 * (ADR-0019, regla 3). El cuerpo es exactamente
 * `{ statusCode: 403, code: 'MODULE_DISABLED', module: '<clave>', message: '…' }`.
 *
 * La lanza `ModuleEnabledGuard`; los servicios que deban decidirlo ellos mismos (p. ej. un
 * actor sin centro) pueden lanzarla también para responder lo mismo.
 */
export class ModuleDisabledException extends ForbiddenException {
  constructor(
    readonly moduleKey: ModuleKey,
    moduleName: string,
  ) {
    super({
      statusCode: 403,
      code: MODULE_DISABLED_CODE,
      module: moduleKey,
      message: `El módulo «${moduleName}» no está activo para tu centro.`,
    });
  }
}
