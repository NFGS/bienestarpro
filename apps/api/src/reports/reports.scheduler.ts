import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { and, eq, gte, inArray } from 'drizzle-orm';
import { CenterModulesService } from '../center-modules/center-modules.service';
import { DbService } from '../db/db.module';
import { centers, notifications, users } from '../db/schema';
import { serializeError } from '../logging/sanitize';
import { NotificationsService } from '../notifications/notifications.service';
import { ReportsService } from './reports.service';

/**
 * Envío programado del informe consolidado (RF-41). No crea un motor de plantillas ni un adjunto:
 * genera el resumen del centro y lo encola por el hub de notificaciones (correo/WhatsApp/push según
 * preferencias y consentimiento). Se apaga por defecto en pruebas y se puede desactivar en
 * despliegues con `REPORTS_SCHEDULER_ENABLED=false`.
 */
@Injectable()
export class ReportsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReportsScheduler.name);
  private timer?: NodeJS.Timeout;
  private lastRunDate: string | null = null;

  constructor(
    private readonly reports: ReportsService,
    private readonly notifications: NotificationsService,
    private readonly modules: CenterModulesService,
    private readonly db: DbService,
  ) {}

  onModuleInit(): void {
    if (process.env.REPORTS_SCHEDULER_ENABLED === 'false') {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, 60 * 60 * 1000);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  private async tick(): Promise<void> {
    const hour = Number(process.env.REPORTS_SCHEDULE_HOUR ?? '7');
    const now = new Date();
    const key = now.toISOString().slice(0, 10);
    if (now.getHours() !== hour || this.lastRunDate === key) {
      return;
    }
    try {
      await this.runScheduled();
      this.lastRunDate = key;
    } catch (error) {
      this.logger.error(
        'Falló el envío programado de informes.',
        serializeError(error).stack,
      );
    }
  }

  /**
   * Una pasada del informe. `centerIds` y `force` existen para pruebas y operación manual; sin
   * opciones recorre todos los centros y respeta la compuerta del módulo.
   */
  async runScheduled(
    options: { centerIds?: readonly string[]; force?: boolean } = {},
  ): Promise<{ centers: number; queued: number }> {
    if (!options.force) {
      const key = new Date().toISOString().slice(0, 10);
      if (this.lastRunDate === key) {
        return { centers: 0, queued: 0 };
      }
    }
    const centerRows = options.centerIds
      ? await this.db.identityDb
          .select({ id: centers.id, name: centers.name })
          .from(centers)
          .where(inArray(centers.id, [...options.centerIds]))
      : await this.db.identityDb.select({ id: centers.id, name: centers.name }).from(centers);

    let queued = 0;
    let processed = 0;
    for (const center of centerRows) {
      if (!(await this.modules.isEnabled(center.id, 'reports'))) {
        continue;
      }
      const coordinators = await this.db.withTenant(center.id, (db) =>
        db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(and(eq(users.centerId, center.id), eq(users.role, 'coordinacion'))),
      );
      if (coordinators.length === 0) {
        continue;
      }
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const [alreadyQueued] = await this.db.withTenant(center.id, (db) =>
        db
          .select({ id: notifications.id })
          .from(notifications)
          .where(
            and(
              eq(notifications.centerId, center.id),
              eq(notifications.sourceType, 'report'),
              eq(notifications.sourceId, center.id),
              gte(notifications.createdAt, startOfDay),
            ),
          )
          .limit(1),
      );
      if (alreadyQueued) {
        continue;
      }
      const summary = await this.reports.summaryForCenter(center.id);
      const result = await this.notifications.enqueue({
        centerId: center.id,
        eventType: 'informe_periodico',
        source: { type: 'report', id: center.id },
        recipients: coordinators.map((person) => ({
          userId: person.id,
          name: person.name,
          email: person.email,
        })),
        payload: {
          detail: `Informe consolidado de «${center.name}»: ${summary.learners.active} aprendices activos, ${summary.groups.active} fichas activas, ${summary.surveys.responses} respuestas y ${summary.notifications.sent} notificaciones enviadas.`,
          critical: false,
          report: {
            generatedAt: summary.generatedAt,
            learners: summary.learners,
            groups: summary.groups,
            surveys: summary.surveys,
            notifications: summary.notifications,
          },
        },
      });
      queued += result.queued;
      processed += 1;
    }
    return { centers: processed, queued };
  }
}
