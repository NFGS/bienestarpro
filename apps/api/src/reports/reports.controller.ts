import {
  Controller,
  Get,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { RequireTotpGuard } from '../auth/require-totp.guard';
import { Roles } from '../auth/roles.decorator';
import type { AppRole } from '../auth/roles.constants';
import { RolesGuard } from '../auth/roles.guard';
import { ModuleEnabledGuard } from '../center-modules/module-enabled.guard';
import { ModuleGate } from '../center-modules/module-gate.decorator';
import { ReportsService } from './reports.service';

const MANAGE_ROLES: AppRole[] = ['superadmin', 'coordinacion'];

interface HeaderReply {
  header(name: string, value: string): unknown;
}

/** M5 — Informes y tablero (RF-41/RF-42). */
@Controller('reports')
@ModuleGate('reports')
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @Roles(...MANAGE_ROLES)
  summary(@Req() request: AuthenticatedRequest) {
    return this.reports.summary(request.user as AuthenticatedUser);
  }

  @Get('summary/export')
  @Roles(...MANAGE_ROLES)
  async export(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) reply: HeaderReply,
  ) {
    const { filename, csv } = await this.reports.exportCsv(
      request.user as AuthenticatedUser,
    );
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${filename}"`);
    return csv;
  }
}
