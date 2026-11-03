import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PublicationsController } from './publications.controller';
import { PublicationsScheduler } from './publications.scheduler';
import { PublicationsService } from './publications.service';

@Module({
  imports: [AuditModule, JwtConfigModule, CenterModulesModule, NotificationsModule],
  controllers: [PublicationsController],
  providers: [PublicationsService, PublicationsScheduler],
})
export class PublicationsModule {}
