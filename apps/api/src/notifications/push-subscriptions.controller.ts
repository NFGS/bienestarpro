import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { RequireTotpGuard } from '../auth/require-totp.guard';
import {
  PushSubscriptionDto,
  RemovePushSubscriptionDto,
} from './dto/notifications.dto';
import { PushSubscriptionsService } from './push-subscriptions.service';

/** M2/RF-23: alta, baja y clave pública de Web Push para la propia cuenta. */
@Controller('me/push-subscriptions')
@UseGuards(JwtAuthGuard, RequireTotpGuard)
export class PushSubscriptionsController {
  constructor(private readonly subscriptions: PushSubscriptionsService) {}

  @Get('public-key')
  publicKey() {
    return this.subscriptions.getPublicKey();
  }

  @Post()
  subscribe(
    @Body() dto: PushSubscriptionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.subscriptions.subscribe(dto, request.user as AuthenticatedUser);
  }

  @Delete()
  remove(
    @Body() dto: RemovePushSubscriptionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.subscriptions.remove(dto, request.user as AuthenticatedUser);
  }
}
