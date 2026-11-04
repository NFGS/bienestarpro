import { ApiOkResponse } from '@nestjs/swagger';
import {
  Body,
  Query,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  CreatePublicationDto,
  PublicationMetricDto,
  SchedulePublicationDto,
  UpdatePublicationDto,
} from './dto/publications.dto';
import { PublicationResponseDto } from '../contracts/response-dtos';
import { PaginationQueryDto } from '../common/pagination.dto';
import { PublicationsService } from './publications.service';

const MANAGE_ROLES: AppRole[] = ['superadmin', 'coordinacion'];

@Controller('publications')
@ModuleGate('publications')
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard)
export class PublicationsController {
  constructor(private readonly publications: PublicationsService) {}

  /**
   * CU-25: cualquier rol autenticado la consulta, pero el servicio entrega a cada uno solo lo
   * suyo: gestión ve todo; el resto, las publicadas dirigidas a su segmento (SEG-16).
   */
  @Get()
  @ApiOkResponse({ type: PublicationResponseDto, isArray: true })
  list(
    @Query() query: PaginationQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.publications.list(request.user as AuthenticatedUser, query);
  }

  @Post()
  @Roles(...MANAGE_ROLES)
  create(
    @Body() dto: CreatePublicationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.publications.create(dto, request.user as AuthenticatedUser);
  }

  @Patch(':id')
  @Roles(...MANAGE_ROLES)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePublicationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.publications.update(id, dto, request.user as AuthenticatedUser);
  }

  /** RF-31: programar una campaña/noticia para publicación automática. */
  @Post(':id/schedule')
  @HttpCode(HttpStatus.OK)
  @Roles(...MANAGE_ROLES)
  schedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SchedulePublicationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.publications.schedule(id, dto.scheduledAt, request.user as AuthenticatedUser);
  }

  /** Publica y difunde al segmento por el hub de notificaciones. */
  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  @Roles(...MANAGE_ROLES)
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.publications.publish(id, request.user as AuthenticatedUser);
  }

  /** CU-26: registra una interacción agregada; solo quien puede leer esa publicación (SEG-16). */
  @Post(':id/metrics')
  @HttpCode(HttpStatus.OK)
  metric(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublicationMetricDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.publications.addMetric(
      id,
      dto,
      request.user as AuthenticatedUser,
    );
  }

  /** Analítica agregada por día: solo gestión (SEG-16). */
  @Get(':id/metrics')
  @Roles(...MANAGE_ROLES)
  metrics(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.publications.metrics(id, request.user as AuthenticatedUser);
  }
}
