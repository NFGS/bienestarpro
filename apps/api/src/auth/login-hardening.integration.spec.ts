import 'reflect-metadata';

// La web real envía esta cabecera; SameOriginGuard la exige en ingreso (ADR-0021).
const SAME_ORIGIN = { 'sec-fetch-site': 'same-origin' } as const;
import { ValidationPipe } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash, verify } from 'argon2';
import { eq, inArray, sql as dsql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { randomInt } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module';
import * as schema from '../db/schema';
import { auditLog, centers, users } from '../db/schema';
import {
  LOCK_MINUTES,
  MAX_FAILED_ATTEMPTS,
  commitSuccessfulLogin,
  registerFailedAttempt,
} from './login-attempts';
import { hashLoginIdentifier } from './login-identifier';
import { createOtpSecret, generateOtpCode, otpTimeStep } from './otp';
import { encryptSecret } from './totp-crypto';

// Espía sobre argon2.verify: conserva la implementación real y registra los hashes recibidos.
vi.mock('argon2', async (importOriginal) => {
  const actual = await importOriginal<typeof import('argon2')>();
  return { ...actual, verify: vi.fn(actual.verify) };
});

const PASSWORD = 'ClaveSegura123*';
const WRONG_PASSWORD = 'ClaveIncorrecta1*';

describe('Ingreso: contador atómico, TOTP de un solo uso y respuestas indistinguibles (SEG-04, SEG-19, L3)', () => {
  let app: NestFastifyApplication;
  let centerId: string;
  let passwordHash: string;
  const sql = postgres(process.env.DATABASE_URL as string, { max: 4 });
  const db = drizzle(sql, { schema });
  const createdIds: string[] = [];
  let counter = 0;

  async function createUser(
    overrides: Partial<typeof users.$inferInsert> = {},
  ): Promise<typeof users.$inferSelect> {
    counter += 1;
    const [row] = await db
      .insert(users)
      .values({
        centerId,
        document: String(randomInt(1_000_000_000, 9_999_999_999)),
        email: `hardening.${Date.now()}.${counter}.${randomInt(1e6)}@bienestarpro.local`,
        name: `Usuario de endurecimiento ${counter}`,
        passwordHash,
        role: 'aprendiz',
        ...overrides,
      })
      .returning();
    createdIds.push(row.id);
    return row;
  }

  /** Coordinación con segundo factor ya activo y un secreto conocido por la prueba. */
  async function createTotpUser(
    overrides: Partial<typeof users.$inferInsert> = {},
  ): Promise<{ user: typeof users.$inferSelect; secret: string }> {
    const secret = createOtpSecret();
    const user = await createUser({
      role: 'coordinacion',
      totpSecret: encryptSecret(secret),
      totpEnabledAt: new Date(),
      ...overrides,
    });
    return { user, secret };
  }

  async function readUser(id: string): Promise<typeof users.$inferSelect> {
    const [row] = await db.select().from(users).where(eq(users.id, id));
    return row;
  }

  function login(identifier: string, password: string, totpCode?: string) {
    return app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: SAME_ORIGIN,
      payload: { identifier, password, ...(totpCode ? { totpCode } : {}) },
    });
  }

  /** Un código de 6 dígitos que no coincide con ningún paso de la ventana de tolerancia. */
  function wrongCode(secret: string): string {
    const now = Math.floor(Date.now() / 1000);
    const valid = new Set(
      [-90, -60, -30, 0, 30, 60, 90].map((delta) => generateOtpCode(secret, now + delta)),
    );
    for (let n = 0; n < 1_000; n++) {
      const candidate = String(n).padStart(6, '0');
      if (!valid.has(candidate)) {
        return candidate;
      }
    }
    throw new Error('imposible: 1000 candidatos ya son válidos');
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const [center] = await db
      .insert(centers)
      .values({ name: 'Centro endurecimiento de ingreso' })
      .returning();
    centerId = center.id;
    passwordHash = await hash(PASSWORD);
  });

  afterAll(async () => {
    if (createdIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdIds));
    }
    await db.delete(centers).where(eq(centers.id, centerId));
    await app.close();
    await sql.end();
  });

  describe('contador de fallos atómico (SEG-04, L3)', () => {
    it('10 intentos fallidos en paralelo bloquean la cuenta y solo cuentan 5', async () => {
      const user = await createUser();
      const responses = await Promise.all(
        Array.from({ length: 10 }, () => login(user.email, WRONG_PASSWORD)),
      );
      for (const res of responses) {
        expect(res.statusCode).toBe(401);
        expect(res.json().message).toBe('Credenciales inválidas');
      }

      const row = await readUser(user.id);
      expect(row.lockedUntil).not.toBeNull();
      const lockedUntil = (row.lockedUntil as Date).getTime();
      expect(lockedUntil).toBeGreaterThan(Date.now());
      expect(lockedUntil).toBeLessThanOrEqual(Date.now() + LOCK_MINUTES * 60_000 + 5_000);
      // Los otros 5 intentos llegaron con la cuenta ya bloqueada y no sumaron.
      expect(row.failedAttempts).toBe(MAX_FAILED_ATTEMPTS);

      // Más fallos no alargan el bloqueo ni mueven el contador.
      await login(user.email, WRONG_PASSWORD);
      const after = await readUser(user.id);
      expect(after.failedAttempts).toBe(MAX_FAILED_ATTEMPTS);
      expect((after.lockedUntil as Date).getTime()).toBe(lockedUntil);

      // La clave correcta ya no entra: 429.
      expect((await login(user.email, PASSWORD)).statusCode).toBe(429);
    });

    it('registerFailedAttempt: 40 llamadas paralelas dejan el contador en 5 y un solo bloqueo', async () => {
      const user = await createUser();
      const states = await Promise.all(
        Array.from({ length: 40 }, () => registerFailedAttempt(db, user.id)),
      );
      expect(Math.max(...states.map((state) => state.failedAttempts))).toBe(MAX_FAILED_ATTEMPTS);
      const lockTimes = new Set(
        states.filter((state) => state.lockedUntil !== null).map((state) => state.lockedUntil?.getTime()),
      );
      // Todas las respuestas con bloqueo ven el mismo instante: nadie lo reescribió.
      expect(lockTimes.size).toBe(1);
      // Exactamente 4 llamadas dejaron la cuenta sin bloqueo (contadores 1 a 4).
      expect(states.filter((state) => state.lockedUntil === null)).toHaveLength(MAX_FAILED_ATTEMPTS - 1);
    });

    it('un bloqueo vencido abre un ciclo nuevo: el primer fallo cuenta 1', async () => {
      const user = await createUser({
        failedAttempts: MAX_FAILED_ATTEMPTS,
        lockedUntil: new Date(Date.now() - 60_000),
      });
      const res = await login(user.email, WRONG_PASSWORD);
      expect(res.statusCode).toBe(401);
      const row = await readUser(user.id);
      expect(row.failedAttempts).toBe(1);
      expect(row.lockedUntil).toBeNull();
    });

    it('commitSuccessfulLogin no pisa un bloqueo vigente', async () => {
      const lockedUntil = new Date(Date.now() + 10 * 60_000);
      const user = await createUser({ failedAttempts: MAX_FAILED_ATTEMPTS, lockedUntil });
      expect(await commitSuccessfulLogin(db, user.id, null)).toBe(false);
      const row = await readUser(user.id);
      expect(row.failedAttempts).toBe(MAX_FAILED_ATTEMPTS);
      expect(row.lockedUntil?.getTime()).toBe(lockedUntil.getTime());
    });

    it('al vencer el bloqueo, la clave correcta entra y reinicia el contador', async () => {
      const user = await createUser({
        failedAttempts: MAX_FAILED_ATTEMPTS,
        lockedUntil: new Date(Date.now() - 1_000),
      });
      const res = await login(user.email, PASSWORD);
      expect(res.statusCode).toBe(200);
      const row = await readUser(user.id);
      expect(row.failedAttempts).toBe(0);
      expect(row.lockedUntil).toBeNull();
    });

    it('un ingreso correcto sin TOTP reinicia el contador', async () => {
      const user = await createUser({ failedAttempts: 3 });
      expect((await login(user.email, PASSWORD)).statusCode).toBe(200);
      expect((await readUser(user.id)).failedAttempts).toBe(0);
    });
  });

  describe('segundo factor: fallos que cuentan, reinicio solo tras éxito y código de un solo uso', () => {
    it('los fallos de TOTP acumulan y bloquean (antes no contaban)', async () => {
      const { user, secret } = await createTotpUser();
      const bad = wrongCode(secret);
      for (let attempt = 1; attempt <= MAX_FAILED_ATTEMPTS; attempt++) {
        const res = await login(user.email, PASSWORD, bad);
        expect(res.statusCode).toBe(401);
        expect(res.json().code).toBe('totp_invalid');
        expect((await readUser(user.id)).failedAttempts).toBe(attempt);
      }
      expect((await readUser(user.id)).lockedUntil).not.toBeNull();

      // Con la cuenta bloqueada, ni la clave ni el código correctos entran.
      const locked = await login(user.email, PASSWORD, generateOtpCode(secret));
      expect(locked.statusCode).toBe(429);
      expect(locked.headers['retry-after']).toBeDefined();
    });

    it('el contador se reinicia solo tras contraseña y TOTP correctos', async () => {
      const { user, secret } = await createTotpUser({ failedAttempts: 3 });

      const missing = await login(user.email, PASSWORD);
      expect(missing.json().code).toBe('totp_required');
      expect((await readUser(user.id)).failedAttempts).toBe(3);

      // Contraseña correcta y código erróneo: antes el contador se reiniciaba a 0 aquí.
      const wrong = await login(user.email, PASSWORD, wrongCode(secret));
      expect(wrong.json().code).toBe('totp_invalid');
      expect((await readUser(user.id)).failedAttempts).toBe(4);

      const issuedAt = Date.now();
      const ok = await login(
        user.email,
        PASSWORD,
        generateOtpCode(secret, Math.floor(issuedAt / 1000)),
      );
      expect(ok.statusCode).toBe(200);
      const row = await readUser(user.id);
      expect(row.failedAttempts).toBe(0);
      expect(row.lockedUntil).toBeNull();
      expect(row.totpLastStep).toBe(otpTimeStep(issuedAt));
    });

    it('un código TOTP no se acepta dos veces; el del paso siguiente sí, y el anterior ya no', async () => {
      const { user, secret } = await createTotpUser();
      const issuedAt = Date.now();
      const seconds = Math.floor(issuedAt / 1000);
      const code = generateOtpCode(secret, seconds);

      expect((await login(user.email, PASSWORD, code)).statusCode).toBe(200);

      const replay = await login(user.email, PASSWORD, code);
      expect(replay.statusCode).toBe(401);
      expect(replay.json().code).toBe('totp_invalid');
      const afterReplay = await readUser(user.id);
      expect(afterReplay.totpLastStep).toBe(otpTimeStep(issuedAt));
      expect(afterReplay.failedAttempts).toBe(1);

      const reasons = (
        await db.select({ detail: auditLog.detail }).from(auditLog).where(eq(auditLog.actorId, user.id))
      ).map((entry) => (entry.detail as { reason?: string } | null)?.reason);
      expect(reasons).toContain('totp_reutilizado');

      const next = generateOtpCode(secret, seconds + 30);
      expect((await login(user.email, PASSWORD, next)).statusCode).toBe(200);
      const advanced = await readUser(user.id);
      expect(advanced.totpLastStep).toBe(otpTimeStep(issuedAt) + 1);
      expect(advanced.failedAttempts).toBe(0);

      const previous = generateOtpCode(secret, seconds - 30);
      expect((await login(user.email, PASSWORD, previous)).statusCode).toBe(401);
      // El paso guardado no retrocede.
      expect((await readUser(user.id)).totpLastStep).toBe(otpTimeStep(issuedAt) + 1);
    });

    it('dos ingresos paralelos con el mismo código: solo uno entra', async () => {
      const { user, secret } = await createTotpUser();
      const code = generateOtpCode(secret);
      const results = await Promise.all([
        login(user.email, PASSWORD, code),
        login(user.email, PASSWORD, code),
      ]);
      expect(results.map((res) => res.statusCode).sort()).toEqual([200, 401]);
    });

    it('activar el segundo factor no consume el paso: la interfaz completa el ingreso con el mismo código', async () => {
      const enrolling = await createUser({ role: 'coordinacion' });
      const first = await login(enrolling.email, PASSWORD);
      expect(first.json().totpEnrollmentRequired).toBe(true);
      const token = first.json().accessToken as string;

      const enroll = await app.inject({
        method: 'POST',
        url: '/api/auth/totp/enroll',
        headers: { authorization: `Bearer ${token}` },
      });
      const secret = (enroll.json() as { secret: string }).secret;
      const code = generateOtpCode(secret);
      const activate = await app.inject({
        method: 'POST',
        url: '/api/auth/totp/activate',
        headers: { authorization: `Bearer ${token}` },
        payload: { code },
      });
      expect(activate.statusCode).toBe(200);
      expect((await readUser(enrolling.id)).totpLastStep).toBeNull();

      // LoginPage.tsx (handleEnroll) usa el mismo código para entrar justo después de activar.
      expect((await login(enrolling.email, PASSWORD, code)).statusCode).toBe(200);
    });
  });

  describe('respuestas indistinguibles (SEG-19)', () => {
    it('usuario inexistente, clave errónea, bloqueada con clave errónea e inactiva dan la misma respuesta', async () => {
      const known = await createUser();
      const locked = await createUser({
        failedAttempts: MAX_FAILED_ATTEMPTS,
        lockedUntil: new Date(Date.now() + 10 * 60_000),
      });
      const inactive = await createUser({ status: 'inactivo' });

      const attempts = {
        inexistente: await login('nadie.existe@bienestarpro.local', PASSWORD),
        documentoInexistente: await login('1234567', PASSWORD),
        claveErronea: await login(known.email, WRONG_PASSWORD),
        bloqueadaClaveErronea: await login(locked.email, WRONG_PASSWORD),
        inactivaClaveCorrecta: await login(inactive.email, PASSWORD),
      };

      const expected = {
        statusCode: 401,
        message: 'Credenciales inválidas',
        error: 'Unauthorized',
      };
      const shapes = Object.entries(attempts).map(([name, res]) => ({
        name,
        status: res.statusCode,
        body: res.json(),
        headers: Object.keys(res.headers).sort(),
      }));
      for (const shape of shapes) {
        expect(shape.status, shape.name).toBe(401);
        expect(shape.body, shape.name).toEqual(expected);
        expect(shape.headers, shape.name).toEqual(shapes[0].headers);
        expect(shape.headers, shape.name).not.toContain('retry-after');
      }
    });

    it('con la cuenta bloqueada y la clave correcta responde 429 con Retry-After y mensaje claro', async () => {
      const user = await createUser({
        failedAttempts: MAX_FAILED_ATTEMPTS,
        lockedUntil: new Date(Date.now() + 10 * 60_000),
      });
      const res = await login(user.email, PASSWORD);
      expect(res.statusCode).toBe(429);
      expect(Number(res.headers['retry-after'])).toBeGreaterThanOrEqual(595);
      expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(600);
      expect(res.json()).toEqual({
        statusCode: 429,
        error: 'Too Many Requests',
        code: 'account_locked',
        message:
          'Tu cuenta está bloqueada temporalmente por varios intentos fallidos. Intenta de nuevo en 10 minutos.',
      });
    });

    it('ejecuta una verificación Argon2 en cada caso; con usuario inexistente usa un hash ficticio reutilizado', async () => {
      const known = await createUser();
      const locked = await createUser({
        failedAttempts: MAX_FAILED_ATTEMPTS,
        lockedUntil: new Date(Date.now() + 10 * 60_000),
      });
      const verifySpy = vi.mocked(verify);

      async function hashesChecked(identifier: string, password: string): Promise<string[]> {
        verifySpy.mockClear();
        await login(identifier, password);
        return verifySpy.mock.calls.map((call) => call[0] as string);
      }

      const missing = await hashesChecked('nadie.existe@bienestarpro.local', PASSWORD);
      expect(missing).toHaveLength(1);
      expect(missing[0]).toMatch(/^\$argon2id\$/);
      expect(missing[0]).not.toBe(known.passwordHash);
      // Mismos parámetros (m, t, p) que los hashes reales: el tiempo es comparable.
      const parameters = (value: string): string => value.split('$').slice(0, 4).join('$');
      expect(parameters(missing[0])).toBe(parameters(known.passwordHash));

      expect(await hashesChecked('otro.inexistente@bienestarpro.local', PASSWORD)).toEqual(missing);
      expect(await hashesChecked(known.email, WRONG_PASSWORD)).toEqual([known.passwordHash]);
      expect(await hashesChecked(known.email, PASSWORD)).toEqual([known.passwordHash]);
      expect(await hashesChecked(locked.email, WRONG_PASSWORD)).toEqual([locked.passwordHash]);
      expect(await hashesChecked(locked.email, PASSWORD)).toEqual([locked.passwordHash]);
    });
  });

  describe('auditoría sin el identificador tecleado (SEG-18)', () => {
    async function auditRowsFor(hmac: string) {
      return db
        .select()
        .from(auditLog)
        .where(dsql`${auditLog.detail}->>'identifierHmac' = ${hmac}`);
    }

    it('login.failed guarda el tipo y un HMAC; nunca el valor', async () => {
      const known = await createUser();
      // Alguien escribió su clave en el campo del identificador.
      // Único por corrida: la bitácora es solo de inserción y las filas anteriores permanecen.
      const typedPassword = `ClaveTecleada-${randomInt(1_000_000_000)}-${Date.now()}*`;
      await login(typedPassword, WRONG_PASSWORD);
      await login(known.email, WRONG_PASSWORD);
      await login(known.document, WRONG_PASSWORD);

      const secret = process.env.JWT_SECRET as string;
      const typedRows = await auditRowsFor(hashLoginIdentifier(typedPassword, secret));
      expect(typedRows).toHaveLength(1);
      expect(typedRows[0].action).toBe('login.failed');
      expect(typedRows[0].actorEmail).toBeNull();
      expect(typedRows[0].detail).toEqual({
        identifierType: 'other',
        identifierHmac: hashLoginIdentifier(typedPassword, secret),
        reason: 'usuario_no_encontrado_o_inactivo',
      });

      const emailRows = await auditRowsFor(hashLoginIdentifier(known.email, secret));
      expect(emailRows).toHaveLength(1);
      expect(emailRows[0].detail).toMatchObject({
        identifierType: 'email',
        reason: 'credenciales_invalidas',
        bloqueada: false,
      });

      const documentRows = await auditRowsFor(hashLoginIdentifier(known.document, secret));
      expect(documentRows).toHaveLength(1);
      expect(documentRows[0].detail).toMatchObject({ identifierType: 'document' });

      // Ninguna fila de auditoría contiene la clave tecleada ni el documento.
      for (const needle of [typedPassword, known.document]) {
        const leaks = await db
          .select({ id: auditLog.id })
          .from(auditLog)
          .where(dsql`${auditLog.detail}::text like ${`%${needle}%`}`);
        expect(leaks, needle).toHaveLength(0);
      }
    });

    it('login.locked tampoco guarda el identificador', async () => {
      const user = await createUser({
        failedAttempts: MAX_FAILED_ATTEMPTS,
        lockedUntil: new Date(Date.now() + 5 * 60_000),
      });
      expect((await login(user.email, PASSWORD)).statusCode).toBe(429);
      const rows = await auditRowsFor(hashLoginIdentifier(user.email, process.env.JWT_SECRET as string));
      expect(rows.map((row) => row.action)).toEqual(['login.locked']);
      expect(JSON.stringify(rows[0].detail)).not.toContain(user.email);
    });
  });
});
