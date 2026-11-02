import {
  CanActivate,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { CenterModulesService } from './center-modules.service';
import { MODULE_GATE_KEY } from './module-gate.decorator';
import { ModuleDisabledException } from './module-disabled.exception';
import type { ModuleKey } from './module-catalog';

/**
 * Compuerta de módulos (ADR-0019): si la ruta o su controlador llevan `@ModuleGate('<clave>')`
 * y el módulo no está activo (o no está disponible) para el centro de quien llama, responde
 * 403 `MODULE_DISABLED`.
 *
 * ORDEN: va DESPUÉS de `JwtAuthGuard`, `RolesGuard` y `RequireTotpGuard`. Así una persona sin
 * sesión, sin rol suficiente o sin segundo factor verificado recibe el rechazo que le
 * corresponde y nunca averigua si el módulo está activo en su centro. Antes de `JwtAuthGuard`
 * no hay usuario: el guard falla cerrado con un error (no deja pasar), para que un orden mal
 * escrito se note en la primera prueba.
 *
 * Una cuenta sin centro no se decide aquí: el servicio de cada módulo ya la rechaza.
 * Los endpoints públicos no usan este guard (ver `@ModuleGate`).
 */
@Injectable()
export class ModuleEnabledGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly modules: CenterModulesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const key = this.reflector.getAllAndOverride<ModuleKey | undefined>(MODULE_GATE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (key === undefined) {
      return true;
    }
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (user === undefined) {
      throw new InternalServerErrorException(
        'ModuleEnabledGuard debe ejecutarse después de JwtAuthGuard (orden de @UseGuards).',
      );
    }
    if (!user.centerId) {
      return true;
    }
    if (await this.modules.isEnabled(user.centerId, key)) {
      return true;
    }
    throw new ModuleDisabledException(key, this.modules.moduleName(key));
  }
}
