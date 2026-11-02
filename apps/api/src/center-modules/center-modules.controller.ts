import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { RequireTotpGuard } from '../auth/require-totp.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CenterModulesService } from './center-modules.service';
import { SetModuleEnabledDto } from './dto/set-module-enabled.dto';

/**
 * Registro de módulos activables por centro (ADR-0019, RF-03).
 * Las rutas llevan el centro de forma explícita: no hay suplantación ni cabecera de centro.
 */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard)
export class CenterModulesController {
  constructor(private readonly modules: CenterModulesService) {}

  /** Cualquier sesión: qué módulos están activos en el centro de quien consulta. */
  @Get('me/modules')
  mine(@Req() request: AuthenticatedRequest) {
    return this.modules.forActor(request.user as AuthenticatedUser);
  }

  /** El servicio aplica el alcance: superadmin cualquier centro; coordinación solo el suyo. */
  @Get('centers/:id/modules')
  @Roles('superadmin', 'coordinacion')
  list(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.modules.listForActor(request.user as AuthenticatedUser, id);
  }

  @Put('centers/:id/modules/:key')
  @Roles('superadmin')
  setEnabled(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('key') key: string,
    @Body() dto: SetModuleEnabledDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.modules.setEnabled(request.user as AuthenticatedUser, id, key, dto.enabled);
  }
}
