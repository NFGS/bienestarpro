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
  ClassifyAiDto,
  CreateAiDocumentDto,
  QueryAiDto,
  ReindexAiDocumentDto,
} from './dto/local-ai.dto';
import { AiDocumentResponseDto } from '../contracts/response-dtos';
import { LocalAiService } from './local-ai.service';

const MANAGE_ROLES: AppRole[] = ['superadmin', 'coordinacion'];

/**
 * M11 — IA Local (RF-43 a RF-46). La compuerta del módulo se aplica a todas las rutas; la
 * consulta y la clasificación están disponibles para cualquier persona autenticada, mientras
 * que la base documental solo la administra coordinación/superadmin.
 */
@Controller('ai')
@ModuleGate('local_ai')
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard)
export class LocalAiController {
  constructor(private readonly localAi: LocalAiService) {}

  @Get('documents')
  @ApiOkResponse({ type: AiDocumentResponseDto, isArray: true })
  @Roles(...MANAGE_ROLES)
  documents(@Req() request: AuthenticatedRequest) {
    return this.localAi.listDocuments(request.user as AuthenticatedUser);
  }

  @Post('documents')
  @Roles(...MANAGE_ROLES)
  createDocument(
    @Body() dto: CreateAiDocumentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.localAi.createDocument(dto, request.user as AuthenticatedUser);
  }

  @Patch('documents/:id')
  @Roles(...MANAGE_ROLES)
  reindexDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReindexAiDocumentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.localAi.reindexDocument(id, dto, request.user as AuthenticatedUser);
  }

  @Delete('documents/:id')
  @Roles(...MANAGE_ROLES)
  removeDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.localAi.removeDocument(id, request.user as AuthenticatedUser);
  }

  @Post('query')
  @HttpCode(HttpStatus.OK)
  query(@Body() dto: QueryAiDto, @Req() request: AuthenticatedRequest) {
    return this.localAi.query(dto, request.user as AuthenticatedUser);
  }

  @Post('classify')
  @HttpCode(HttpStatus.OK)
  @Roles(...MANAGE_ROLES)
  classify(@Body() dto: ClassifyAiDto, @Req() request: AuthenticatedRequest) {
    return this.localAi.classify(dto, request.user as AuthenticatedUser);
  }
}
