import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, eq, lte } from 'drizzle-orm';
import { CenterModulesService } from '../center-modules/center-modules.service';
import { DbService } from '../db/db.module';
import { centers, publications, users } from '../db/schema';
import { errorSummary, serializeError } from '../logging/sanitize';
import { PublicationsService } from './publications.service';

/** RF-31: publica las campañas programadas cuya hora ya venció. */
@Injectable()
export class PublicationsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PublicationsScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly publications: PublicationsService,
    private readonly modules: CenterModulesService,
    private readonly db: DbService,
  ) {}

  onModuleInit(): void {
    if (process.env.PUBLICATIONS_SCHEDULER_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.tick(), 60_000);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    try {
      await this.runNow();
    } catch (error) {
      this.logger.error(`Falló la publicación programada: ${errorSummary(error)}`, serializeError(error).stack);
    }
  }

  async runNow(options: { centerIds?: readonly string[] } = {}) {
    const all = await this.db.identityDb.select({ id: centers.id }).from(centers);
    const selected = all.filter((center) =>
      options.centerIds ? options.centerIds.includes(center.id) : true,
    );
    let published = 0;
    for (const center of selected) {
      if (!(await this.modules.isEnabled(center.id, 'publications'))) continue;
      const due = await this.db.withTenant(center.id, (db) =>
        db
          .select({
            id: publications.id,
            authorId: publications.authorId,
            email: users.email,
          })
          .from(publications)
          .innerJoin(users, eq(users.id, publications.authorId))
          .where(
            and(
              eq(publications.centerId, center.id),
              eq(publications.status, 'programada'),
              lte(publications.scheduledAt, new Date()),
            ),
          ),
      );
      for (const item of due) {
        try {
          await this.publications.publish(
            item.id,
            {
              id: item.authorId,
              email: item.email,
              centerId: center.id,
              role: 'coordinacion',
            } as never,
            { fromScheduler: true },
          );
          published += 1;
        } catch (error) {
          this.logger.error(
            `No se pudo publicar la campaña ${item.id}.`,
            serializeError(error).stack,
          );
        }
      }
    }
    return { centers: selected.length, published };
  }
}
