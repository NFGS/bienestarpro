import { ApiOkResponse } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import {
  ChangeEquipmentOwnerDto,
  CreateEquipmentDto,
  CreateKioskEntryDto,
  CreateKioskExitDto,
  CreateLoanDto,
  UpdateEquipmentStatusDto,
  UpsertVisitorDto,
} from './dto/equipment.dto';
import { PaginationQueryDto } from '../common/pagination.dto';
import { EquipmentLoanResponseDto, EquipmentResponseDto } from '../contracts/response-dtos';
import { EquipmentService } from './equipment.service';

const READ_ROLES: AppRole[] = [
  'superadmin',
  'coordinacion',
  'auxiliar',
  'instructor',
  'porteria',
];
const MANAGE_ROLES: AppRole[] = ['superadmin', 'coordinacion', 'porteria'];

interface HeaderReply {
  header(name: string, value: string): unknown;
}

/** M3 — Control de equipos portátiles (portería). */
@Controller('equipment')
@ModuleGate('equipment')
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard)
export class EquipmentController {
  constructor(private readonly equipment: EquipmentService) {}

  @Get()
  @ApiOkResponse({ type: EquipmentResponseDto, isArray: true })
  @Roles(...READ_ROLES)
  list(
    @Query() query: PaginationQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.list(request.user as AuthenticatedUser, query);
  }

  @Get('kiosk/inside')
  @Roles(...READ_ROLES)
  inside(@Req() request: AuthenticatedRequest) {
    return this.equipment.inside(request.user as AuthenticatedUser);
  }

  @Get('history')
  @Roles(...READ_ROLES)
  history(
    @Req() request: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('owner') owner?: string,
    @Query('serial') serial?: string,
    @Query('status') status?: string,
  ) {
    return this.equipment.history(request.user as AuthenticatedUser, {
      from,
      to,
      owner,
      serial,
      status,
    });
  }

  @Get('report')
  @Roles(...READ_ROLES)
  async report(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) reply: HeaderReply,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { filename, csv } = await this.equipment.reportCsv(
      request.user as AuthenticatedUser,
      from,
      to,
    );
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${filename}"`);
    return csv;
  }

  @Get('visitors')
  @Roles(...READ_ROLES)
  visitors(@Req() request: AuthenticatedRequest) {
    return this.equipment.listVisitors(request.user as AuthenticatedUser);
  }

  @Post('kiosk/entry')
  @Roles(...MANAGE_ROLES)
  kioskEntry(
    @Body() dto: CreateKioskEntryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.kioskEntry(dto, request.user as AuthenticatedUser);
  }

  @Post('kiosk/exit')
  @Roles(...MANAGE_ROLES)
  kioskExit(
    @Body() dto: CreateKioskExitDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.kioskExit(dto, request.user as AuthenticatedUser);
  }

  @Post('visitors')
  @Roles(...MANAGE_ROLES)
  upsertVisitor(
    @Body() dto: UpsertVisitorDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.upsertVisitor(dto, request.user as AuthenticatedUser);
  }

  @Get('loans')
  @ApiOkResponse({ type: EquipmentLoanResponseDto, isArray: true })
  @Roles(...READ_ROLES)
  loans(
    @Req() request: AuthenticatedRequest,
    @Query('status') status?: string,
  ) {
    return this.equipment.loans(request.user as AuthenticatedUser, status);
  }

  @Post()
  @Roles(...MANAGE_ROLES)
  create(
    @Body() dto: CreateEquipmentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.create(dto, request.user as AuthenticatedUser);
  }

  @Patch(':id/owner')
  @Roles(...MANAGE_ROLES)
  owner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeEquipmentOwnerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.changeOwner(id, dto, request.user as AuthenticatedUser);
  }

  @Delete('visitors/expired')
  @Roles(...MANAGE_ROLES)
  purgeVisitors(@Req() request: AuthenticatedRequest) {
    return this.equipment.purgeExpiredVisitors(
      request.user as AuthenticatedUser,
    );
  }

  @Patch(':id/status')
  @Roles(...MANAGE_ROLES)
  status(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEquipmentStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.updateStatus(
      id,
      dto,
      request.user as AuthenticatedUser,
    );
  }

  @Post(':id/loans')
  @Roles(...MANAGE_ROLES)
  loan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateLoanDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.loan(id, dto, request.user as AuthenticatedUser);
  }

  @Post('loans/:loanId/return')
  @HttpCode(HttpStatus.OK)
  @Roles(...MANAGE_ROLES)
  returnLoan(
    @Param('loanId', ParseUUIDPipe) loanId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.equipment.returnLoan(
      loanId,
      request.user as AuthenticatedUser,
    );
  }
}
