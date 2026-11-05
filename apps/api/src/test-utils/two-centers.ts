/**
 * Utilidad de pruebas: DOS CENTROS aislados, un usuario por rol en cada uno, datos mínimos y
 * tokens listos para usar con la aplicación de prueba (paquete S2b-2, hallazgos SEG-15 y L12).
 *
 * POR QUÉ EXISTE
 *   El producto es regional (varios centros, un despliegue). `users`, `centers` y `audit_log` no
 *   tienen RLS: su aislamiento depende de la capa de aplicación. El resto de las tablas lo
 *   aíslan las políticas RLS por `app.centro_id`. Cada módulo debe demostrar con DOS centros
 *   que el coordinador de A no ve, no modifica y no referencia lo de B.
 *
 * PATRÓN PARA UN MÓDULO NUEVO (M5 informes, M11 IA local, M1 refrigerios, M3 equipos…)
 *   1. Crea `src/<módulo>/<módulo>.isolation.integration.spec.ts`.
 *   2. Usa una etiqueta ÚNICA por archivo (`tag`): da nombre a los centros y a los correos, así
 *      los archivos que corren en paralelo no chocan y la limpieza solo toca lo propio.
 *
 *      const ctx = await createTwoCenters({ tag: 'iso-m5' });   // beforeAll (60 s de margen)
 *      ...
 *      await ctx.cleanup();                                       // afterAll
 *
 *   3. Crea los datos del módulo EN B con la API y el token de B (así se ejercita el flujo real):
 *
 *      const made = await ctx.call(B.users.coordinacion, 'POST', '/api/reports', { ... });
 *
 *   4. Ataca desde A y exige rechazo sin rastro de B (los `needles` son los ids, correos y
 *      nombres de B; añade los ids de lo que creaste en B):
 *
 *      const res = await ctx.call(A.users.coordinacion, 'GET', `/api/reports/${reportId}`);
 *      expectDenied('A lee un informe de B', res, needles);        // 404, nunca 200 con datos
 *      expectNoLeak('A lista informes', await ctx.call(A.users.coordinacion, 'GET', '/api/reports'), needles);
 *
 *      Luego verifica que lo de B quedó intacto (con el token de B o con `ctx.inTenant(B, …)`).
 *   5. Casos obligatorios: lectura por id, listado, modificación, borrado, alta o edición que
 *      REFERENCIA un id de B (ficha, aprendiz, usuario, plantilla…) y ESCALADA de roles menores
 *      (instructor, auxiliar, aprendiz de A).
 *   6. Registra la ruta nueva en `src/security/permissions.matrix.ts` (ver su cabecera).
 *   7. Si el módulo nace INACTIVO (hoy `snacks`), actívalo en los dos centros con
 *      `enableModules: ['snacks']`; para probar el estado apagado o por centro, el superadmin
 *      regional lo cambia por API: `PUT /api/centers/:id/modules/:key` con `{ enabled }`.
 *   8. Si la prueba necesita otra configuración de la aplicación, pásala al helper: `configure`
 *      (p. ej. `(builder) => builder.overrideProvider(TOKEN).useValue(...)` para otro catálogo
 *      de módulos o un despliegue que no ofrece todos) e `imports` (un módulo de prueba con un
 *      controlador mínimo). Ejemplos: `center-modules/*.integration.spec.ts`.
 *
 * QUÉ CREA `createTwoCenters`
 *   - Centros «Aislamiento [tag] A» y «Aislamiento [tag] B».
 *   - Por centro, un usuario de CADA rol de `APP_ROLES` (`center.users.coordinacion`, …). El
 *     superadmin queda asociado al centro, como el que crea el seed; además existe
 *     `ctx.regionalSuperadmin`, sin centro (alcance regional real).
 *   - Por centro: un programa, una ficha (jornada «manana»), un aprendiz cuyo correo es el del
 *     usuario `aprendiz` (así las encuestas y las publicaciones lo reconocen por el respaldo de
 *     correo; el aprendiz nace SIN `user_id`) y la asignación del usuario `instructor` a esa ficha.
 *     Con `learnerConsent: true`, el aprendiz nace con un consentimiento vigente: sin él no recibe
 *     avisos (D1b).
 *   - Tokens firmados con el `JwtService` de la propia aplicación (mismas reclamaciones que el
 *     ingreso, con `totp: true`): no hay ingreso real, ni Argon2, ni filas de auditoría de acceso.
 *     La clave de todos los usuarios es `TEST_PASSWORD` por si una prueba necesita ingresar.
 *
 * LIMPIEZA (`cleanup`)
 *   Se hace con la conexión del PROPIETARIO (`MIGRATIONS_DATABASE_URL`): el rol de aplicación ya
 *   no puede borrar de `audit_log` (migración 0022). Sin esa variable se usa la de aplicación y
 *   las filas de auditoría quedan. El orden de borrado se calcula del catálogo de PostgreSQL:
 *   toda tabla del esquema `public` con columna `center_id` se vacía (hijas antes que padres,
 *   según las claves foráneas) y después se borran `audit_log`, `users` y `centers`. Por eso un
 *   módulo nuevo NO necesita tocar este archivo, siempre que sus tablas lleven `center_id` (regla
 *   de RLS del proyecto). Si una tabla hija no lleva `center_id`, el borrado fallará con la
 *   clave foránea que falta: agrégale la columna o límpiala en tu spec antes de `cleanup`.
 *   También recoge lo que quedó de una corrida anterior abortada con la misma etiqueta.
 *   Los usuarios que cree tu prueba deben usar `ctx.email('nombre')` para que la limpieza los
 *   encuentre (o pertenecer a A o B).
 *
 * DETERMINISMO
 *   Sin fechas fijas ni dependencia de la hora. Documentos aleatorios de 12 dígitos (no chocan
 *   con los documentos cortos de otros specs); correos derivados de la etiqueta.
 */
