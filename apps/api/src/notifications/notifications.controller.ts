import { ApiOkResponse } from '@nestjs/swagger';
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
  Put,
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
  CreateTemplateDto,
  NotificationsBySourceQueryDto,
  NotificationReceiptDto,
  PreferencesDto,
  UpdateTemplateDto,
} from './dto/notifications.dto';
import { NotificationResponseDto } from '../contracts/response-dtos';
import { NotificationsService } from './notifications.service';

const MANAGE_ROLES: AppRole[] = ['superadmin', 'coordinacion'];
const ACUSES_ROLES: AppRole[] = ['superadmin', 'coordinacion', 'auxiliar'];

/**
 * M2 Notificaciones (núcleo, sin compuerta). La excepción es `GET /events/:id/notifications`: son
 * los acuses de un evento de refrigerios, así que pertenece a M1 (`snacks`) y lleva `@ModuleGate`
 * a nivel de método. `ModuleEnabledGuard` va en la clase y no afecta a las demás rutas.
 */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** CU-19 / RF-23: plantillas versionadas de mensajes. */
  @Get('notification-templates')
  @Roles(...MANAGE_ROLES)
  listTemplates(@Req() request: AuthenticatedRequest) {
    return this.notifications.listTemplates(
      request.user as AuthenticatedUser,
    );
  }

  @Post('notification-templates')
  @Roles(...MANAGE_ROLES)
  createTemplate(
    @Body() dto: CreateTemplateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.notifications.createTemplate(
      dto,
      request.user as AuthenticatedUser,
    );
  }

  @Patch('notification-templates/:id')
  @Roles(...MANAGE_ROLES)
  updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTemplateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.notifications.updateTemplate(
      id,
      dto,
      request.user as AuthenticatedUser,
    );
  }

  /** CU-20 / RF-24: preferencias propias de notificación. */
  @Get('me/notification-preferences')
  getPreferences(@Req() request: AuthenticatedRequest) {
    return this.notifications.getMyPreferences(
      request.user as AuthenticatedUser,
    );
  }

  @Put('me/notification-preferences')
  updatePreferences(
    @Body() dto: PreferencesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.notifications.updateMyPreferences(
      dto,
      request.user as AuthenticatedUser,
    );
  }

  /** RF-26: registrar acuse de entrega o lectura. */
  @Post('notifications/:id/receipt')
  @HttpCode(HttpStatus.OK)
  @Roles(...MANAGE_ROLES)
  receipt(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NotificationReceiptDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.notifications.registerReceipt(
      id,
      dto.status,
      request.user as AuthenticatedUser,
    );
  }

  /**
   * CU-21 / RF-26: acuses de los avisos de un origen (publicación, encuesta, reunión o evento).
   * Es del núcleo M2: no depende de M1 ni de ningún módulo opcional. Solo gestión.
   */
  @Get('notifications')
  @Roles(...MANAGE_ROLES)
  listBySource(
    @Query() query: NotificationsBySourceQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.notifications.listBySource(
      request.user as AuthenticatedUser,
      query.sourceType,
      query.sourceId,
      query,
    );
  }

  /**
   * CU-21 / RF-26: acuses de entrega de las notificaciones de un evento. Delega en
   * `GET /notifications` con el origen `event`; sigue en M1 (`snacks`).
   */
  @Get('events/:id/notifications')
  @ApiOkResponse({ type: NotificationResponseDto, isArray: true })
  @Roles(...ACUSES_ROLES)
  @ModuleGate('snacks')
  listEventNotifications(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.notifications.listEventNotifications(
      request.user as AuthenticatedUser,
      eventId,
    );
  }
}
