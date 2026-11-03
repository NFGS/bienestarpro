import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import type { HealthResponse } from '@bienestarpro/contracts';
import { sql } from 'drizzle-orm';
import { DbService } from '../db/db.module';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DbService) {}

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
