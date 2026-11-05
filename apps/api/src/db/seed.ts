/**
 * Seed de la base de datos (SEG-01): sin credenciales por defecto.
 *
 * Modo normal (primer arranque de un entorno): crea el centro inicial y el
 * administrador de la plataforma (rol superadmin, asociado a ese centro) a
 * partir de variables de entorno. Nunca imprime la contraseña. Es idempotente:
 * si ya existe un usuario con ese correo o documento, no lo modifica.
 *
 *   BOOTSTRAP_ADMIN_EMAIL     correo del administrador (obligatoria)
 *   BOOTSTRAP_ADMIN_DOCUMENT  documento, 6 a 20 caracteres (obligatoria)
 *   BOOTSTRAP_ADMIN_PASSWORD  contraseña inicial, mínimo 12 caracteres (obligatoria)
 *   BOOTSTRAP_ADMIN_NAME      nombre visible (opcional)
 *   BOOTSTRAP_CENTER_NAME     centro inicial; se crea si no existe. Opcional solo
 *                             cuando la base ya tiene centros (se usa el más antiguo).
 *
 * Modo demostración (`--demo`): crea un centro y una cuenta de coordinación
 * sintéticas para desarrollo y evidencias. La contraseña NO está en el código:
 * se toma de DEMO_PASSWORD (mismas reglas de calidad que la del administrador) y
 * los scripts de evidencia la reciben como EVIDENCE_PASSWORD. Se rechaza siempre
 * con NODE_ENV=production.
 *
 *   DEMO_PASSWORD             contraseña de la cuenta demo (obligatoria con --demo)
 *
 * Con NODE_ENV=production el seed se niega a ejecutarse salvo que se declare
 * ALLOW_PRODUCTION_SEED=true (pensado para el primer despliegue real).
 *
 * Uso:
 *   BOOTSTRAP_ADMIN_EMAIL=... BOOTSTRAP_ADMIN_DOCUMENT=... BOOTSTRAP_ADMIN_PASSWORD=... \
 *     pnpm --filter @bienestarpro/api db:seed
 *   DEMO_PASSWORD=... pnpm --filter @bienestarpro/api db:seed -- --demo   # solo desarrollo
 */
import { hash } from 'argon2';
import { asc, eq, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { isProductionEnv } from '../config/env.validation';
import type { EnvSource } from '../config/env.validation';
import {
  describeLowQuality,
  detectLowQualitySecret,
} from '../config/secret-quality';
import { identityDatabaseUrl } from './identity-url';
import { centers, users } from './schema';

/** Identificadores públicos y sintéticos del modo `--demo` (no son secretos; la clave no está aquí). */
const DEMO_CENTER_NAME = 'Centro de Comercio y Turismo';
const DEMO_EMAIL = 'coordinacion.demo@bienestarpro.local';
const DEMO_DOCUMENT = '1000000001';

const DEFAULT_ADMIN_NAME = 'Administración BienestarPro';
const MIN_ADMIN_PASSWORD_LENGTH = 12;
const MAX_ADMIN_PASSWORD_LENGTH = 128;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface BootstrapAdmin {
  email: string;
  document: string;
  name: string;
  password: string;
}

export type SeedPlan =
  | { mode: 'demo'; password: string }
  | { mode: 'bootstrap'; admin: BootstrapAdmin; centerName: string | undefined };

/** Configuración del seed inválida o no permitida; agrupa todos los problemas. */
export class SeedConfigError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(
      problems.length === 1
        ? problems[0]
        : [
            `El seed no puede ejecutarse: ${problems.length} problemas.`,
            ...problems.map((problem, index) => `  ${index + 1}. ${problem}`),
          ].join('\n'),
    );
    this.name = 'SeedConfigError';
    this.problems = problems;
  }
}

function readTrimmed(value: string | undefined): string {
  return (value ?? '').trim();
}

/**
 * Problema de la contraseña inicial de una cuenta del seed, o `undefined` si es
 * aceptable. `identifiers` son el correo y el documento de la misma cuenta: la
 * contraseña no puede coincidir con ellos. El mensaje nunca incluye el valor.
 */
