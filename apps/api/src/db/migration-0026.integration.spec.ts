import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const OWNER_URL = process.env.MIGRATIONS_DATABASE_URL;
const MIGRATIONS_DIR = join(__dirname, '..', '..', 'drizzle');
const TARGET = '0026_learner_account_link_consents.sql';

/** Sentencias de una migración, separadas como las separa drizzle-kit. */
function statementsOf(file: string): string[] {
  return readFileSync(join(MIGRATIONS_DIR, file), 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

/**
 * Migración 0026 sobre DATOS HEREDADOS (paquete D1b, hallazgo L4). Corre en una base de datos
 * desechable creada para la prueba: así se pueden sembrar correos sin normalizar (la restricción de
 * 0026 ya no lo permite) sin bloquear las tablas que comparten los demás archivos de pruebas.
 * Necesita el rol propietario con permiso para crear bases de datos (el de CI y el de
 * `verify.sh`); sin él la prueba se omite.
 */
describe.skipIf(!OWNER_URL)('Migración 0026: normaliza correos, vincula cuentas y no pierde datos (D1b, L4)', () => {
  const name = `bp_mig0026_${randomBytes(4).toString('hex')}`;
  let admin: postgres.Sql;
  let scratch: postgres.Sql;
  const ids = {
    centerA: '',
    centerB: '',
    group: '',
    groupB: '',
    ana: '',
    dupLower: '',
  };

  async function apply(file: string, sql: postgres.Sql | postgres.TransactionSql = scratch): Promise<void> {
    for (const statement of statementsOf(file)) {
      await sql.unsafe(statement);
    }
  }

  async function insertLearner(
    sql: postgres.Sql | postgres.TransactionSql,
    center: string,
    group: string,
    document: string,
    email: string | null,
  ): Promise<string> {
    await sql`select set_config('app.centro_id', ${center}, true)`;
    const [row] = await sql<{ id: string }[]>`
      insert into learners (center_id, group_id, document, full_name, email)
      values (${center}, ${group}, ${document}, ${`Aprendiz ${document}`}, ${email})
      returning id`;
    return row.id;
  }

  // El propietario puede ser superusuario (salta RLS): el centro se filtra también de forma explícita.
  const learnersOf = async (center: string) =>
    scratch.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${center}, true)`;
      return tx<{ document: string; email: string | null; user_id: string | null }[]>`
        select document, email, user_id from learners where center_id = ${center} order by document`;
    });

  beforeAll(async () => {
    admin = postgres(OWNER_URL as string, { max: 1, onnotice: () => undefined });
    await admin.unsafe(`create database "${name}"`);
    const url = new URL(OWNER_URL as string);
    url.pathname = `/${name}`;
    scratch = postgres(url.toString(), { max: 1, onnotice: () => undefined });

    const previous = readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith('.sql') && file < TARGET)
      .sort();
    expect(previous.at(-1)).toBe('0025_notifications_source.sql');
    for (const file of previous) {
      await apply(file);
    }

    // Datos heredados (antes de 0026): correos con mayúsculas, espacios y vacíos.
    const [centerA] = await scratch<{ id: string }[]>`insert into centers (name) values ('Centro A') returning id`;
    const [centerB] = await scratch<{ id: string }[]>`insert into centers (name) values ('Centro B') returning id`;
    ids.centerA = centerA.id;
    ids.centerB = centerB.id;
    const [ana] = await scratch<{ id: string }[]>`
      insert into users (center_id, document, email, name, password_hash, role)
      values (${ids.centerA}, '900000001', 'ana@correo.co', 'Ana', 'x', 'aprendiz') returning id`;
    ids.ana = ana.id;
    // Dos cuentas heredadas que solo difieren en mayúsculas: el correo ya no es inequívoco.
    const [dupLower] = await scratch<{ id: string }[]>`
      insert into users (center_id, document, email, name, password_hash, role)
      values (${ids.centerA}, '900000002', 'dup@correo.co', 'Dup', 'x', 'aprendiz') returning id`;
    ids.dupLower = dupLower.id;
    await scratch`
      insert into users (center_id, document, email, name, password_hash, role)
      values (${ids.centerA}, '900000003', 'Dup@Correo.co', 'Dup 2', 'x', 'aprendiz')`;

    await scratch.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${ids.centerA}, true)`;
      const [program] = await tx<{ id: string }[]>`
        insert into programs (center_id, name) values (${ids.centerA}, 'Programa') returning id`;
      const [group] = await tx<{ id: string }[]>`
        insert into groups (center_id, program_id, code, journey)
        values (${ids.centerA}, ${program.id}, 'F-1', 'manana') returning id`;
      ids.group = group.id;
      await insertLearner(tx, ids.centerA, ids.group, '100', '  Ana@Correo.CO ');
      await insertLearner(tx, ids.centerA, ids.group, '101', 'BETO@correo.co');
      await insertLearner(tx, ids.centerA, ids.group, '102', '   ');
      await insertLearner(tx, ids.centerA, ids.group, '103', 'dup@correo.co');
      await insertLearner(tx, ids.centerA, ids.group, '104', null);
    });
    await scratch.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${ids.centerB}, true)`;
      const [program] = await tx<{ id: string }[]>`
        insert into programs (center_id, name) values (${ids.centerB}, 'Programa B') returning id`;
      const [group] = await tx<{ id: string }[]>`
        insert into groups (center_id, program_id, code, journey)
        values (${ids.centerB}, ${program.id}, 'F-B', 'tarde') returning id`;
      ids.groupB = group.id;
      // Mismo correo que la cuenta de Ana, pero en OTRO centro: no se vincula.
      await insertLearner(tx, ids.centerB, ids.groupB, '200', 'ANA@correo.co');
    });
  });

  afterAll(async () => {
    await scratch?.end();
    if (admin) {
      await admin.unsafe(`drop database if exists "${name}" with (force)`);
      await admin.end();
    }
  });

  it('con correos repetidos dentro de un centro se detiene con un mensaje claro, sin datos personales, y no deja nada a medias', async () => {
    const failure = await scratch
      .begin(async (tx) => {
        await insertLearner(tx, ids.centerA, ids.group, '199', 'BETO@Correo.co ');
        await apply(TARGET, tx);
      })
      .catch((error: unknown) => error as Error);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain('0026: hay 1 correo(s) de aprendiz repetido(s) dentro de un mismo centro');
    expect((failure as Error).message).not.toContain('beto');
    // La transacción se revirtió: ni la columna nueva ni el aprendiz repetido quedaron.
    const [column] = await scratch<{ n: number }[]>`
      select count(*)::int as n from information_schema.columns
       where table_name = 'learners' and column_name = 'user_id'`;
    expect(column.n).toBe(0);
    const documents = await scratch.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${ids.centerA}, true)`;
      return tx<{ document: string }[]>`select document from learners`;
    });
    expect(documents.map((row) => row.document)).not.toContain('199');
  });

  it('normaliza los correos centro por centro, vincula solo lo inequívoco del mismo centro y se puede repetir', async () => {
    for (let run = 0; run < 2; run += 1) {
      await apply(TARGET);
      const inA = await learnersOf(ids.centerA);
      expect(inA, `ejecución ${run + 1}`).toEqual([
        { document: '100', email: 'ana@correo.co', user_id: ids.ana },
        { document: '101', email: 'beto@correo.co', user_id: null }, // sin cuenta
        { document: '102', email: null, user_id: null }, // solo espacios = sin correo
        { document: '103', email: 'dup@correo.co', user_id: null }, // dos cuentas posibles: no se adivina
        { document: '104', email: null, user_id: null },
      ]);
      expect(await learnersOf(ids.centerB)).toEqual([
        { document: '200', email: 'ana@correo.co', user_id: null }, // la cuenta de Ana es de otro centro
      ]);
    }
    // El relleno no deja un centro activo en la sesión.
    const [{ setting }] = await scratch<{ setting: string | null }[]>`
      select nullif(current_setting('app.centro_id', true), '') as setting`;
    expect(setting).toBeNull();
    // Y desde ahora la base rechaza un correo sin normalizar.
    await expect(
      scratch.begin((tx) => insertLearner(tx, ids.centerA, ids.group, '105', 'Nuevo@Correo.co')),
    ).rejects.toThrow(/learners_email_normalized/);
  });
});
