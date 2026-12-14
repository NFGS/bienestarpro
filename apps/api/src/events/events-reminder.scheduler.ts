import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, eq, inArray, isNull, lte } from 'drizzle-orm';
import { CenterModulesService } from '../center-modules/center-modules.service';
import { DbService } from '../db/db.module';
import { centers, eventParticipants, events, learners } from '../db/schema';
import { errorSummary, serializeError } from '../logging/sanitize';
import { NotificationsService } from '../notifications/notifications.service';

/** RF-27: recordatorios de eventos a los convocados que aún no han recibido. */
@Injectable()
export class EventsReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventsReminderScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly notifications: NotificationsService,
    private readonly modules: CenterModulesService,
    private readonly db: DbService,
  ) {}

  onModuleInit(): void {
    if (process.env.EVENTS_REMINDER_SCHEDULER_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.tick(), 60_000);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    try {
      await this.runNow();
    } catch (error) {
      this.logger.error(`Falló el recordatorio de eventos: ${errorSummary(error)}`, serializeError(error).stack);
    }
  }

  async runNow(options: { centerIds?: readonly string[] } = {}) {
    const all = await this.db.identityDb.select({ id: centers.id }).from(centers);
    const selected = all.filter((center) =>
      options.centerIds ? options.centerIds.includes(center.id) : true,
    );
    let reminders = 0;
    for (const center of selected) {
      if (!(await this.modules.isEnabled(center.id, 'snacks'))) continue;
      const due = await this.db.withTenant(center.id, (db) =>
        db
          .select()
          .from(events)
          .where(
            and(
              eq(events.centerId, center.id),
              eq(events.status, 'activo'),
              lte(events.reminderAt, new Date()),
              isNull(events.reminderSentAt),
            ),
          ),
      );
      for (const event of due) {
        const recipients = await this.db.withTenant(center.id, (db) =>
          db
            .select({
              learnerId: eventParticipants.learnerId,
              name: learners.fullName,
              email: learners.email,
            })
            .from(eventParticipants)
            .innerJoin(learners, eq(learners.id, eventParticipants.learnerId))
            .where(
              and(
                eq(eventParticipants.eventId, event.id),
                inArray(eventParticipants.status, ['convocado', 'confirmado']),
              ),
            ),
        );
        await this.notifications.enqueue({
          centerId: center.id,
          eventType: 'evento_recordatorio',
          source: { type: 'event', id: event.id },
          recipients,
          payload: {
            detail: `Recordatorio: refrigerios del ${event.date}, jornada ${event.journey}.`,
            critical: false,
          },
        });
        await this.db.withTenant(center.id, (db) =>
          db
            .update(events)
            .set({ reminderSentAt: new Date() })
            .where(and(eq(events.id, event.id), isNull(events.reminderSentAt))),
        );
        reminders += 1;
      }
    }
    return { centers: selected.length, reminders };
  }
}
