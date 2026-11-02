import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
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
  CreateEquipmentDto,
  CreateLoanDto,
  UpdateEquipmentStatusDto,
} from './dto/equipment.dto';
import { EquipmentService } from './equipment.service';

const READ_ROLES: AppRole[] = [
  'superadmin',
  'coordinacion',
  'auxiliar',
  'instructor',
  'porteria',
];
const MANAGE_ROLES: AppRole[] = ['superadmin', 'coordinacion', 'porteria'];

/** M3 — Control de equipos portátiles (portería). */
@Controller('equipment')
@ModuleGate('equipment')
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard)
export class EquipmentController {
  constructor(private readonly equipment: EquipmentService) {}

  @Get()
  @Roles(...READ_ROLES)
  list(@Req() request: AuthenticatedRequest) {
    return this.equipment.list(request.user as AuthenticatedUser);
  }

  @Get('loans')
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
