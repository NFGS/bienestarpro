import { Module } from '@nestjs/common';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [JwtConfigModule, CenterModulesModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
