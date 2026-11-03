import { randomUUID } from 'node:crypto';
import { InternalServerErrorException, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DbService } from '../db/db.module';
import { programs } from '../db/schema';
import { AuditService } from './audit.service';

const ownerUrl = process.env.MIGRATIONS_DATABASE_URL;

/**
 * SEG-09 / L9: `AuditService.recordIn(db, entry)` escribe la bitácora dentro de la MISMA
 * transacción `withTenant` del llamador. Si la operación se revierte, el rastro también; si el
 * rastro no se puede escribir, la operación se cancela (nunca hay datos sin rastro).
 *
 * El rol de aplicación ya no puede borrar de `audit_log` (migración 0022), así que las filas
 * que crea esta suite se depuran con la conexión del propietario (MIGRATIONS_DATABASE_URL);
 * sin esa variable las pruebas corren igual y los marcadores quedan en la bitácora.
 */
describe('AuditService.recordIn: bitácora atómica con la operación (SEG-09 / L9)', () => {
  const marker = `s2b1.record_in.${randomUUID()}`;
  let dbService: DbService;
  let audit: AuditService;
  let outside: postgres.Sql;
  let owner: postgres.Sql | undefined;
  let centerId: string;

  /** Filas de la bitácora con ese marcador vistas desde OTRA conexión (solo lo confirmado). */
  async function committedRows(action: string): Promise<{ action: string }[]> {
    return outside<{ action: string }[]>`select action from audit_log where action = ${action}`;
  }

  beforeAll(async () => {
    dbService = new DbService();
    audit = new AuditService(dbService);
    outside = postgres(process.env.DATABASE_URL as string, { max: 2 });
    owner = ownerUrl ? postgres(ownerUrl, { max: 1, onnotice: () => undefined }) : undefined;
    const [center] = await outside<{ id: string }[]>`
      insert into centers (name) values (${`Centro auditoría ${marker}`}) returning id`;
    centerId = center.id;
  });

  afterAll(async () => {
    if (owner) {
      await owner`delete from audit_log where action like ${`${marker}%`}`;
    }
    await outside.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${centerId}, true)`;
      await tx`delete from programs where center_id = ${centerId}`;
    });
    await outside`delete from centers where id = ${centerId}`;
    await outside.end();
    await owner?.end();
    await dbService.onApplicationShutdown();
  });

  it('la fila es invisible desde fuera hasta confirmar la transacción y existe después', async () => {
    const action = `${marker}.commit`;
    await dbService.withTenant(centerId, async (db) => {
      await audit.recordIn(db, { action, centerId, actorEmail: 'quien.consulta@bienestarpro.local' });
      // Misma transacción: otra conexión todavía no la ve.
      expect(await committedRows(action)).toHaveLength(0);
    });
    expect(await committedRows(action)).toHaveLength(1);
  });

  it('si la operación se revierte, el rastro también', async () => {
    const action = `${marker}.rollback`;
    await expect(
      dbService.withTenant(centerId, async (db) => {
        await audit.recordIn(db, { action, centerId });
        throw new Error('la operación de negocio falló después de auditar');
      }),
    ).rejects.toThrow('la operación de negocio falló');
    expect(await committedRows(action)).toHaveLength(0);
  });

  it('si no se puede escribir la bitácora lanza 500, revierte lo escrito antes y no registra el correo ni los parámetros', async () => {
    const action = `${marker}.fail`;
    const programName = `Programa que no debe quedar ${marker}`;
    const secretEmail = 'persona.privada.s2b1@bienestarpro.local\u0000';
    const logged: unknown[][] = [];
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation((...args: unknown[]) => {
      logged.push(args);
    });
    try {
      await expect(
        dbService.withTenant(centerId, async (db) => {
          await db.insert(programs).values({ centerId, name: programName });
          // El carácter NUL no cabe en un texto de PostgreSQL: el INSERT de la bitácora falla.
          await audit.recordIn(db, { action, centerId, actorEmail: secretEmail });
          return 'datos devueltos sin rastro';
        }),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    } finally {
      errorSpy.mockRestore();
    }

    // La operación completa se revirtió: el programa no quedó.
    const surviving = await dbService.withTenant(centerId, (db) =>
      db.select().from(programs).where(eq(programs.name, programName)),
    );
    expect(surviving).toHaveLength(0);
    expect(await committedRows(action)).toHaveLength(0);

    // El registro de eventos dejó constancia, sin el correo ni los valores de la consulta.
    expect(logged.length).toBeGreaterThan(0);
    const text = JSON.stringify(logged);
    expect(text).toContain('No se pudo registrar la auditoría dentro de la transacción');
    expect(text).toContain('params: [omitidos]');
    expect(text).not.toContain('persona.privada');
  });

  it('record (mejor esfuerzo) sigue sin interrumpir al llamador cuando la bitácora falla', async () => {
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    try {
      await expect(
        audit.record({ action: `${marker}.best_effort`, actorEmail: 'otro.correo@bienestarpro.local\u0000' }),
      ).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalledTimes(1);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('pagina la bitácora y respeta el centro del actor', async () => {
    const action = `${marker}.pagination`;
    for (let index = 0; index < 3; index += 1) {
      await dbService.withTenant(centerId, (db) =>
        audit.recordIn(db, { action, centerId, actorEmail: `pagina${index}@test.local` }),
      );
    }
    const actor = {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'coordinacion@test.local',
      role: 'coordinacion',
      centerId,
    } as never;
    const first = await audit.list(actor, { action, page: 1, limit: 2 });
    const second = await audit.list(actor, { action, page: 2, limit: 2 });
    expect(first.total).toBe(3);
    expect(first.items).toHaveLength(2);
    expect(second.items).toHaveLength(1);
    expect(first.items.map((row) => row.id)).not.toContain(second.items[0]!.id);
  });
})
