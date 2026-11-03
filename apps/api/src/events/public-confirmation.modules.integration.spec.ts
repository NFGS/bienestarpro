import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RATE_LIMIT_WINDOW_SECONDS } from '../config/http-config';
import { auditLog, eventParticipants } from '../db/schema';
import { configureHttp } from '../http/bootstrap';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { moduleNameOf, setModule } from '../test-utils/module-gate';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const KEY = 'snacks' as const;
const DAY_MS = 86_400_000;
const PUBLIC_MAX = 12;
const ROUTE = '/api/public/confirmations';
const INVALID_LINK = {
  message: 'Enlace de confirmación inválido',
  error: 'Not Found',
  statusCode: 404,
};

interface EventHandle {
  id: string;
  token: string;
}

/**
 * ADR-0019, regla 3: un endpoint público de un módulo opcional no puede usar `@ModuleGate` (no hay
 * sesión). Resuelve el centro desde el token y, con el módulo inactivo, responde 404 IGUAL que un
 * token inexistente, sin dejar rastro de la confirmación. El límite de uso del grupo `public`
 * (4 por IP en `http-security`, aquí 12) se conserva.
 */
describe('Compuerta de módulo: confirmación pública de refrigerios (POST /api/public/confirmations)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let a1: EventHandle;
  let a2: EventHandle;
  let b1: EventHandle;
  /** Llamadas hechas al endpoint público en este archivo (todas desde 127.0.0.1): gasto del límite de uso. */
  let used = 0;

  const day = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

  const confirm = async (token: string, attending = true) => {
    used += 1;
    return ctx.call(null, 'POST', ROUTE, { token, attending });
  };

  /** Crea y publica un evento en el centro; el aprendiz del centro queda convocado con un token nuevo. */
  async function publishEvent(center: TestCenter, days: number): Promise<EventHandle> {
    const coord = center.users.coordinacion;
    const created = await ctx.call(coord, 'POST', '/api/events', { date: day(days), journey: 'manana' });
    expect(created.statusCode, created.body).toBe(201);
    const id = created.json().id as string;
    const published = await ctx.call(coord, 'POST', `/api/events/${id}/publish`, {});
    expect(published.statusCode, published.body).toBe(200);
    const [participant] = await ctx.inTenant(center, (tx) =>
      tx.select().from(eventParticipants).where(eq(eventParticipants.eventId, id)),
    );
    return { id, token: participant.qrToken };
  }

  const participantOf = async (center: TestCenter, handle: EventHandle) => {
    const [row] = await ctx.inTenant(center, (tx) =>
      tx.select().from(eventParticipants).where(eq(eventParticipants.qrToken, handle.token)),
    );
    return row;
  };

  const confirmationAudits = (event: EventHandle) =>
    ctx.sql<{ n: number }[]>`
      select count(*)::int as n from audit_log
      where entity_id = ${event.id} and action in ('event.confirmation_accepted', 'event.confirmation_declined')`;

  beforeAll(async () => {
    ctx = await createTwoCenters({
      learnerConsent: true,
      tag: 'mod-public',
      enableModules: [KEY],
      // Mismo montaje que main.ts: el limitador solo cubre rutas registradas después de él.
      beforeInit: (app) =>
        configureHttp(app, {
          hsts: false,
          rateLimit: {
            enabled: true,
            max: 100_000,
            windowSeconds: DEFAULT_RATE_LIMIT_WINDOW_SECONDS,
            loginMax: 100_000,
            publicMax: PUBLIC_MAX,
          },
        }),
    });
    ({ A, B } = ctx);
    a1 = await publishEvent(A, 30);
    a2 = await publishEvent(A, 31);
    b1 = await publishEvent(B, 30);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('con el módulo activo confirma como siempre: 200, estado «confirmado» y registro en la bitácora', async () => {
    const res = await confirm(a1.token);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ outcome: 'confirmed', attending: true, eventId: a1.id });
    expect(await participantOf(A, a1)).toMatchObject({ status: 'confirmado' });
    expect((await participantOf(A, a1)).confirmedAt).not.toBeNull();
    expect((await confirmationAudits(a1))[0].n).toBe(1);
  });

  it('con el módulo inactivo responde 404 idéntico a un token inexistente y NO deja rastro de la confirmación', async () => {
    await setModule(ctx, A.id, KEY, false);
    const unknown = await confirm(randomUUID());
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual(INVALID_LINK);

    for (const attending of [true, false]) {
      const inactive = await confirm(a2.token, attending);
      expect(inactive.statusCode, `attending=${attending}`).toBe(404);
      expect(inactive.json()).toEqual(INVALID_LINK);
      // Indistinguible de un token que no existe: mismo cuerpo, misma forma, ni una pista del módulo.
      expect(inactive.body).toBe(unknown.body);
      expect(inactive.headers['content-type']).toBe(unknown.headers['content-type']);
      expect(inactive.body).not.toContain('MODULE_DISABLED');
      expect(inactive.body).not.toContain(moduleNameOf(KEY));
    }

    // La confirmación se deshizo: el participante sigue convocado, sin fecha de respuesta ni bitácora.
    expect(await participantOf(A, a2)).toMatchObject({ status: 'convocado', confirmedAt: null });
    expect((await confirmationAudits(a2))[0].n).toBe(0);
  });

  it('el módulo apagado enmascara también los 409: un evento cerrado se ve como enlace inválido', async () => {
    // Con el módulo activo, un evento cerrado es un 409 conocido ('El evento no está disponible').
    await setModule(ctx, A.id, KEY, true);
    const closed = await ctx.call(A.users.coordinacion, 'POST', `/api/events/${a1.id}/close`);
    expect(closed.statusCode, closed.body).toBe(200);
    const whileActive = await confirm(a1.token);
    expect(whileActive.statusCode).toBe(409);
    expect(whileActive.json().message).toBe('El evento no está disponible');

    await setModule(ctx, A.id, KEY, false);
    const whileInactive = await confirm(a1.token);
    expect(whileInactive.statusCode).toBe(404);
    expect(whileInactive.json()).toEqual(INVALID_LINK);
  });

  it('el estado es por centro: con A apagado, B sigue confirmando', async () => {
    const res = await confirm(b1.token, false);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ outcome: 'confirmed', attending: false, eventId: b1.id });
    expect(await participantOf(B, b1)).toMatchObject({ status: 'rechazado' });
  });

  it('al reactivarlo en A, el MISMO token funciona: no se perdió nada y no hay que volver a convocar', async () => {
    await setModule(ctx, A.id, KEY, true);
    const res = await confirm(a2.token, true);
    expect(res.statusCode, res.body).toBe(200);
    expect(await participantOf(A, a2)).toMatchObject({ status: 'confirmado' });
    expect((await confirmationAudits(a2))[0].n).toBe(1);
    const [audit] = await ctx.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(and(eq(auditLog.entityId, a2.id), eq(auditLog.action, 'event.confirmation_accepted')));
    expect(audit.action).toBe('event.confirmation_accepted');
  });

  it('el límite de uso propio de /api/public/* se conserva: las respuestas 404 por módulo inactivo también lo gastan', async () => {
    await setModule(ctx, A.id, KEY, false);
    const remaining = PUBLIC_MAX - used;
    expect(remaining, 'la prueba necesita cupo para ejercer el límite').toBeGreaterThan(1);
    for (let index = 0; index < remaining; index += 1) {
      const res = await confirm(a2.token);
      expect(res.statusCode, `intento ${index + 1} de ${remaining}`).toBe(404);
    }
    const limited = await confirm(a2.token);
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toMatchObject({ statusCode: 429, code: 'rate_limited' });
    // El resto de la API no comparte ese contador.
    const other = await ctx.call(A.users.coordinacion, 'GET', '/api/me/modules');
    expect(other.statusCode).toBe(200);
  });
});
