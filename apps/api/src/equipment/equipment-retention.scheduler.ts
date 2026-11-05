import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { CenterModulesService } from '../center-modules/center-modules.service';
import { DbService } from '../db/db.module';
import { centers } from '../db/schema';
import { serializeError } from '../logging/sanitize';
import { EquipmentService } from './equipment.service';

/**
 * Purga diaria de visitantes según la retención configurada (M3/E8).
 * Solo procesa centros con el módulo `equipment` activo. Se apaga en pruebas y puede
 * desactivarse con `VISITORS_RETENTION_SCHEDULER_ENABLED=false`.
 */
@Injectable()
export class EquipmentRetentionScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EquipmentRetentionScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly equipment: EquipmentService,
    private readonly modules: CenterModulesService,
    private readonly db: DbService,
  ) {}

  onModuleInit(): void {
    if (process.env.VISITORS_RETENTION_SCHEDULER_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.tick(), 24 * 60 * 60 * 1000);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    try {
      await this.runNow();
    } catch (error) {
      this.logger.error(
        'Falló la purga programada de visitantes.',
        serializeError(error).stack,
      );
    }
  }

  async runNow(options: { centerIds?: readonly string[] } = {}) {
    const rows = options.centerIds
      ? await this.db.identityDb
          .select({ id: centers.id })
          .from(centers)
          .where(inArray(centers.id, [...options.centerIds]))
      : await this.db.identityDb.select({ id: centers.id }).from(centers);
    let deleted = 0;
    let centersProcessed = 0;
    for (const center of rows) {
      if (!(await this.modules.isEnabled(center.id, 'equipment'))) continue;
      const result = await this.equipment.purgeForCenter(center.id);
      deleted += result.deleted;
      centersProcessed += 1;
    }
    return { centers: centersProcessed, deleted };
  }
}