import 'reflect-metadata';
import { randomInt } from 'node:crypto';
import { ValidationPipe, type ModuleMetadata } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { hash } from 'argon2';
import { sql } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import type { LightMyRequestResponse } from 'fastify';
import postgres from 'postgres';
import { expect } from 'vitest';
import { AppModule } from '../app.module';
import { APP_ROLES, type AppRole } from '../auth/roles.constants';
import type { ModuleKey } from '../center-modules/module-catalog';
import { CURRENT_POLICY_VERSION } from '../common/consent';
import {
  centerModules,
  centers,
  consents,
  groupInstructors,
  groups,
  learners,
  programs,
  users,
} from '../db/schema';

/** Clave de todos los usuarios de prueba (por si una prueba necesita ingresar de verdad). */
export const TEST_PASSWORD = 'ClaveSegura123*';

const EMAIL_DOMAIN = 'bienestarpro.local';
const CENTER_PREFIX = 'Aislamiento';
const TAG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Tablas con `center_id` que NO tienen RLS (el aislamiento es de la aplicación) y se limpian aparte. */
const NON_TENANT_TABLES = ['users', 'audit_log'] as const;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type CenterKey = 'A' | 'B';

export interface TestUser {
  id: string;
  email: string;
  document: string;
  name: string;
  role: AppRole;
  centerId: string | null;
  /** Token de acceso listo para `Authorization: Bearer`. */
  token: string;
}

export interface TestCenter {
  readonly key: CenterKey;
  readonly id: string;
  readonly name: string;
  /** Un usuario por cada rol de `APP_ROLES`. */
  readonly users: Readonly<Record<AppRole, TestUser>>;
  readonly programId: string;
  readonly programName: string;
  readonly groupId: string;
  readonly groupCode: string;
  readonly learnerId: string;
  readonly learnerDocument: string;
  readonly learnerName: string;
  /** Es el correo del usuario `aprendiz` del mismo centro. */
  readonly learnerEmail: string;
  /** Asignación del usuario `instructor` a la ficha (`group_instructors.id`). */
  readonly instructorAssignmentId: string;
  /**
   * Cadenas que identifican a este centro. Si una respuesta dirigida a OTRO centro las
   * contiene, hay fuga: ids, correos, documentos, nombres. Añade los de lo que crees.
   */
  readonly needles: readonly string[];
  /** Cabeceras `Authorization` del usuario de ese rol. */
  as(role: AppRole): { authorization: string };
}

