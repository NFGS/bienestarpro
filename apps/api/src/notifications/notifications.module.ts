import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { NOTIFICATION_ADAPTERS, buildAdapters } from './adapters';
import { NOTIFICATIONS_CLOCK, SystemClock } from './clock';
import { NotificationsController } from './notifications.controller';
import { NOTIFICATIONS_CONFIG, loadNotificationsConfig } from './notifications.config';
import { NotificationsRelay } from './notifications.relay';
import { NotificationsService } from './notifications.service';

/**
 * M2 Notificaciones. Los adaptadores de canal, el reloj y la configuración de ejecución son
 * proveedores con token para que las pruebas los sustituyan (adaptadores falsos, reloj manual,
 * arrendamientos cortos) sin tocar el código de producción.
 */
@Module({
  imports: [AuditModule, JwtConfigModule, CenterModulesModule],
  controllers: [NotificationsController],
  providers: [
    { provide: NOTIFICATION_ADAPTERS, useFactory: buildAdapters },
    { provide: NOTIFICATIONS_CLOCK, useClass: SystemClock },
    { provide: NOTIFICATIONS_CONFIG, useFactory: () => loadNotificationsConfig() },
    NotificationsService,
    NotificationsRelay,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
