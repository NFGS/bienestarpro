import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DirectoryController } from './directory.controller';
import { DirectoryService } from './directory.service';
import { EmergencyContactsService } from './emergency-contacts.service';

/**
 * M9 Fichas por jornada. Importa M2 (núcleo, siempre activo) para cancelar los avisos pendientes de
 * un aprendiz al revocar su consentimiento o retirarlo, en la misma transacción (D1b).
 */
@Module({
  imports: [AuditModule, JwtConfigModule, CenterModulesModule, NotificationsModule],
  controllers: [DirectoryController],
  providers: [DirectoryService, EmergencyContactsService],
})
export class DirectoryModule {}