function passwordProblem(
  variable: string,
  password: string,
  identifiers: readonly string[],
): string | undefined {
  if (password === '') {
    return `${variable}: falta (mínimo ${MIN_ADMIN_PASSWORD_LENGTH} caracteres).`;
  }
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return `${variable}: mide ${password.length} caracteres y se requieren al menos ${MIN_ADMIN_PASSWORD_LENGTH}.`;
  }
  if (password.length > MAX_ADMIN_PASSWORD_LENGTH) {
    return `${variable}: supera el máximo de ${MAX_ADMIN_PASSWORD_LENGTH} caracteres.`;
  }
  const lowered = password.toLowerCase();
  if (identifiers.some((identifier) => identifier !== '' && identifier.toLowerCase() === lowered)) {
    return `${variable}: no puede ser igual al correo ni al documento.`;
  }
  const reason = detectLowQualitySecret(password);
  return reason === undefined ? undefined : `${variable}: ${describeLowQuality(reason)}.`;
}

/** Valida las variables BOOTSTRAP_* y acumula todos los problemas. */
function readBootstrapPlan(env: EnvSource): SeedPlan {
  const problems: string[] = [];

  const email = readTrimmed(env.BOOTSTRAP_ADMIN_EMAIL).toLowerCase();
  if (email === '') {
    problems.push('BOOTSTRAP_ADMIN_EMAIL: falta.');
  } else if (!EMAIL_PATTERN.test(email) || email.length > 160) {
    problems.push('BOOTSTRAP_ADMIN_EMAIL: no es un correo válido (máximo 160 caracteres).');
  }

  const document = readTrimmed(env.BOOTSTRAP_ADMIN_DOCUMENT);
  if (document === '') {
    problems.push('BOOTSTRAP_ADMIN_DOCUMENT: falta.');
  } else if (document.length < 6 || document.length > 20) {
    problems.push('BOOTSTRAP_ADMIN_DOCUMENT: debe tener entre 6 y 20 caracteres.');
  }

  const name = readTrimmed(env.BOOTSTRAP_ADMIN_NAME) || DEFAULT_ADMIN_NAME;
  if (name.length < 3 || name.length > 120) {
    problems.push('BOOTSTRAP_ADMIN_NAME: debe tener entre 3 y 120 caracteres.');
  }

  const password = env.BOOTSTRAP_ADMIN_PASSWORD ?? '';
  const problem = passwordProblem('BOOTSTRAP_ADMIN_PASSWORD', password, [email, document]);
  if (problem !== undefined) {
    problems.push(problem);
  }

  const centerName = readTrimmed(env.BOOTSTRAP_CENTER_NAME);
  if (centerName !== '' && (centerName.length < 3 || centerName.length > 120)) {
    problems.push('BOOTSTRAP_CENTER_NAME: debe tener entre 3 y 120 caracteres.');
  }

  if (problems.length > 0) {
    throw new SeedConfigError(problems);
  }
  return {
    mode: 'bootstrap',
    admin: { email, document, name, password },
    centerName: centerName === '' ? undefined : centerName,
  };
}

/** Valida DEMO_PASSWORD del modo `--demo`. */
function readDemoPlan(env: EnvSource): SeedPlan {
  const password = env.DEMO_PASSWORD ?? '';
  const problem = passwordProblem('DEMO_PASSWORD', password, [DEMO_EMAIL, DEMO_DOCUMENT]);
  if (problem !== undefined) {
    throw new SeedConfigError([
      `${problem} El modo --demo no trae una contraseña en el código: defínela en tu entorno local.`,
    ]);
  }
  return { mode: 'demo', password };
}

/**
 * Decide qué hará el seed a partir de los argumentos y el entorno. Función
 * pura: no toca la base de datos ni imprime nada, por lo que una ejecución
 * rechazada nunca llega a conectarse.
 */
export function resolveSeedPlan(argv: readonly string[], env: EnvSource): SeedPlan {
  // pnpm y npm pueden reenviar el separador `--` al script.
  const args = argv.filter((arg) => arg !== '--');
  const unknown = args.filter((arg) => arg !== '--demo');
  if (unknown.length > 0) {
    throw new SeedConfigError([
      `Argumento no reconocido: ${unknown.join(' ')}. El único admitido es --demo.`,
    ]);
  }

  const demo = args.includes('--demo');
  const production = isProductionEnv(env);

  if (demo && production) {
    throw new SeedConfigError([
      '--demo no se permite con NODE_ENV=production: la cuenta de demostración es solo para desarrollo y evidencias.',
    ]);
  }
  if (production && readTrimmed(env.ALLOW_PRODUCTION_SEED).toLowerCase() !== 'true') {
    throw new SeedConfigError([
      'El seed se niega a ejecutarse con NODE_ENV=production. Si es el primer arranque de un despliegue real, define ALLOW_PRODUCTION_SEED=true de forma explícita.',
    ]);
  }
  return demo ? readDemoPlan(env) : readBootstrapPlan(env);
}

