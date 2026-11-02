import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { RequireTotpGuard } from '../auth/require-totp.guard';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';

/** CU-04 / RF-04: consultar la auditoría (solo lectura, con filtros y paginación). */
@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /** El servicio aplica el alcance: superadmin todo; coordinación solo su centro (403 sin centro). */
  @Get()
  @Roles('superadmin', 'coordinacion')
  list(@Query() query: AuditQueryDto, @Req() request: AuthenticatedRequest) {
    return this.audit.list(request.user as AuthenticatedUser, {
      action: query.action,
      actorId: query.actorId,
      from: query.from,
      to: query.to,
      page: query.page,
      limit: query.limit,
    });
  }
}
