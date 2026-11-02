/**
 * Aprovisionamiento del rol de aplicación (SEG-02).
 *
 * La migración 0005 crea `bienestarpro_app` sin contraseña y sin LOGIN. Este
 * script, que se ejecuta con el rol PROPIETARIO, fija la clave real a partir de
 * APP_DB_PASSWORD y activa LOGIN de forma idempotente. Es el único lugar donde
 * existe la credencial: ni el repositorio ni las migraciones la contienen.
 *
 * Uso:   APP_DB_PASSWORD=... pnpm --filter @bienestarpro/api db:provision
 * Orden: db:migrate -> db:provision -> arrancar la API.
 * Rotación: ver infra/README.md.
 *
 * Variables:
 *   MIGRATIONS_DATABASE_URL  conexión del rol propietario (obligatoria).
 *   APP_DB_PASSWORD          clave del rol de aplicación (obligatoria; con
 *                            NODE_ENV=production, al menos 24 caracteres y sin
 *                            marcadores de ejemplo).
 *
 * Seguridad: la clave y el nombre del rol viajan como parámetros enlazados y el
 * literal de la sentencia lo construye el servidor con format('%I', '%L'); el
 * cliente no concatena SQL. La sentencia ALTER ROLE se ejecuta dentro de un
 * bloque DO, así que no aparece como sentencia de primer nivel en `log_statement`.
 * La clave nunca se imprime.
 */
import postgres from 'postgres';
import type { Sql } from 'postgres';
import {
  EnvValidationError,
  checkAppDbPassword,
  isProductionEnv,
} from '../config/env.validation';
import type { EnvSource } from '../config/env.validation';

/** Rol de aplicación creado por la migración 0005 (sujeto a RLS). */
export const APP_ROLE = 'bienestarpro_app';

export interface ProvisionOptions {
  /** Conexión del rol propietario (puede alterar roles). */
  migrationsUrl: string;
  /** Clave que se fijará al rol de aplicación. */
  password: string;
}

/**
 * Lee y valida las variables del aprovisionamiento. Acumula todos los
 * problemas en un único error.
 */
export function resolveProvisionOptions(env: EnvSource): ProvisionOptions {
  const problems: string[] = [];
  const migrationsUrl = (env.MIGRATIONS_DATABASE_URL ?? '').trim();
  const password = env.APP_DB_PASSWORD ?? '';

  if (migrationsUrl === '') {
    problems.push(
      'MIGRATIONS_DATABASE_URL: falta. Debe apuntar a la base con el rol PROPIETARIO (el que ejecuta db:migrate), no al rol de aplicación.',
    );
  }
  if (password.trim() === '') {
    problems.push(
      'APP_DB_PASSWORD: falta. Es la clave que se fijará al rol de aplicación (la misma que va dentro de DATABASE_URL).',
    );
  } else {
    const problem = checkAppDbPassword(password, isProductionEnv(env));
    if (problem !== undefined) {
      problems.push(`APP_DB_PASSWORD: ${problem}.`);
    }
  }

  if (problems.length > 0) {
    throw new EnvValidationError(problems);
  }
  return { migrationsUrl, password };
}

/**
 * Bloque DO que lee el rol y la clave desde variables de transacción y arma el
 * ALTER ROLE en el servidor. Sin interpolación en el cliente.
 */
const PROVISION_SQL = `
do $$
declare
  target_role text := current_setting('bienestarpro.provision_role');
begin
  if not exists (select 1 from pg_roles where rolname = target_role) then
    raise exception 'El rol % no existe: ejecuta primero db:migrate.', target_role;
  end if;
  execute format(
    'alter role %I with login nosuperuser nobypassrls nocreatedb nocreaterole password %L',
    target_role,
    current_setting('bienestarpro.provision_password')
  );
end
$$
`;

/**
 * Fija la clave del rol y asegura sus atributos (LOGIN, sin superusuario, sin
 * BYPASSRLS, sin CREATEDB ni CREATEROLE). Idempotente.
 *
 * @param client conexión con permisos para alterar roles (rol propietario).
 * @param role   nombre del rol; por defecto el de la aplicación.
 */
export async function provisionAppRole(
  client: Sql,
  password: string,
  role: string = APP_ROLE,
): Promise<void> {
  await client.begin(async (tx) => {
    // `true` = el valor vive solo dentro de esta transacción.
    await tx`select set_config('bienestarpro.provision_role', ${role}, true)`;
    await tx`select set_config('bienestarpro.provision_password', ${password}, true)`;
    // SQL estático, sin valores del usuario: `unsafe` solo evita la preparación del DO.
    await tx.unsafe(PROVISION_SQL);
  });
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile();
  } catch {
    // Sin archivo .env: se usan las variables del entorno.
  }
  const options = resolveProvisionOptions(process.env);
  const client = postgres(options.migrationsUrl, { max: 1, onnotice: () => undefined });
  try {
    await provisionAppRole(client, options.password);
    console.log(
      `Rol ${APP_ROLE} aprovisionado: LOGIN activo, sin superusuario ni BYPASSRLS. La clave no se muestra ni se registra.`,
    );
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    // Solo el mensaje: el objeto de error de postgres.js puede incluir los parámetros de la consulta.
    console.error(error instanceof Error ? error.message : 'Error desconocido al aprovisionar el rol');
    process.exitCode = 1;
  });
}