export interface TwoCenters {
  readonly app: NestFastifyApplication;
  readonly tag: string;
  readonly A: TestCenter;
  readonly B: TestCenter;
  /** Superadmin sin centro asignado (alcance regional). */
  readonly regionalSuperadmin: TestUser;
  /** Conexión con el rol de aplicación (RLS vigente). Úsala para comprobar filas con SQL. */
  readonly sql: postgres.Sql;
  /** Consulta con el rol de aplicación (drizzle) sin contexto de centro: solo ve tablas sin RLS o con la conexión de identidad. */
  readonly db: PostgresJsDatabase;
  /** Ejecuta `fn` con el rol de aplicación y el contexto de ese centro (como `withTenant`). */
  inTenant<T>(
    center: TestCenter | string,
    fn: (tx: PostgresJsDatabase) => Promise<T>,
  ): Promise<T>;
  /** Petición a la aplicación. `actor`: usuario, token o `null` (sin sesión). */
  call(
    actor: TestUser | string | null,
    method: HttpMethod,
    url: string,
    payload?: unknown,
  ): Promise<LightMyRequestResponse>;
  /**
   * Firma un token con las mismas reclamaciones que el ingreso. Por defecto `totp: true`
   * (segundo factor verificado); `{ totp: false }` simula una sesión sin verificarlo.
   */
  signToken(
    user: { id: string; role: string; centerId: string | null },
    options?: { totp?: boolean },
  ): Promise<string>;
  /** Correo que la limpieza reconoce: `<tag>.<nombre>@bienestarpro.local`. */
  email(name: string): string;
  /** Documento aleatorio de 12 dígitos, único entre cuentas. */
  document(): string;
  /** Borra todo lo creado (y los restos de corridas abortadas), cierra conexiones y la aplicación. */
  cleanup(): Promise<void>;
}

export interface TestAppOptions {
  /** Se ejecuta antes de `app.init()` (p. ej. para registrar un hook `onRoute` de Fastify). */
  beforeInit?: (app: NestFastifyApplication) => void | Promise<void>;
  /** Módulos adicionales además de `AppModule` (p. ej. un controlador de prueba). */
  imports?: NonNullable<ModuleMetadata['imports']>;
  /** Ajusta el módulo de prueba antes de compilarlo (p. ej. `overrideProvider`). */
  configure?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
}

export interface TwoCentersOptions extends TestAppOptions {
  /** Etiqueta única por archivo de prueba: minúsculas, dígitos y guiones (p. ej. `iso-directory`). */
  tag: string;
  /**
   * Módulos opcionales que nacen ACTIVOS en los dos centros (una fila `enabled = true` por centro y
   * módulo). Hace falta para los que el catálogo deja inactivos por defecto (hoy `snacks`, M1): sin
   * esto sus rutas responden 403 `MODULE_DISABLED`. Los módulos activos por defecto no necesitan fila.
   */
  enableModules?: readonly ModuleKey[];
  /**
   * El aprendiz de cada centro nace CON un consentimiento vigente (`CURRENT_POLICY_VERSION`,
   * titular). Sin él no recibe avisos: las difusiones y `enqueue` exigen consentimiento vigente
   * (paquete D1b, RF-11). Por defecto no se crea, para que las pruebas de consentimiento partan de
   * cero.
   */
  learnerConsent?: boolean;
  /**
   * Si ya construiste la aplicación (con `createTestApp`), pásala; el helper no la cerrará.
   * Con `app`, las opciones `beforeInit`, `imports` y `configure` no se usan.
   */
  app?: NestFastifyApplication;
}

