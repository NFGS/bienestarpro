import 'reflect-metadata';
import {
  ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'argon2';
import { eq } from 'drizzle-orm';
import type { LightMyRequestResponse } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DbService } from '../db/db.module';
import { users } from '../db/schema';
import {
  createTwoCenters,
  SAME_ORIGIN,
  TEST_PASSWORD,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';
import { JwtAuthGuard } from './jwt-auth.guard';
import { createOtpSecret, generateOtpCode } from './otp';
import { PASSWORD_CHANGE_REQUIRED_CODE } from './password-change.decorator';
import {
  REFRESH_COOKIE_NAME,
  clearRefreshCookie,
  hashRefreshToken,
  isWellFormedRefreshToken,
  readCookie,
  serializeRefreshCookie,
} from './refresh-cookie';
import { SESSION_CLOCK, SESSION_CONFIG } from './session-config';
import type { SessionClock, SessionConfig } from './session-config';
import { encryptSecret } from './totp-crypto';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** Clave que cumple la política y no está en la lista de comunes: permite probar `password_reused`. */
const STRONG_CURRENT = 'FrasePropia2026*';
const NEW_PASSWORD = 'NuevaClaveSegura2026*';
const HOUR_MS = 60 * 60 * 1000;

/** Reloj manual: los vencimientos se recorren sin esperar ni fijar fechas reales. */
class ManualClock implements SessionClock {
  private current = new Date('2026-11-02T12:00:00.000Z');
  now(): Date {
    return new Date(this.current);
  }
  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
  reset(): void {
    this.current = new Date('2026-11-02T12:00:00.000Z');
  }
}

/**
 * Sesiones con renovación rotativa (ADR-0021; RF-48; hallazgos L5, SEG-11 y SEG-12).
 * Cada prueba ejerce el flujo HTTP real (ingreso, cookie `httpOnly`, renovación, cierre) contra dos
 * centros reales; el reloj es manual para los vencimientos.
 */
describe('Sesiones: renovación rotativa, CSRF y cambio de contraseña (ADR-0021)', () => {
  const clock = new ManualClock();
  let ctx: TwoCenters;
  let A: TestCenter;
  let passwordHash: string;
  let counter = 0;

  const app = () => ctx.app;
  const jwt = () => ctx.app.get(JwtService, { strict: false });
  const config = () => ctx.app.get<SessionConfig>(SESSION_CONFIG, { strict: false });

  function cookieLine(res: LightMyRequestResponse, name = REFRESH_COOKIE_NAME): string | undefined {
    const raw = res.headers['set-cookie'];
    if (raw === undefined) {
      return undefined;
    }
    const lines = Array.isArray(raw) ? raw : [raw];
    return lines.find((line) => line.startsWith(`${name}=`));
  }

  function refreshCookie(res: LightMyRequestResponse): string {
    const line = cookieLine(res);
    if (line === undefined) {
      throw new Error(`La respuesta no trae la cookie ${REFRESH_COOKIE_NAME}`);
    }
    const value = line.slice(REFRESH_COOKIE_NAME.length + 1).split(';')[0];
    if (value === '') {
      throw new Error('La cookie de renovación llegó vacía');
    }
    return value;
  }

  function login(identifier: string, extra: Record<string, unknown> = {}) {
    return ctx.call(null, 'POST', '/api/auth/login', {
      identifier,
      password: TEST_PASSWORD,
      ...extra,
    });
  }

  function injectSession(
    url: string,
    token: string | undefined,
    headers: Record<string, string> = {},
  ) {
    return app().inject({
      method: 'POST',
      url,
      headers: {
        ...SAME_ORIGIN,
        ...headers,
        ...(token === undefined ? {} : { cookie: `${REFRESH_COOKIE_NAME}=${token}` }),
      },
    });
  }

  function claims(token: string): { sub: string; totp?: boolean } {
    return jwt().decode<{ sub: string; totp?: boolean }>(token);
  }

  /** Filas de la familia del token, leídas con el rol de aplicación y el ámbito de sesiones. */
  async function familyOf(token: string) {
    const tokenHash = hashRefreshToken(token);
    return ctx.sql.begin(async (tx) => {
      await tx`select set_config('app.auth_scope', 'sessions', true)`;
      return tx<
        {
          token_hash: string;
          rotated_at: Date | null;
          revoked_at: Date | null;
          totp_verified: boolean;
        }[]
      >`
        select token_hash, rotated_at, revoked_at, totp_verified
          from refresh_tokens
         where family_id = (select family_id from refresh_tokens where token_hash = ${tokenHash})`;
    });
  }

  async function auditActionsByActor(userId: string): Promise<string[]> {
    const rows = await ctx.sql<{ action: string }[]>`
      select action from audit_log where actor_id = ${userId} order by created_at`;
    return rows.map((row) => row.action);
  }

  async function auditActionsAbout(entityId: string): Promise<string[]> {
    const rows = await ctx.sql<{ action: string }[]>`
      select action from audit_log where entity_id = ${entityId} order by created_at`;
    return rows.map((row) => row.action);
  }

  async function createUser(overrides: Partial<typeof users.$inferInsert> = {}) {
    counter += 1;
    const [row] = await ctx.db
      .insert(users)
      .values({
        centerId: A.id,
        document: ctx.document(),
        email: ctx.email(`sesion-${counter}`),
        name: `Usuario de sesiones ${counter}`,
        passwordHash,
        role: 'aprendiz',
        ...overrides,
      })
      .returning();
    return row;
  }

  async function createTotpUser() {
    const secret = createOtpSecret();
    const user = await createUser({
      role: 'coordinacion',
      totpSecret: encryptSecret(secret),
      totpEnabledAt: new Date(),
    });
    return { user, secret };
  }

  beforeAll(async () => {
    passwordHash = await hash(TEST_PASSWORD);
    ctx = await createTwoCenters({
      tag: 'ses',
      configure: (builder) => builder.overrideProvider(SESSION_CLOCK).useValue(clock),
    });
    A = ctx.A;
  });

  beforeEach(() => {
    clock.reset();
  });

  afterAll(async () => {
    // `refresh_tokens` no lleva `center_id`, así que la limpieza de `two-centers` llega a ella por
    // la cascada de `users`, con RLS FORCE y sin ámbito. Se vacía antes, dentro del ámbito.
    if (ctx !== undefined) {
      await ctx.sql.begin(async (tx) => {
        await tx`select set_config('app.auth_scope', 'sessions', true)`;
        await tx`delete from refresh_tokens
                  where user_id in (select id from users where email like ${`${ctx.tag}.%`})`;
      });
      await ctx.cleanup();
    }
  });

  describe('Ingreso y cookie de renovación', () => {
    it('entrega el acceso en el cuerpo y el refresh en una cookie httpOnly, SameSite=Strict y Path=/api/auth', async () => {
      const res = await login(A.users.aprendiz.email);
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json();
      expect(body.accessToken).toBeTruthy();
      expect(body.expiresIn).toBe(config().accessTtlSeconds);
      expect(body.sharedDevice).toBe(false);
      expect(body.idleTimeoutSeconds).toBeNull();
      // El token de renovación NUNCA viaja en el cuerpo.
      expect(res.body).not.toContain('refreshToken');
      const line = cookieLine(res);
      expect(line).toBeDefined();
      expect(line).toContain('HttpOnly');
      expect(line).toContain('SameSite=Strict');
      expect(line).toContain('Path=/api/auth');
      expect(line).toContain('Max-Age=');
      // En desarrollo por http no lleva Secure (el navegador descartaría la cookie).
      expect(line).not.toContain('Secure');
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('en producción la cookie lleva Secure (serializador, ADR-0021 §3)', () => {
      const line = serializeRefreshCookie('a'.repeat(43), { secure: true, maxAgeSeconds: 60 });
      expect(line).toContain('Secure');
      expect(line).toContain('HttpOnly');
      expect(line).toContain('SameSite=Strict');
      expect(line).toContain('Path=/api/auth');
      expect(readCookie(`otra=1; ${line}`, REFRESH_COOKIE_NAME)).toBe('a'.repeat(43));
      expect(clearRefreshCookie(true)).toContain('Max-Age=0');
      expect(isWellFormedRefreshToken('a'.repeat(43))).toBe(true);
      expect(isWellFormedRefreshToken('corta')).toBe(false);
      expect(hashRefreshToken('a'.repeat(43))).toMatch(/^[0-9a-f]{64}$/);
    });

    it('en computador compartido la cookie es de sesión, la ventana es corta y vence por inactividad', async () => {
      const res = await login(A.users.aprendiz.email, { sharedDevice: true });
      expect(res.statusCode, res.body).toBe(200);
      expect(cookieLine(res)).not.toContain('Max-Age');
      expect(res.json()).toMatchObject({
        sharedDevice: true,
        idleTimeoutSeconds: config().sharedDeviceIdleTtlSeconds,
      });
      const token = refreshCookie(res);
      clock.advanceMs(config().sharedDeviceIdleTtlSeconds * 1000 + 60_000);
      expect((await injectSession('/api/auth/refresh', token)).statusCode).toBe(401);
    });
  });

  describe('Renovación', () => {
    it('renueva el acceso y rota el token de renovación', async () => {
      const first = await login(A.users.aprendiz.email);
      const t1 = refreshCookie(first);

      const renewed = await injectSession('/api/auth/refresh', t1);
      expect(renewed.statusCode, renewed.body).toBe(200);
      const t2 = refreshCookie(renewed);
      expect(t2).not.toBe(t1);
      expect(renewed.json().accessToken).toBeTruthy();
      expect(renewed.json().user.id).toBe(A.users.aprendiz.id);

      const rows = await familyOf(t1);
      const byHash = new Map(rows.map((row) => [row.token_hash, row]));
      expect(rows).toHaveLength(2);
      expect(byHash.get(hashRefreshToken(t1))?.rotated_at).not.toBeNull();
      expect(byHash.get(hashRefreshToken(t2))?.rotated_at).toBeNull();
      expect(byHash.get(hashRefreshToken(t2))?.revoked_at).toBeNull();
    });

    it('reutilizar un token rotado revoca la familia entera y queda auditado', async () => {
      const first = await login(A.users.aprendiz.email);
      const t1 = refreshCookie(first);
      const renewed = await injectSession('/api/auth/refresh', t1);
      expect(renewed.statusCode).toBe(200);
      const t2 = refreshCookie(renewed);

      const reuse = await injectSession('/api/auth/refresh', t1);
      expect(reuse.statusCode).toBe(401);
      expect(reuse.json().code).toBe('session_expired');
      expect(reuse.json().message).toBe('Tu sesión venció. Ingresa de nuevo.');

      // El sucesor también cae: la familia quedó revocada por completo.
      expect((await injectSession('/api/auth/refresh', t2)).statusCode).toBe(401);
      expect(await auditActionsByActor(A.users.aprendiz.id)).toContain('session.reuse_detected');
      const rows = await familyOf(t1);
      expect(rows.every((row) => row.revoked_at !== null)).toBe(true);
    });

    it('dos renovaciones simultáneas con el mismo token: solo una rota y la reutilización colapsa la familia', async () => {
      const first = await login(A.users.aprendiz.email);
      const t1 = refreshCookie(first);

      const [one, two] = await Promise.all([
        injectSession('/api/auth/refresh', t1),
        injectSession('/api/auth/refresh', t1),
      ]);
      expect([one.statusCode, two.statusCode].sort()).toEqual([200, 401]);

      // Detección estricta de reutilización (sin ventana de gracia): la familia entera queda revocada.
      const rows = await familyOf(t1);
      expect(rows).toHaveLength(2);
      expect(rows.every((row) => row.revoked_at !== null)).toBe(true);
    });

    it('respeta la ventana deslizante', async () => {
      const first = await login(A.users.aprendiz.email);
      let token = refreshCookie(first);
      const idleMs = config().idleTtlSeconds * 1000;

      clock.advanceMs(idleMs - 60_000);
      const renewed = await injectSession('/api/auth/refresh', token);
      expect(renewed.statusCode, renewed.body).toBe(200);
      token = refreshCookie(renewed);

      // Pasada la ventana deslizante desde la última renovación: 401.
      clock.advanceMs(idleMs + HOUR_MS);
      expect((await injectSession('/api/auth/refresh', token)).statusCode).toBe(401);
    });

    it('una familia no vive más allá del máximo absoluto aunque se renueve', async () => {
      const first = await login(A.users.aprendiz.email);
      let token = refreshCookie(first);
      const idleMs = config().idleTtlSeconds * 1000;
      const absoluteMs = config().absoluteTtlSeconds * 1000;

      // Se renueva toda la vida de la familia, sin dejar vencer la ventana deslizante.
      let elapsed = 0;
      while (absoluteMs - elapsed > idleMs) {
        clock.advanceMs(idleMs - 60_000);
        elapsed += idleMs - 60_000;
        const renewed = await injectSession('/api/auth/refresh', token);
        expect(renewed.statusCode, renewed.body).toBe(200);
        token = refreshCookie(renewed);
      }
      // A menos de una ventana del máximo absoluto: el sucesor vence en el máximo, no 12 h después.
      clock.advanceMs(absoluteMs - elapsed - 60_000);
      const nearEnd = await injectSession('/api/auth/refresh', token);
      expect(nearEnd.statusCode, nearEnd.body).toBe(200);
      token = refreshCookie(nearEnd);
      clock.advanceMs(2 * 60_000);
      expect((await injectSession('/api/auth/refresh', token)).statusCode).toBe(401);
    });

    it('la renovación conserva el segundo factor verificado y nunca lo eleva', async () => {
      const { user, secret } = await createTotpUser();
      const verified = await login(user.email, { totpCode: generateOtpCode(secret) });
      expect(verified.statusCode, verified.body).toBe(200);
      expect(claims(verified.json().accessToken).totp).toBe(true);
      const renewed = await injectSession('/api/auth/refresh', refreshCookie(verified));
      expect(renewed.statusCode).toBe(200);
      expect(claims(renewed.json().accessToken).totp).toBe(true);

      // Coordinación sin TOTP enrolado: la familia nace sin verificar y la renovación no la eleva.
      const pending = await login(A.users.coordinacion.email);
      expect(pending.statusCode, pending.body).toBe(200);
      expect(claims(pending.json().accessToken).totp).toBe(false);
      const stillPending = await injectSession('/api/auth/refresh', refreshCookie(pending));
      expect(stillPending.statusCode).toBe(200);
      expect(claims(stillPending.json().accessToken).totp).toBe(false);
    });
  });

  describe('Cierre de sesión', () => {
    it('invalida la renovación, borra la cookie y es idempotente', async () => {
      const first = await login(A.users.aprendiz.email);
      const t1 = refreshCookie(first);

      const closed = await injectSession('/api/auth/logout', t1);
      expect(closed.statusCode).toBe(204);
      expect(cookieLine(closed)).toContain('Max-Age=0');
      expect((await injectSession('/api/auth/refresh', t1)).statusCode).toBe(401);

      // Sin cookie (o con una ya revocada) sigue respondiendo 204.
      expect((await injectSession('/api/auth/logout', undefined)).statusCode).toBe(204);
      expect((await injectSession('/api/auth/logout', t1)).statusCode).toBe(204);
      expect(await auditActionsByActor(A.users.aprendiz.id)).toContain('session.logout');
    });
  });

  describe('Control CSRF de las rutas de sesión', () => {
    it('rechaza ingreso, renovación y cierre con Origin ajeno, Sec-Fetch-Site cross-site o sin cabeceras', async () => {
      const allowed = config().allowedOrigins[0];
      const payload = { identifier: A.users.aprendiz.email, password: TEST_PASSWORD };

      const cases = [
        { name: 'sin cabeceras', headers: {} },
        { name: 'Origin ajeno', headers: { origin: 'https://sitio-ajeno.example' } },
        { name: 'cross-site', headers: { 'sec-fetch-site': 'cross-site' } },
      ];
      for (const { name, headers } of cases) {
        for (const [url, body] of [
          ['/api/auth/login', payload],
          ['/api/auth/refresh', undefined],
          ['/api/auth/logout', undefined],
        ] as const) {
          const res = await app().inject({
            method: 'POST',
            url,
            headers,
            ...(body === undefined ? {} : { payload: body }),
          });
          expect(res.statusCode, `${name} en ${url}`).toBe(403);
          expect(res.json().code, `${name} en ${url}`).toBe('origin_not_allowed');
        }
      }

      // La web real (mismo origen) sí entra: Sec-Fetch-Site o Origin de la lista.
      expect((await login(A.users.aprendiz.email)).statusCode).toBe(200);
      const withOrigin = await app().inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: { origin: allowed },
        payload,
      });
      expect(withOrigin.statusCode, withOrigin.body).toBe(200);
    });
  });

  describe('Cambio de contraseña (SEG-12)', () => {
    it('aplica la política de personas y exige la clave actual', async () => {
      const user = await createUser({ passwordHash: await hash(STRONG_CURRENT) });
      const first = await login(user.email, { password: STRONG_CURRENT });
      expect(first.statusCode, first.body).toBe(200);
      const accessToken = first.json().accessToken as string;
      const t1 = refreshCookie(first);

      const change = (payload: unknown) =>
        app().inject({
          method: 'POST',
          url: '/api/auth/change-password',
          headers: { ...SAME_ORIGIN, authorization: `Bearer ${accessToken}`, cookie: `${REFRESH_COOKIE_NAME}=${t1}` },
          payload: payload as object,
        });

      const wrongCurrent = await change({ currentPassword: 'OtraClaveEquivocada1*', newPassword: NEW_PASSWORD });
      expect(wrongCurrent.statusCode).toBe(400);
      expect(wrongCurrent.json().code).toBe('current_password_invalid');

      const tooShort = await change({ currentPassword: STRONG_CURRENT, newPassword: 'Corta1*' });
      expect(tooShort.statusCode).toBe(400);
      expect(tooShort.json().code).toBe('password_policy');

      const common = await change({ currentPassword: STRONG_CURRENT, newPassword: 'bienestarpro123' });
      expect(common.statusCode).toBe(400);
      expect(common.json().code).toBe('password_policy');

      const same = await change({ currentPassword: STRONG_CURRENT, newPassword: STRONG_CURRENT });
      expect(same.statusCode).toBe(400);
      expect(same.json().code).toBe('password_reused');

      // Nada de eso revocó la sesión: el cambio no ocurrió.
      expect((await injectSession('/api/auth/refresh', t1)).statusCode).toBe(200);
    });

    it('cambia la clave, revoca TODAS las familias y abre una nueva en este dispositivo', async () => {
      const user = await createUser();
      const first = await login(user.email);
      const second = await login(user.email); // otra familia (otro dispositivo)
      const t1 = refreshCookie(first);
      const t2 = refreshCookie(second);
      const accessToken = first.json().accessToken as string;

      const changed = await app().inject({
        method: 'POST',
        url: '/api/auth/change-password',
        headers: { ...SAME_ORIGIN, authorization: `Bearer ${accessToken}`, cookie: `${REFRESH_COOKIE_NAME}=${t1}` },
        payload: { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD },
      });
      expect(changed.statusCode, changed.body).toBe(200);
      expect(changed.json().mustChangePassword).toBe(false);
      const t3 = refreshCookie(changed);

      expect((await injectSession('/api/auth/refresh', t1)).statusCode).toBe(401);
      expect((await injectSession('/api/auth/refresh', t2)).statusCode).toBe(401);
      expect((await injectSession('/api/auth/refresh', t3)).statusCode).toBe(200);

      // La clave nueva sí ingresa y la vieja no.
      expect((await login(user.email)).statusCode).toBe(401);
      const withNew = await login(user.email, { password: NEW_PASSWORD });
      expect(withNew.statusCode, withNew.body).toBe(200);
    });
  });

  describe('Revocación por estado de la cuenta y primer ingreso', () => {
    it('desactivar la cuenta invalida sus sesiones', async () => {
      const user = await createUser();
      const first = await login(user.email);
      const t1 = refreshCookie(first);

      await ctx.db.update(users).set({ status: 'inactivo' }).where(eq(users.id, user.id));
      expect((await injectSession('/api/auth/refresh', t1)).statusCode).toBe(401);
      expect((await login(user.email)).statusCode).toBe(401);
    });

    it('la contraseña temporal bloquea las rutas protegidas salvo el cambio y la sesión actual', async () => {
      const user = await createUser({ mustChangePassword: true });
      const first = await login(user.email);
      expect(first.statusCode, first.body).toBe(200);
      expect(first.json().mustChangePassword).toBe(true);
      const accessToken = first.json().accessToken as string;
      const t1 = refreshCookie(first);
      const auth = { ...SAME_ORIGIN, authorization: `Bearer ${accessToken}` };

      const blocked = await app().inject({ method: 'GET', url: '/api/me/modules', headers: auth });
      expect(blocked.statusCode).toBe(403);
      expect(blocked.json().code).toBe(PASSWORD_CHANGE_REQUIRED_CODE);

      expect((await app().inject({ method: 'GET', url: '/api/auth/me', headers: auth })).statusCode).toBe(200);

      const changed = await app().inject({
        method: 'POST',
        url: '/api/auth/change-password',
        headers: { ...auth, cookie: `${REFRESH_COOKIE_NAME}=${t1}` },
        payload: { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD },
      });
      expect(changed.statusCode, changed.body).toBe(200);

      const token2 = changed.json().accessToken as string;
      const allowed = await app().inject({
        method: 'GET',
        url: '/api/me/modules',
        headers: { ...SAME_ORIGIN, authorization: `Bearer ${token2}` },
      });
      expect(allowed.statusCode, allowed.body).toBe(200);
      // La familia anterior quedó revocada.
      expect((await injectSession('/api/auth/refresh', t1)).statusCode).toBe(401);
    });
  });

  describe('Reinicio del segundo factor (CU-45)', () => {
    it('el superadmin lo reinicia con motivo, revoca sesiones y audita; coordinación no puede', async () => {
      const { user, secret } = await createTotpUser();
      const first = await login(user.email, { totpCode: generateOtpCode(secret) });
      expect(first.statusCode, first.body).toBe(200);
      const t1 = refreshCookie(first);

      const denied = await ctx.call(A.users.coordinacion, 'POST', `/api/users/${user.id}/totp/reset`, {
        reason: 'Extravió el teléfono',
      });
      expect(denied.statusCode).toBe(403);

      const self = await ctx.call(
        ctx.regionalSuperadmin,
        'POST',
        `/api/users/${ctx.regionalSuperadmin.id}/totp/reset`,
        { reason: 'Prueba de reinicio propio' },
      );
      expect(self.statusCode).toBe(400);

      const shortReason = await ctx.call(ctx.regionalSuperadmin, 'POST', `/api/users/${user.id}/totp/reset`, {
        reason: 'abc',
      });
      expect(shortReason.statusCode).toBe(400);

      const reset = await ctx.call(ctx.regionalSuperadmin, 'POST', `/api/users/${user.id}/totp/reset`, {
        reason: 'Extravió el teléfono',
      });
      expect(reset.statusCode, reset.body).toBe(200);
      expect(reset.json()).toMatchObject({ userId: user.id, totpReset: true, sessionsRevoked: 1 });

      expect((await injectSession('/api/auth/refresh', t1)).statusCode).toBe(401);
      const [fresh] = await ctx.db
        .select({ totpSecret: users.totpSecret, totpEnabledAt: users.totpEnabledAt })
        .from(users)
        .where(eq(users.id, user.id));
      expect(fresh.totpSecret).toBeNull();
      expect(fresh.totpEnabledAt).toBeNull();
      expect(await auditActionsAbout(user.id)).toContain('user.totp_reset');
    });
  });

  describe('Aislamiento y defensas de la tabla de sesiones', () => {
    it('sin app.auth_scope el rol de aplicación no ve ninguna fila de refresh_tokens', async () => {
      await login(A.users.aprendiz.email); // garantiza al menos una fila
      const [bare] = await ctx.sql<{ count: string }[]>`select count(*)::text as count from refresh_tokens`;
      expect(bare.count).toBe('0');

      const [scoped] = await ctx.sql.begin(async (tx) => {
        await tx`select set_config('app.auth_scope', 'sessions', true)`;
        return tx<{ count: string }[]>`select count(*)::text as count from refresh_tokens`;
      });
      expect(Number(scoped.count)).toBeGreaterThan(0);
    });

    it('la auditoría de las sesiones no guarda tokens ni hashes', async () => {
      const first = await login(A.users.aprendiz.email);
      const t1 = refreshCookie(first);
      const renewed = await injectSession('/api/auth/refresh', t1);
      const t2 = refreshCookie(renewed);
      await injectSession('/api/auth/refresh', t1); // reutilización: evento auditado

      const rows = await ctx.sql<{ detail: unknown; action: string }[]>`
        select detail, action from audit_log where actor_id = ${A.users.aprendiz.id}`;
      const text = JSON.stringify(rows);
      expect(text).not.toContain(t1);
      expect(text).not.toContain(t2);
      expect(text).not.toContain(hashRefreshToken(t1));
    });

    it('la guarda responde 503 (no 401) si la base falla al verificar el token', async () => {
      const first = await login(A.users.aprendiz.email);
      const accessToken = first.json().accessToken as string;
      const broken = {
        db: { select() { throw new Error('base caída'); } },
        identityDb: { select() { throw new Error('base caída'); } },
      } as unknown as DbService;
      const guard = new JwtAuthGuard(jwt(), broken, new Reflector());
      const context = (authorization?: string) =>
        ({
          switchToHttp: () => ({
            getRequest: () => ({ headers: authorization === undefined ? {} : { authorization } }),
          }),
          getHandler: () => undefined,
          getClass: () => undefined,
        }) as unknown as ExecutionContext;

      await expect(guard.canActivate(context(`Bearer ${accessToken}`))).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      // Sin token (o con uno inválido) sigue siendo 401: no se confunde la sesión con una caída.
      await expect(guard.canActivate(context())).rejects.toBeInstanceOf(UnauthorizedException);
      const healthy = new JwtAuthGuard(jwt(), ctx.app.get(DbService, { strict: false }), new Reflector());
      await expect(healthy.canActivate(context('Bearer token-invalido'))).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });
});

/** El dueño del token puede leerlo del encabezado `Cookie`; nadie más lo ve en el cuerpo. */
describe('Cookie de renovación: lectura y formato (ADR-0021 §3)', () => {
  it('lee solo la cookie pedida y no se confunde con nombres parecidos', () => {
    expect(readCookie(`bp_refresh=${'x'.repeat(43)}; otra=1`, REFRESH_COOKIE_NAME)).toBe('x'.repeat(43));
    expect(readCookie(`bp_refresh_old=${'y'.repeat(43)}`, REFRESH_COOKIE_NAME)).toBeUndefined();
    expect(readCookie(undefined, REFRESH_COOKIE_NAME)).toBeUndefined();
    expect(readCookie('bp_refresh=""', REFRESH_COOKIE_NAME)).toBe('');
  });

  it('genera tokens de 43 caracteres base64url y hashes estables', () => {
    const token = serializeRefreshCookie('z'.repeat(43), { secure: false, maxAgeSeconds: 60 })
      .slice(`${REFRESH_COOKIE_NAME}=`.length)
      .split(';')[0];
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashRefreshToken(token)).toBe(hashRefreshToken(token));
    expect(hashRefreshToken('a'.repeat(43))).not.toBe(hashRefreshToken('z'.repeat(43)));
  });
});