type SeedDb = PostgresJsDatabase;

async function findOrCreateCenter(
  db: SeedDb,
  name: string,
): Promise<{ id: string; created: boolean }> {
  const [existing] = await db
    .select({ id: centers.id })
    .from(centers)
    .where(eq(centers.name, name))
    .limit(1);
  if (existing) {
    return { id: existing.id, created: false };
  }
  const [created] = await db
    .insert(centers)
    .values({ name })
    .returning({ id: centers.id });
  return { id: created.id, created: true };
}

async function seedBootstrap(
  db: SeedDb,
  plan: Extract<SeedPlan, { mode: 'bootstrap' }>,
): Promise<void> {
  let center: { id: string; name: string; created: boolean };
  if (plan.centerName !== undefined) {
    center = { ...(await findOrCreateCenter(db, plan.centerName)), name: plan.centerName };
  } else {
    const [first] = await db
      .select({ id: centers.id, name: centers.name })
      .from(centers)
      .orderBy(asc(centers.createdAt))
      .limit(1);
    if (!first) {
      throw new SeedConfigError([
        'BOOTSTRAP_CENTER_NAME: falta. La base no tiene centros; define el nombre del centro inicial.',
      ]);
    }
    center = { ...first, created: false };
  }
  console.log(
    center.created
      ? `Centro creado: ${center.name}`
      : `Centro existente: ${center.name}`,
  );

  const { admin } = plan;
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, admin.email), eq(users.document, admin.document)))
    .limit(1);
  if (existing) {
    console.log(
      'Ya existe un usuario con ese correo o documento: no se modifica (el seed nunca restablece contraseñas).',
    );
    return;
  }
  await db.insert(users).values({
    centerId: center.id,
    document: admin.document,
    email: admin.email,
    name: admin.name,
    passwordHash: await hash(admin.password),
    role: 'superadmin',
  });
  console.log(`Administrador creado: ${admin.email} (rol superadmin, centro «${center.name}»).`);
  console.log(
    'El rol exige segundo factor: configura TOTP en el primer ingreso. La contraseña no se muestra; guárdala en tu gestor de secretos.',
  );
}

async function seedDemo(
  db: SeedDb,
  plan: Extract<SeedPlan, { mode: 'demo' }>,
): Promise<void> {
  console.warn(
    'AVISO: modo --demo. Datos sintéticos para desarrollo y evidencias; no lo uses en un entorno accesible desde Internet.',
  );
  const existingCenters = await db.select().from(centers).limit(1);
  let centerId = existingCenters[0]?.id;
  if (!centerId) {
    const [center] = await db
      .insert(centers)
      .values({ name: DEMO_CENTER_NAME, region: 'Quindío' })
      .returning();
    centerId = center.id;
    console.log('Centro creado:', center.name);
  }

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.email, DEMO_EMAIL))
    .limit(1);
  if (existing.length === 0) {
    await db.insert(users).values({
      centerId,
      document: DEMO_DOCUMENT,
      email: DEMO_EMAIL,
      name: 'Coordinación Demo',
      passwordHash: await hash(plan.password),
      role: 'coordinacion',
    });
    console.log(
      `Usuario demo creado: ${DEMO_EMAIL} (la contraseña es la de DEMO_PASSWORD; no se muestra).`,
    );
  } else {
    console.log(
      `Usuario demo ya existe: ${DEMO_EMAIL} (el seed nunca restablece contraseñas).`,
    );
  }
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile();
  } catch {
    // Sin archivo .env: se usan las variables del entorno.
  }
  // Primero se decide el plan: una ejecución rechazada no abre ninguna conexión.
  const plan = resolveSeedPlan(process.argv.slice(2), process.env);

  const url = process.env.MIGRATIONS_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new SeedConfigError([
      'MIGRATIONS_DATABASE_URL (o DATABASE_URL) no está definida.',
    ]);
  }
  const client = postgres(identityDatabaseUrl(url), { max: 1 });
  try {
    const db = drizzle(client);
    if (plan.mode === 'demo') {
      await seedDemo(db, plan);
    } else {
      await seedBootstrap(db, plan);
    }
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    // Solo el mensaje: el objeto de error puede incluir parámetros de la consulta.
    console.error(error instanceof Error ? error.message : 'Error desconocido en el seed');
    process.exitCode = 1;
  });
}
