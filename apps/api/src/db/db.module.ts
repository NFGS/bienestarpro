import {
  Global,
  Injectable,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import { identityDatabaseUrl } from './identity-url';
import * as schema from './schema';

export type Database = PostgresJsDatabase<typeof schema>;

const DEFAULT_POOL_MAX = 10;

/**
 * Tamaño del pool de conexiones: `DATABASE_POOL_MAX` (entero ≥ 1; por defecto 10). Cada transacción
 * `withTenant` retiene UNA conexión hasta terminar, así que ninguna operación debe pedir una segunda
 * mientras tiene la primera abierta: con un pool de 1 se vería como un bloqueo. Las pruebas de
 * fiabilidad del hub de notificaciones lo reducen a 1 para demostrarlo.
 */
export function databasePoolMax(env: Readonly<Record<string, string | undefined>> = process.env): number {
  const value = Number(env.DATABASE_POOL_MAX);
  return Number.isInteger(value) && value >= 1 ? value : DEFAULT_POOL_MAX;
}

/**
 * Conexión única a PostgreSQL (drizzle + postgres.js).
 * Cierra el pool al apagar la aplicación (evita procesos colgados en pruebas).
 */
@Injectable()
export class DbService implements OnApplicationShutdown {
  readonly db: Database;
  /** Pool separado que solo usan los servicios de identidad (RLS de `users`). */
  readonly identityDb: Database;
  private readonly client: Sql;
  private readonly identityClient: Sql;

  constructor() {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('DATABASE_URL no está definida (revisa apps/api/.env)');
    }
    this.client = postgres(url, { max: databasePoolMax() });
    this.identityClient = postgres(identityDatabaseUrl(url), { max: 4 });
    this.db = drizzle(this.client, { schema });
    this.identityDb = drizzle(this.identityClient, { schema });
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.client.end(), this.identityClient.end()]);
  }

  /**
   * Ejecuta una operación en una transacción con el contexto de centro activo
   * (`app.centro_id`), requisito de las políticas RLS de las tablas
   * multi-tenant (ADR-0003 / ADR-0016 D2). Sin contexto, las políticas no
   * dejan ver ni escribir filas.
   */
  async withTenant<T>(
    centerId: string,
    fn: (db: Database) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('app.centro_id', ${centerId}, true)`,
      );
      return fn(tx as unknown as Database);
    });
  }
}

@Global()
@Module({
  providers: [DbService],
  exports: [DbService],
})
export class DbModule {}
