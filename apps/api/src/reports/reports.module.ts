import { Module } from '@nestjs/common';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReportsController } from './reports.controller';
import { ReportsScheduler } from './reports.scheduler';
import { ReportsService } from './reports.service';

@Module({
  imports: [JwtConfigModule, CenterModulesModule, NotificationsModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportsScheduler],
})
export class ReportsModule {}
