import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { EquipmentRetentionScheduler } from './equipment-retention.scheduler';
import { EquipmentController } from './equipment.controller';
import { EquipmentService } from './equipment.service';

@Module({
  imports: [AuditModule, JwtConfigModule, CenterModulesModule],
  controllers: [EquipmentController],
  providers: [EquipmentService, EquipmentRetentionScheduler],
})
export class EquipmentModule {}
