import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  EventsController,
  LearnerDeliveriesController,
} from './events.controller';
import { EventsService } from './events.service';
import { PublicController } from './public.controller';

@Module({
  imports: [AuditModule, JwtConfigModule, CenterModulesModule, NotificationsModule],
  controllers: [EventsController, LearnerDeliveriesController, PublicController],
  providers: [EventsService],
})
export class EventsModule {}