/** Aplicación de prueba con la misma configuración que los specs existentes y `main.ts`. */
export async function createTestApp(options: TestAppOptions = {}): Promise<NestFastifyApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule, ...(options.imports ?? [])] });
  const moduleRef = await (options.configure?.(builder) ?? builder).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await options.beforeInit?.(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

/** Cabecera `Authorization` para `app.inject`. */
export function bearer(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

/**
 * Lo que envía un navegador en una petición de la propia web (ADR-0021 §8): ingreso, renovación y
 * cierre de sesión la exigen (`SameOriginGuard`); el resto de las rutas la ignora. Úsala en los
 * `app.inject` que inician sesión: sin ella responden 403 `origin_not_allowed`.
 */
export const SAME_ORIGIN: Readonly<Record<string, string>> = { 'sec-fetch-site': 'same-origin' };

/** Las cadenas de `needles` que aparecen en el texto (vacío = sin fuga). */
export function findLeaks(body: string, needles: readonly string[]): string[] {
  return needles.filter((needle) => needle !== '' && body.includes(needle));
}

/**
 * La respuesta niega el acceso: uno de `statuses` (404 por defecto; 403 o 400 cuando el id viaja
 * en el cuerpo o lo decide un guard) y ningún rastro del otro centro en el cuerpo.
 */
export function expectDenied(
  label: string,
  res: LightMyRequestResponse,
  needles: readonly string[],
  statuses: readonly number[] = [404],
): void {
  expect(
    statuses.includes(res.statusCode),
    `${label}: se esperaba ${statuses.join(' o ')} y llegó ${res.statusCode} ${res.body.slice(0, 200)}`,
  ).toBe(true);
  expect(findLeaks(res.body, needles), `${label}: el cuerpo trae datos del otro centro`).toEqual([]);
}

/** Respuesta 200 cuyo cuerpo no menciona nada del otro centro (listados, resúmenes). */
export function expectNoLeak(
  label: string,
  res: LightMyRequestResponse,
  needles: readonly string[],
): void {
  expect(res.statusCode, `${label}: ${res.body.slice(0, 200)}`).toBe(200);
  expect(findLeaks(res.body, needles), `${label}: el cuerpo trae datos del otro centro`).toEqual([]);
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(`${name} no está definida: las pruebas de integración necesitan la base de datos.`);
  }
  return value;
}

function randomDocument(): string {
  return String(randomInt(100_000_000_000, 1_000_000_000_000));
}

/** Etiqueta de rol para el nombre visible de los usuarios de prueba. */
function roleLabel(role: AppRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

/** Tablas con `center_id` (menos las de identidad) ordenadas para borrar: hijas antes que padres. */
async function tenantTablesLeavesFirst(admin: postgres.Sql): Promise<string[]> {
  const tables = await admin<{ name: string }[]>`
    select c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'center_id' and a.attnum > 0 and not a.attisdropped
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and c.relname not in ${admin(NON_TENANT_TABLES as unknown as string[])}
    order by c.relname`;
  const edges = await admin<{ child: string; parent: string }[]>`
    select child.relname as child, parent.relname as parent
    from pg_constraint k
    join pg_class child on child.oid = k.conrelid
    join pg_class parent on parent.oid = k.confrelid
    join pg_namespace n on n.oid = child.relnamespace
    where k.contype = 'f' and n.nspname = 'public'`;
  const remaining = new Set(tables.map((table) => table.name));
  const order: string[] = [];
  while (remaining.size > 0) {
    // Lista para borrar: ninguna tabla pendiente la referencia.
    const ready = [...remaining]
      .filter(
        (table) =>
          !edges.some(
            (edge) => edge.parent === table && edge.child !== table && remaining.has(edge.child),
          ),
      )
      .sort();
    if (ready.length === 0) {
      throw new Error(
        `Referencias circulares entre tablas con center_id: ${[...remaining].join(', ')}.`,
      );
    }
    for (const table of ready) {
      order.push(table);
      remaining.delete(table);
    }
  }
  return order;
}

interface PurgeScope {
  tag: string;
  centerIds?: readonly string[];
  /** Con la conexión del propietario también se depura `audit_log`. */
  purgeAudit: boolean;
}

/** Borra los centros, usuarios y datos de la etiqueta, en el orden de las claves foráneas. */
async function purge(admin: postgres.Sql, scope: PurgeScope): Promise<void> {
  const namePattern = `${CENTER_PREFIX} [${scope.tag}] %`;
  const emailPattern = `${scope.tag}.%@${EMAIL_DOMAIN}`;

  const centerRows = await admin<{ id: string }[]>`
    select id from centers where name like ${namePattern}`;
  const centerIds = [...new Set([...centerRows.map((row) => row.id), ...(scope.centerIds ?? [])])];

  const userIds = new Set(
    (await admin<{ id: string }[]>`select id from users where email like ${emailPattern}`).map(
      (row) => row.id,
    ),
  );
  if (centerIds.length > 0) {
    const byCenter = await admin<{ id: string }[]>`
      select id from users where center_id in ${admin(centerIds)}`;
    for (const row of byCenter) {
      userIds.add(row.id);
    }
  }

  if (centerIds.length > 0) {
    const order = await tenantTablesLeavesFirst(admin);
    for (const centerId of centerIds) {
      // El contexto de centro hace que el borrado también funcione si el propietario no es superusuario (FORCE RLS).
      await admin.begin(async (tx) => {
        await tx`select set_config('app.centro_id', ${centerId}, true)`;
        for (const table of order) {
          await tx`delete from ${tx(table)} where center_id = ${centerId}`;
        }
      });
    }
  }

  if (scope.purgeAudit) {
    if (centerIds.length > 0) {
      await admin`delete from audit_log where center_id in ${admin(centerIds)}`;
    }
    if (userIds.size > 0) {
      await admin`delete from audit_log where actor_id in ${admin([...userIds])}`;
    }
  }
  if (userIds.size > 0) {
    await admin`delete from users where id in ${admin([...userIds])}`;
  }
  if (centerIds.length > 0) {
    await admin`delete from centers where id in ${admin(centerIds)}`;
  }
}

/**
 * Crea dos centros (A y B) con un usuario por rol, datos mínimos y tokens. Ver la cabecera del
 * archivo para el patrón de uso.
 */
export async function createTwoCenters(options: TwoCentersOptions): Promise<TwoCenters> {
  const { tag } = options;
  if (!TAG_PATTERN.test(tag)) {
    throw new Error(
      `Etiqueta inválida «${tag}»: usa minúsculas, dígitos y guiones (p. ej. «iso-directory»).`,
    );
  }

  const appUrl = requireEnv('DATABASE_URL');
  const ownerUrl = process.env.MIGRATIONS_DATABASE_URL;
  const hasOwner = ownerUrl !== undefined && ownerUrl.trim() !== '';
  const appSql = postgres(appUrl, { max: 3, onnotice: () => undefined });
  const admin = hasOwner
    ? postgres(ownerUrl, { max: 2, onnotice: () => undefined })
    : postgres(appUrl, { max: 2, onnotice: () => undefined });
  const adminDb = drizzle(admin);
  const appDb = drizzle(appSql);

  const ownsApp = options.app === undefined;
  let app: NestFastifyApplication | undefined = options.app;
  let finished = false;
  const createdCenterIds: string[] = [];

  const closeAll = async (): Promise<void> => {
    if (finished) {
      return;
    }
    finished = true;
    try {
      await purge(admin, { tag, centerIds: createdCenterIds, purgeAudit: hasOwner });
    } finally {
      if (ownsApp && app) {
        await app.close();
      }
      await appSql.end();
      await admin.end();
    }
  };

  try {
    // Restos de una corrida anterior abortada con la misma etiqueta.
    await purge(admin, { tag, purgeAudit: hasOwner });

    app ??= await createTestApp({
      beforeInit: options.beforeInit,
      imports: options.imports,
      configure: options.configure,
    });
    const jwt = app.get(JwtService, { strict: false });
    const liveApp = app;

    const signToken: TwoCenters['signToken'] = (user, tokenOptions) =>
      jwt.signAsync({
        sub: user.id,
        role: user.role,
        centerId: user.centerId,
        totp: tokenOptions?.totp ?? true,
      });

    const call: TwoCenters['call'] = (actor, method, url, payload) => {
      const token = actor === null ? undefined : typeof actor === 'string' ? actor : actor.token;
      return liveApp.inject({
        method,
        url,
        // Como la web en el navegador: misma procedencia (SAME_ORIGIN) y, si hay sesión, el token.
        headers: token === undefined ? { ...SAME_ORIGIN } : { ...SAME_ORIGIN, ...bearer(token) },
        ...(payload === undefined ? {} : { payload: payload as object }),
      });
    };

    const passwordHash = await hash(TEST_PASSWORD);

    const buildCenter = async (key: CenterKey): Promise<TestCenter> => {
      const lower = key.toLowerCase();
      const name = `${CENTER_PREFIX} [${tag}] ${key}`;
      // Los centros de prueba representan centros existentes antes del corte de rollout
      // (reports/local_ai nacen apagados). Un centro nuevo real, posterior al corte, nace activo.
      const [center] = await adminDb
        .insert(centers)
        .values({ name, createdAt: new Date('2026-11-02T12:00:00-05:00') })
        .returning();
      createdCenterIds.push(center.id);

      const inserted = await adminDb
        .insert(users)
        .values(
          APP_ROLES.map((role) => ({
            centerId: center.id,
            document: randomDocument(),
            email: `${tag}.${lower}.${role}@${EMAIL_DOMAIN}`,
            name: `${roleLabel(role)} ${key} [${tag}]`,
            passwordHash,
            role,
          })),
        )
        .returning();

      const testUsers = {} as Record<AppRole, TestUser>;
      for (const row of inserted) {
        const role = row.role as AppRole;
        testUsers[role] = {
          id: row.id,
          email: row.email,
          document: row.document,
          name: row.name,
          role,
          centerId: row.centerId,
          token: await signToken(row),
        };
      }

      const programName = `Programa ${key} [${tag}]`;
      const groupCode = `${tag.toUpperCase()}-${key}1`;
      const learnerName = `Aprendiz ${key} [${tag}]`;
      const learnerDocument = `${key === 'A' ? '1' : '2'}${String(randomInt(10_000_000, 100_000_000))}`;
      const learnerEmail = testUsers.aprendiz.email;

      const data = await adminDb.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.centro_id', ${center.id}, true)`);
        const [program] = await tx
          .insert(programs)
          .values({ centerId: center.id, name: programName })
          .returning();
        const [group] = await tx
          .insert(groups)
          .values({
            centerId: center.id,
            programId: program.id,
            code: groupCode,
            journey: 'manana',
          })
          .returning();
        const [learner] = await tx
          .insert(learners)
          .values({
            centerId: center.id,
            groupId: group.id,
            document: learnerDocument,
            fullName: learnerName,
            email: learnerEmail,
          })
          .returning();
        const [assignment] = await tx
          .insert(groupInstructors)
          .values({
            centerId: center.id,
            groupId: group.id,
            instructorId: testUsers.instructor.id,
            roleInGroup: 'instructor',
          })
          .returning();
        if (options.enableModules !== undefined && options.enableModules.length > 0) {
          await tx.insert(centerModules).values(
            options.enableModules.map((moduleKey) => ({
              centerId: center.id,
              moduleKey,
              enabled: true,
            })),
          );
        }
        if (options.learnerConsent === true) {
          await tx.insert(consents).values({
            centerId: center.id,
            learnerId: learner.id,
            policyVersion: CURRENT_POLICY_VERSION,
          });
        }
        return { program, group, learner, assignment };
      });

      const needles = [
        center.id,
        name,
        data.program.id,
        programName,
        data.group.id,
        groupCode,
        data.learner.id,
        learnerDocument,
        learnerName,
        learnerEmail,
        data.assignment.id,
        ...Object.values(testUsers).flatMap((user) => [user.id, user.email, user.document]),
      ];

      return {
        key,
        id: center.id,
        name,
        users: testUsers,
        programId: data.program.id,
        programName,
        groupId: data.group.id,
        groupCode,
        learnerId: data.learner.id,
        learnerDocument,
        learnerName,
        learnerEmail,
        instructorAssignmentId: data.assignment.id,
        needles,
        as: (role: AppRole) => bearer(testUsers[role].token),
      };
    };

    const A = await buildCenter('A');
    const B = await buildCenter('B');

    const [regional] = await adminDb
      .insert(users)
      .values({
        centerId: null,
        document: randomDocument(),
        email: `${tag}.regional.superadmin@${EMAIL_DOMAIN}`,
        name: `Superadmin regional [${tag}]`,
        passwordHash,
        role: 'superadmin',
      })
      .returning();
    const regionalSuperadmin: TestUser = {
      id: regional.id,
      email: regional.email,
      document: regional.document,
      name: regional.name,
      role: 'superadmin',
      centerId: null,
      token: await signToken(regional),
    };

    return {
      app: liveApp,
      tag,
      A,
      B,
      regionalSuperadmin,
      sql: appSql,
      db: appDb,
      inTenant: (center, fn) =>
        appDb.transaction(async (tx) => {
          const centerId = typeof center === 'string' ? center : center.id;
          await tx.execute(sql`select set_config('app.centro_id', ${centerId}, true)`);
          return fn(tx as unknown as PostgresJsDatabase);
        }),
      call,
      signToken,
      email: (name) => `${tag}.${name}@${EMAIL_DOMAIN}`,
      document: randomDocument,
      cleanup: closeAll,
    };
  } catch (error) {
    // Falló la preparación: no se deja nada a medias ni conexiones abiertas.
    await closeAll().catch(() => undefined);
    throw error;
  }
}
