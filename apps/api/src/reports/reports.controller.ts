import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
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
import { PlanillaExportQueryDto } from './dto/reports.dto';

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

  @Get('comparison')
  @Roles(...MANAGE_ROLES)
  comparison(
    @Req() request: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reports.comparison(request.user as AuthenticatedUser, from, to);
  }

  /** RF-40/CU-34: planilla de un evento (XLSX/PDF), con compuerta de M1. */
  @Get('events/:id/export')
  @Roles(...MANAGE_ROLES)
  @ModuleGate('snacks')
  async exportEventPlanilla(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PlanillaExportQueryDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) reply: HeaderReply,
  ) {
    const file = await this.reports.exportEventPlanilla(
      id,
      query.format,
      request.user as AuthenticatedUser,
    );
    reply.header('Content-Type', file.contentType);
    reply.header('Content-Disposition', `attachment; filename="${file.filename}"`);
    return file.buffer;
  }

  @Get('summary/export')
  @Roles(...MANAGE_ROLES)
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

  @Get('summary/export.xlsx')
  @Roles(...MANAGE_ROLES)
  async exportXlsx(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) reply: HeaderReply,
  ) {
    const { filename, buffer } = await this.reports.exportXlsx(
      request.user as AuthenticatedUser,
    );
    reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    reply.header('Content-Disposition', `attachment; filename="${filename}"`);
    return buffer;
  }

  @Get('summary/export.pdf')
  @Roles(...MANAGE_ROLES)
  async exportPdf(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) reply: HeaderReply,
  ) {
    const { filename, buffer } = await this.reports.exportPdf(
      request.user as AuthenticatedUser,
    );
    reply.header('Content-Type', 'application/pdf');
    reply.header('Content-Disposition', `attachment; filename="${filename}"`);
    return buffer;
  }
}
