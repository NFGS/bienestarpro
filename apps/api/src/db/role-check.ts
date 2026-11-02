/**
 * Comprobación de arranque del rol de base de datos (recomendación de la auditoría A1).
 *
 * Un superusuario, o un rol con BYPASSRLS, ignora las políticas Row-Level Security
 * incluso con FORCE ROW LEVEL SECURITY: con él, un centro vería los datos de otro. En
 * producción la API se niega a arrancar si su rol es uno de ellos.
 */
import { sql } from 'drizzle-orm';
import type { Database } from './db.module';

export interface DatabaseRoleInfo {
  roleName: string;
  superuser: boolean;
  bypassRls: boolean;
}

export class UnsafeDatabaseRoleError extends Error {
  readonly role: DatabaseRoleInfo;

  constructor(role: DatabaseRoleInfo) {
    const reasons = [
      role.superuser ? 'es superusuario' : undefined,
      role.bypassRls ? 'tiene el atributo BYPASSRLS' : undefined,
    ].filter((reason) => reason !== undefined);
    super(
      `La API está conectada a PostgreSQL con el rol «${role.roleName}», que ${reasons.join(' y ')}. ` +
        'Ese rol ignora las políticas RLS y un centro podría leer los datos de otro. ' +
        'Usa el rol de aplicación (bienestarpro_app) en DATABASE_URL y deja el rol propietario solo para ' +
        'MIGRATIONS_DATABASE_URL; el aprovisionamiento está en infra/README.md (db:migrate y db:provision).',
    );
    this.name = 'UnsafeDatabaseRoleError';
    this.role = role;
  }
}

interface RoleRow {
  role_name: string;
  rolsuper: boolean;
  rolbypassrls: boolean;
}

/** Atributos del rol con el que está conectada la sesión (`current_user`). */
export async function readCurrentDatabaseRole(
  db: Pick<Database, 'execute'>,
): Promise<DatabaseRoleInfo> {
  const rows = (await db.execute(
    sql`select current_user as role_name, rolsuper, rolbypassrls from pg_roles where rolname = current_user`,
  )) as unknown as RoleRow[];
  const row = rows[0];
  if (!row) {
    throw new Error(
      'No se pudo leer el rol de la sesión de PostgreSQL (pg_roles no devolvió datos para current_user).',
    );
  }
  return {
    roleName: row.role_name,
    superuser: row.rolsuper,
    bypassRls: row.rolbypassrls,
  };
}

/** Lanza `UnsafeDatabaseRoleError` si el rol es superusuario o tiene BYPASSRLS. */
export function assertRoleRespectsRls(role: DatabaseRoleInfo): void {
  if (role.superuser || role.bypassRls) {
    throw new UnsafeDatabaseRoleError(role);
  }
}

/** Lee el rol de la sesión y aborta si ignora RLS. Devuelve el rol aceptado. */
export async function assertAppRoleIsRestricted(
  db: Pick<Database, 'execute'>,
): Promise<DatabaseRoleInfo> {
  const role = await readCurrentDatabaseRole(db);
  assertRoleRespectsRls(role);
  return role;
}
