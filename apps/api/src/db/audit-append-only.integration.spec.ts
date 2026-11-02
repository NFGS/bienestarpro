import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ownerUrl = process.env.MIGRATIONS_DATABASE_URL;
const appUrl = process.env.DATABASE_URL;

/** Señal interna: la sentencia SÍ se ejecutó y la transacción de la prueba se revierte. */
class StatementWasAllowed extends Error {}

/**
 * Migración 0022 (SEG-09 / L9 y SEG-21): la bitácora es de solo inserción para el rol de
 * aplicación y las funciones SECURITY DEFINER fijan `search_path = public, pg_temp`.
 *
 * Regla de estas pruebas: el rol de aplicación NUNCA limpia `audit_log`; lo que insertan
 * se depura con la conexión del propietario (MIGRATIONS_DATABASE_URL), que es quien hace
 * el mantenimiento de la bitácora (archivado, retención).
 */
describe.skipIf(!ownerUrl || !appUrl)(
  'audit_log de solo inserción y funciones SECURITY DEFINER (migración 0022)',
  () => {
    const marker = `s2b1.append_only.${randomUUID()}`;
    let app: postgres.Sql;
    let owner: postgres.Sql;
    let rowId: string;

    /**
     * Ejecuta la sentencia con el rol de aplicación dentro de una transacción que siempre se
     * revierte: si el permiso faltara, la prueba falla sin dañar las filas de otras suites.
     * Devuelve el error de PostgreSQL, o `'permitido'` si la sentencia se pudo ejecutar.
     */
    async function attemptAsApp(statement: string): Promise<{ code?: string } | 'permitido'> {
      try {
        await app.begin(async (tx) => {
          await tx.unsafe(statement);
          throw new StatementWasAllowed();
        });
      } catch (error) {
        return error instanceof StatementWasAllowed ? 'permitido' : (error as { code?: string });
      }
      return 'permitido';
    }

    beforeAll(async () => {
      app = postgres(appUrl as string, { max: 1, onnotice: () => undefined });
      owner = postgres(ownerUrl as string, { max: 1, onnotice: () => undefined });
      const [row] = await app<{ id: string }[]>`
        insert into audit_log (action, detail) values (${marker}, ${app.json({ probe: true })}) returning id`;
      rowId = row.id;
    });

    afterAll(async () => {
      await owner`delete from audit_log where action = ${marker}`;
      await app.end();
      await owner.end();
    });

    it('el rol de aplicación sigue pudiendo insertar y leer la bitácora (RF-04)', async () => {
      const rows = await app`select action from audit_log where id = ${rowId}`;
      expect(rows).toHaveLength(1);
      expect(rows[0].action).toBe(marker);
    });

    it('sus privilegios sobre audit_log son exactamente INSERT y SELECT', async () => {
      const [privileges] = await app<{ [key: string]: boolean }[]>`
        select
          has_table_privilege('bienestarpro_app', 'public.audit_log', 'INSERT') as insert_ok,
          has_table_privilege('bienestarpro_app', 'public.audit_log', 'SELECT') as select_ok,
          has_table_privilege('bienestarpro_app', 'public.audit_log', 'UPDATE') as update_ok,
          has_table_privilege('bienestarpro_app', 'public.audit_log', 'DELETE') as delete_ok,
          has_table_privilege('bienestarpro_app', 'public.audit_log', 'TRUNCATE') as truncate_ok`;
      expect(privileges).toEqual({
        insert_ok: true,
        select_ok: true,
        update_ok: false,
        delete_ok: false,
        truncate_ok: false,
      });
    });

    it('rechaza UPDATE con «permission denied» y la fila queda intacta', async () => {
      const result = await attemptAsApp(
        `update audit_log set action = 'alterado', detail = '{}'::jsonb where id = '${rowId}'`,
      );
      expect(result).toMatchObject({ code: '42501' });
      const [row] = await owner`select action from audit_log where id = ${rowId}`;
      expect(row.action).toBe(marker);
    });

    it('rechaza DELETE con «permission denied» y la fila sigue ahí', async () => {
      expect(await attemptAsApp(`delete from audit_log where id = '${rowId}'`)).toMatchObject({
        code: '42501',
      });
      expect(await attemptAsApp('delete from audit_log')).toMatchObject({ code: '42501' });
      const rows = await owner`select id from audit_log where id = ${rowId}`;
      expect(rows).toHaveLength(1);
    });

    it('rechaza TRUNCATE con «permission denied»', async () => {
      expect(await attemptAsApp('truncate table audit_log')).toMatchObject({ code: '42501' });
    });

    it('el propietario sí puede depurar la bitácora (mantenimiento fuera de la API)', async () => {
      const copy = `${marker}.mantenimiento`;
      await app`insert into audit_log (action) values (${copy})`;
      const removed = await owner`delete from audit_log where action = ${copy} returning id`;
      expect(removed).toHaveLength(1);
    });

    describe('SEG-21: search_path fijo con pg_temp al final', () => {
      it('toda función SECURITY DEFINER de public lo fija, con public primero y pg_temp al final', async () => {
        const functions = await owner<{ proname: string; proconfig: string[] | null }[]>`
          select p.proname, p.proconfig
            from pg_proc p
            join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef
           order by p.proname`;
        expect(functions.map((fn) => fn.proname)).toEqual(
          expect.arrayContaining([
            'claim_due_meeting_reminders',
            'claim_pending_outbox',
            'confirm_event_participation',
          ]),
        );
        for (const fn of functions) {
          const setting = (fn.proconfig ?? []).find((entry) => entry.startsWith('search_path='));
          expect(setting, `${fn.proname} no fija search_path`).toBeDefined();
          const schemas = (setting as string)
            .slice('search_path='.length)
            .split(',')
            .map((schema) => schema.trim());
          expect(schemas[0], fn.proname).toBe('public');
          expect(schemas.at(-1), fn.proname).toBe('pg_temp');
        }
      });

      it('una tabla temporal con el nombre de una tabla real no suplanta a event_participants en confirm_event_participation', async () => {
        // Con `search_path = public` (sin pg_temp) PostgreSQL busca PRIMERO en el esquema
        // temporal de la sesión: la función habría confirmado un token que solo existe en la
        // tabla temporal que creó quien la invoca.
        const forgedToken = randomUUID();
        const outcome = await app.begin(async (tx) => {
          await tx.unsafe(
            'create temp table event_participants (like public.event_participants including defaults) on commit drop',
          );
          await tx`
            insert into pg_temp.event_participants (center_id, event_id, learner_id, qr_token)
            values (${randomUUID()}, ${randomUUID()}, ${randomUUID()}, ${forgedToken})`;
          const [row] = await tx<{ outcome: string }[]>`
            select outcome from confirm_event_participation(${forgedToken}::uuid, true)`;
          return row.outcome;
        });
        expect(outcome).toBe('token_not_found');
      });
    });
  },
);
