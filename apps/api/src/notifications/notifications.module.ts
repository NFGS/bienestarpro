import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { NOTIFICATION_ADAPTERS, buildAdapters } from './adapters';
import { DbService } from '../db/db.module';
import { NOTIFICATIONS_CLOCK, SystemClock } from './clock';
import { NotificationsController } from './notifications.controller';
import { PushSubscriptionsController } from './push-subscriptions.controller';
import { PushSubscriptionsService } from './push-subscriptions.service';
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
  controllers: [NotificationsController, PushSubscriptionsController],
  providers: [
    {
      provide: NOTIFICATION_ADAPTERS,
      useFactory: (db: DbService) => buildAdapters(db),
      inject: [DbService],
    },
    { provide: NOTIFICATIONS_CLOCK, useClass: SystemClock },
    { provide: NOTIFICATIONS_CONFIG, useFactory: () => loadNotificationsConfig() },
    NotificationsService,
    PushSubscriptionsService,
    NotificationsRelay,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
