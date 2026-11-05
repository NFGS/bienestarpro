import {
  Controller,
  Get,
  Headers,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { HealthResponse } from '@bienestarpro/contracts';
import { sql } from 'drizzle-orm';
import { DbService } from '../db/db.module';
import { MetricsService } from './metrics.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DbService,
    private readonly metrics: MetricsService,
  ) {}

  /** Liveness: no toca dependencias. */
  @Get()
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      service: 'api',
      version: process.env.npm_package_version ?? '0.1.0',
      timestamp: new Date().toISOString(),
    };
  }

  /** Prometheus: token obligatorio; en producción sin token el endpoint no existe. */
  @Get('metrics')
  getMetrics(@Headers('authorization') authorization?: string): string {
    const token = process.env.METRICS_TOKEN;
    if (!token) {
      if (process.env.NODE_ENV === 'production') {
        throw new NotFoundException();
      }
      return this.metrics.render();
    }
    if (authorization !== `Bearer ${token}`) {
      throw new NotFoundException();
    }
    return this.metrics.render();
  }

  /** Readiness: la API solo recibe tráfico si PostgreSQL responde. */
  @Get('ready')
  async ready(): Promise<{ status: 'ready'; database: 'ok' }> {
    try {
      await this.db.db.execute(sql`select 1`);
      return { status: 'ready', database: 'ok' };
    } catch {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        database: 'unavailable',
      });
    }
  }
}
