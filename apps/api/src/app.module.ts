import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { CenterModulesModule } from './center-modules/center-modules.module';
import { CentersModule } from './centers/centers.module';
import { DbModule } from './db/db.module';
import { DirectoryModule } from './directory/directory.module';
import { EquipmentModule } from './equipment/equipment.module';
import { EventsModule } from './events/events.module';
import { HealthModule } from './health/health.module';
import { LocalAiModule } from './local-ai/local-ai.module';
import { MeetingsModule } from './meetings/meetings.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PublicationsModule } from './publications/publications.module';
import { ReportsModule } from './reports/reports.module';
import { SurveysModule } from './surveys/surveys.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    DbModule,
    AuditModule,
    HealthModule,
    AuthModule,
    UsersModule,
    CentersModule,
    CenterModulesModule,
    DirectoryModule,
    EquipmentModule,
    EventsModule,
    NotificationsModule,
    PublicationsModule,
    ReportsModule,
    SurveysModule,
    MeetingsModule,
    LocalAiModule,
  ],
})
export class AppModule {}
