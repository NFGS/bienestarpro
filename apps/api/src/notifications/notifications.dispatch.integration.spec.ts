import 'reflect-metadata';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DbService } from '../db/db.module';
import { notificationPreferences, notifications, outbox } from '../db/schema';
import { ManualClock, ScriptedEmailAdapter, deferred } from '../test-utils/notification-fakes';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { NOTIFICATION_ADAPTERS } from './adapters';
import { NOTIFICATIONS_CLOCK } from './clock';
import { canTransitionNotification, toColombiaWallClock } from './notification-states';
import {
  DEFAULT_NOTIFICATIONS_CONFIG,
  NOTIFICATIONS_CONFIG,
  type NotificationsConfig,
} from './notifications.config';
import { NotificationsRelay } from './notifications.relay';
import { NotificationsService } from './notifications.service';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const CONFIG: NotificationsConfig = {
  ...DEFAULT_NOTIFICATIONS_CONFIG,
  sendLeaseSeconds: 30,
  maxDeliveryRounds: 3,
  retryBaseDelayMs: 5_000,
  rateLimitPerHour: 2,
  queueName: 'notifications-d1a-dispatch',
};

const HOUR_MS = 3_600_000;

/**
 * Despachador y modo directo (paquete D1a, hallazgo L2): envío fuera de la transacción con
 * arrendamiento, reintentos con retroceso, avisos diferidos con hora persistida y recuperación de
 * un envío que murió a medias. Base de datos real, adaptador de correo programable y reloj manual.
 */
describe('Despachador de notificaciones y modo directo (D1a, L2)', () => {
  const clock = new ManualClock();
  const adapter = new ScriptedEmailAdapter();
  let ctx: TwoCenters;
  let A: TestCenter;
  let service: NotificationsService;
  let dbService: DbService;
  const savedRedisUrl = process.env.REDIS_URL;

  const scopeA = () => ({ centerIds: [A.id] });

  /** Un relay nuevo = una instancia que arranca de cero (nada en memoria). Sin cola: modo directo. */
  const newDirectRelay = () => new NotificationsRelay(dbService, service, clock, CONFIG);

  async function seed(
    recipients: { email: string; userId?: string; name?: string }[],
    payload: Record<string, unknown> = { detail: 'aviso de prueba', critical: false },
  ) {
    const { outboxId } = await service.enqueue({
      centerId: A.id,
      eventType: 'generico',
      recipients: recipients.map((recipient, index) => ({
        name: recipient.name ?? `Destinatario ${index}`,
        email: recipient.email,
        userId: recipient.userId,
      })),
      payload,
    });
    const rows = await ctx.inTenant(A, (tx) =>
      tx.select({ id: notifications.id }).from(notifications).where(eq(notifications.outboxId, outboxId)),
    );
    return { outboxId, ids: rows.map((row) => row.id) };
  }

  const mail = (label: string) => `${ctx.tag}.${label}@bienestarpro.local`;

  /** Retiene el cerrojo de la fila desde otra conexión hasta `release()`. */
  async function holdRowLock(id: string) {
    const release = deferred();
    const locked = deferred();
    const holder = ctx.sql.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${A.id}, true)`;
      await tx`select id from notifications where id = ${id} for update`;
      locked.resolve();
      await release.promise;
    });
    await locked.promise;
    return {
      release: async () => {
        release.resolve();
        await holder;
      },
    };
  }

  /** UPDATE de notifications que están esperando un cerrojo en este momento. */
  const blockedUpdates = async () =>
    (
      await ctx.sql<{ n: number }[]>`
        select count(*)::int as n from pg_stat_activity
         where datname = current_database() and wait_event_type = 'Lock'
           and query ilike 'update "notifications"%'`
    )[0].n;

  const rowOf = (id: string) =>
    ctx.inTenant(A, async (tx) => (await tx.select().from(notifications).where(eq(notifications.id, id)))[0]);

  beforeAll(async () => {
    delete process.env.REDIS_URL;
    ctx = await createTwoCenters({
      tag: 'dispatch',
      configure: (builder) =>
        builder
          .overrideProvider(NOTIFICATION_ADAPTERS)
          .useValue([adapter])
          .overrideProvider(NOTIFICATIONS_CLOCK)
          .useValue(clock)
          .overrideProvider(NOTIFICATIONS_CONFIG)
          .useValue(CONFIG),
    });
    ({ A } = ctx);
    service = ctx.app.get(NotificationsService);
    dbService = ctx.app.get(DbService);
  });

  beforeEach(() => {
    clock.syncWithRealTime();
    adapter.sent.length = 0;
    adapter.onSend = () => undefined;
  });

  afterEach(async () => {
    await ctx.inTenant(A, async (tx) => {
      await tx.delete(notifications);
      await tx.delete(outbox);
      await tx.delete(notificationPreferences);
    });
  });

  afterAll(async () => {
    if (savedRedisUrl !== undefined) {
      process.env.REDIS_URL = savedRedisUrl;
    }
    await ctx?.cleanup();
  });

  it('modo directo: una pasada reclama el outbox, lo publica y entrega; otra pasada no repite nada', async () => {
    const { outboxId, ids } = await seed([{ email: mail('directo.1') }, { email: mail('directo.2') }]);
    const relay = newDirectRelay();

    expect(await relay.tick(scopeA())).toBe(2);

    expect(adapter.sent).toHaveLength(2);
    for (const id of ids) {
      const row = await rowOf(id);
      expect(row.status).toBe('sent');
      expect(row.channelEffective).toBe('email');
      expect(row.lockedBy).toBeNull();
      expect(row.nextAttemptAt).toBeNull();
      expect(row.attempts).toBe(1);
    }
    const [box] = await ctx.inTenant(A, (tx) => tx.select().from(outbox).where(eq(outbox.id, outboxId)));
    expect(box.status).toBe('publicado');

    expect(await relay.tick(scopeA())).toBe(0);
    expect(adapter.sent).toHaveLength(2);
  });

  it('cada intento lleva el id de la notificación como clave de idempotencia (Message-ID del correo)', async () => {
    const { ids } = await seed([{ email: mail('clave') }]);
    await newDirectRelay().tick(scopeA());
    expect(adapter.sent.map((message) => message.idempotencyKey)).toEqual(ids);
  });

  it('(vi) si el adaptador falla, reintenta con retroceso exponencial y termina en failed tras el máximo; cada paso es una transición permitida', async () => {
    adapter.onSend = () => {
      throw new Error('SMTP caído (simulado)');
    };
    const { ids } = await seed([{ email: mail('fallo') }]);
    const [id] = ids;
    const observed: string[] = [(await rowOf(id)).status];
    // El estado «enviando» solo existe mientras el adaptador trabaja: se observa desde dentro.
    const sendObserver = adapter.onSend;
    adapter.onSend = async (message, call) => {
      observed.push((await rowOf(id)).status);
      await sendObserver(message, call);
    };
    const T0 = clock.now().getTime();
    const relay = newDirectRelay();

    // Ronda 1 falla: pendiente con reintento a +5 s.
    await relay.tick(scopeA());
    let row = await rowOf(id);
    observed.push(row.status);
    expect(row.status).toBe('pendiente');
    expect(row.retryCount).toBe(1);
    expect(row.attempts).toBe(1);
    expect(row.nextAttemptAt?.getTime()).toBe(T0 + 5_000);
    expect(row.lastError).toBe('email: SMTP caído (simulado)');
    expect(row.lockedBy).toBeNull();
    expect(row.lockedUntil).toBeNull();

    // Antes de la hora no se reintenta.
    clock.advance(4_999);
    await relay.tick(scopeA());
    expect(adapter.sent).toHaveLength(1);

    // Ronda 2 (a +5 s) falla: el siguiente reintento espera el DOBLE (+10 s).
    clock.advance(1);
    await relay.tick(scopeA());
    row = await rowOf(id);
    observed.push(row.status);
    expect(adapter.sent).toHaveLength(2);
    expect(row.status).toBe('pendiente');
    expect(row.retryCount).toBe(2);
    expect(row.nextAttemptAt?.getTime()).toBe(T0 + 5_000 + 10_000);

    // Ronda 3 (a +15 s) agota el máximo: failed, sin más reintentos.
    clock.advance(10_000);
    await relay.tick(scopeA());
    row = await rowOf(id);
    observed.push(row.status);
    expect(adapter.sent).toHaveLength(3);
    expect(row.status).toBe('failed');
    expect(row.retryCount).toBe(3);
    expect(row.attempts).toBe(3);
    expect(row.nextAttemptAt).toBeNull();
    expect(row.lastError).toBe('email: SMTP caído (simulado)');

    // Terminal: pase el tiempo que pase, nadie vuelve a intentarlo.
    clock.advance(24 * HOUR_MS);
    await relay.tick(scopeA());
    expect(adapter.sent).toHaveLength(3);
    // Los tres reintentos llevaron la misma clave de idempotencia.
    expect(new Set(adapter.sent.map((message) => message.idempotencyKey))).toEqual(new Set([id]));

    expect(observed).toEqual([
      'pendiente',
      'enviando',
      'pendiente',
      'enviando',
      'pendiente',
      'enviando',
      'failed',
    ]);
    for (let index = 1; index < observed.length; index += 1) {
      expect(
        canTransitionNotification(observed[index - 1], observed[index]),
        `${observed[index - 1]} → ${observed[index]}`,
      ).toBe(true);
    }
  });

  it('(vi) processNotification informa la ronda: retry con la hora del reintento y, al final, failed', async () => {
    adapter.onSend = () => {
      throw new Error('SMTP caído (simulado)');
    };
    const { ids } = await seed([{ email: mail('rondas') }]);
    const [id] = ids;
    const T0 = clock.now().getTime();

    const first = await service.processNotification(id, A.id);
    expect(first).toEqual({ outcome: 'retry', until: new Date(T0 + 5_000).toISOString() });
    const second = await service.processNotification(id, A.id);
    expect(second).toEqual({ outcome: 'retry', until: new Date(T0 + 10_000).toISOString() });
    expect(await service.processNotification(id, A.id)).toEqual({ outcome: 'failed' });
    // Un fallo terminal no vuelve a llamar al adaptador.
    expect(await service.processNotification(id, A.id)).toEqual({ outcome: 'failed' });
    expect(adapter.sent).toHaveLength(3);
  });

  it('un fallo transitorio se recupera en la siguiente ronda y deja la notificación enviada sin rastro del error', async () => {
    adapter.onSend = (_message, call) => {
      if (call === 1) {
        throw new Error('timeout (simulado)');
      }
    };
    const { ids } = await seed([{ email: mail('transitorio') }]);
    const relay = newDirectRelay();

    await relay.tick(scopeA());
    expect((await rowOf(ids[0])).status).toBe('pendiente');
    clock.advance(5_000);
    await relay.tick(scopeA());

    const row = await rowOf(ids[0]);
    expect(row.status).toBe('sent');
    expect(row.retryCount).toBe(1);
    expect(row.attempts).toBe(2);
    expect(row.lastError).toBeNull();
    expect(row.nextAttemptAt).toBeNull();
  });

  it('(v) un aviso diferido por horario silencioso se reprograma con hora en la base de datos y sale después del silencio, aun tras reiniciar', async () => {
    const wall = toColombiaWallClock(clock.now());
    const hhmm = (date: Date) =>
      `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
    // Silencio desde una hora antes hasta una hora después de «ahora» (hora de Colombia), sea cual sea la hora real.
    await ctx.inTenant(A, (tx) =>
      tx.insert(notificationPreferences).values({
        centerId: A.id,
        userId: A.users.coordinacion.id,
        quietHoursStart: hhmm(new Date(wall.getTime() - HOUR_MS)),
        quietHoursEnd: hhmm(new Date(wall.getTime() + HOUR_MS)),
      }),
    );
    const { ids } = await seed([{ email: A.users.coordinacion.email, userId: A.users.coordinacion.id }]);

    await newDirectRelay().tick(scopeA());

    let row = await rowOf(ids[0]);
    expect(row.status).toBe('pendiente');
    expect(row.retryCount).toBe(0); // diferir no es fallar
    expect(adapter.sent).toHaveLength(0);
    const until = row.nextAttemptAt as Date;
    expect(until.getTime()).toBeGreaterThan(clock.now().getTime());
    expect(until.getTime()).toBeLessThanOrEqual(clock.now().getTime() + HOUR_MS);

    // Sigue en silencio: otra instancia, sin memoria de la anterior, no la envía.
    await newDirectRelay().tick(scopeA());
    expect(adapter.sent).toHaveLength(0);

    // Termina el silencio: una instancia nueva la toma de la base de datos y la envía.
    clock.advance(2 * HOUR_MS);
    await newDirectRelay().tick(scopeA());
    row = await rowOf(ids[0]);
    expect(row.status).toBe('sent');
    expect(row.nextAttemptAt).toBeNull();
    expect(adapter.sent).toHaveLength(1);
  });

  it('(v) un aviso crítico ignora el horario silencioso', async () => {
    const wall = toColombiaWallClock(clock.now());
    const hhmm = (date: Date) =>
      `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
    await ctx.inTenant(A, (tx) =>
      tx.insert(notificationPreferences).values({
        centerId: A.id,
        userId: A.users.coordinacion.id,
        quietHoursStart: hhmm(new Date(wall.getTime() - HOUR_MS)),
        quietHoursEnd: hhmm(new Date(wall.getTime() + HOUR_MS)),
      }),
    );
    const { ids } = await seed(
      [{ email: A.users.coordinacion.email, userId: A.users.coordinacion.id }],
      { detail: 'urgente', critical: true },
    );
    await newDirectRelay().tick(scopeA());
    expect((await rowOf(ids[0])).status).toBe('sent');
  });

  it('(v) el límite por hora difiere los avisos que sobran y los envía cuando la ventana se libera', async () => {
    const same = mail('limite');
    const { ids } = await seed([{ email: same }, { email: same }, { email: same }]);
    const T0 = clock.now().getTime();

    await newDirectRelay().tick(scopeA());

    const rows = await Promise.all(ids.map((id) => rowOf(id)));
    expect(rows.filter((row) => row.status === 'sent')).toHaveLength(2);
    const waiting = rows.filter((row) => row.status === 'pendiente');
    expect(waiting).toHaveLength(1);
    expect(waiting[0].nextAttemptAt?.getTime()).toBe(T0 + HOUR_MS);
    expect(waiting[0].retryCount).toBe(0);
    expect(adapter.sent).toHaveLength(2);

    // Dentro de la hora no se envía.
    clock.advance(HOUR_MS - 1);
    await newDirectRelay().tick(scopeA());
    expect(adapter.sent).toHaveLength(2);

    // La ventana se liberó (los dos envíos tienen más de una hora): sale el que esperaba.
    clock.advance(1_001);
    await newDirectRelay().tick(scopeA());
    expect(adapter.sent).toHaveLength(3);
    expect((await rowOf(waiting[0].id)).status).toBe('sent');
  });

  it('(vii) un envío que murió a medias se recupera al vencer el arrendamiento, y el despachador lento no pisa al que lo recuperó', async () => {
    const gate = deferred();
    const entered = deferred();
    adapter.onSend = async (_message, call) => {
      if (call === 1) {
        entered.resolve();
        await gate.promise; // el «proceso» que se cuelga o muere a mitad del envío
      }
    };
    const { ids } = await seed([{ email: mail('caida') }]);
    const [id] = ids;
    const T0 = clock.now().getTime();

    const slow = service.processNotification(id, A.id);
    await entered.promise;

    // Mientras envía: enviando, con ficha y arrendamiento; la fila NO está bloqueada ni hay transacción abierta.
    const mid = await rowOf(id);
    expect(mid.status).toBe('enviando');
    expect(mid.lockedBy).toBeTruthy();
    expect(mid.lockedUntil?.getTime()).toBe(T0 + CONFIG.sendLeaseSeconds * 1000);

    // Otro despachador, con el arrendamiento vivo, no envía: la tiene otra instancia.
    expect(await service.processNotification(id, A.id)).toEqual({
      outcome: 'deferred',
      until: (mid.lockedUntil as Date).toISOString(),
    });
    await newDirectRelay().tick(scopeA());
    expect(adapter.sent).toHaveLength(1);

    // Vence el arrendamiento: una instancia nueva la recupera y la envía (al menos una vez).
    clock.advance(CONFIG.sendLeaseSeconds * 1000);
    await newDirectRelay().tick(scopeA());
    expect(adapter.sent).toHaveLength(2);
    expect(adapter.sent.map((message) => message.idempotencyKey)).toEqual([id, id]);
    const recovered = await rowOf(id);
    expect(recovered.status).toBe('sent');
    expect(recovered.lockedBy).toBeNull();
    expect(recovered.lockedUntil).toBeNull();

    // El despachador lento por fin termina: su ficha ya no es la vigente, no escribe nada.
    gate.resolve();
    expect(await slow).toEqual({ outcome: 'sent', channel: 'email' });
    const after = await rowOf(id);
    expect(after.status).toBe('sent');
    expect(after.updatedAt.getTime()).toBe(recovered.updatedAt.getTime());
    expect(after.attempts).toBe(recovered.attempts);
  });

  it('(vii) un despachador lento cuyo fallo llega tarde no pisa el resultado exitoso de quien lo recuperó', async () => {
    const gate = deferred();
    const entered = deferred();
    adapter.onSend = async (_message, call) => {
      if (call === 1) {
        entered.resolve();
        await gate.promise;
        throw new Error('timeout tardío (simulado)');
      }
    };
    const { ids } = await seed([{ email: mail('tarde') }]);
    const [id] = ids;

    const slow = service.processNotification(id, A.id);
    await entered.promise;
    clock.advance(CONFIG.sendLeaseSeconds * 1000);
    await newDirectRelay().tick(scopeA());
    expect((await rowOf(id)).status).toBe('sent');

    gate.resolve();
    const lateOutcome = await slow;
    // No sabe cómo terminó la otra pasada: se da por diferido y no toca la fila.
    expect(lateOutcome.outcome).toBe('deferred');
    const row = await rowOf(id);
    expect(row.status).toBe('sent');
    expect(row.retryCount).toBe(0);
    expect(row.lastError).toBeNull();
  });

  it('dos despachadores simultáneos sobre la misma notificación: solo uno envía (el UPDATE condicional es el cerrojo)', async () => {
    const gate = deferred();
    const entered = deferred();
    adapter.onSend = async () => {
      entered.resolve();
      await gate.promise;
    };
    const { ids } = await seed([{ email: mail('carrera') }]);

    // Barrera determinista: con el cerrojo de la fila en poder de la prueba, los dos despachadores
    // leen «pendiente» y quedan bloqueados en su UPDATE; al soltarlo compiten de verdad.
    const lock = await holdRowLock(ids[0]);
    const both = Promise.all([
      service.processNotification(ids[0], A.id),
      service.processNotification(ids[0], A.id),
    ]);
    await vi.waitFor(async () => {
      expect(await blockedUpdates()).toBe(2);
    });
    await lock.release();
    await entered.promise;
    gate.resolve();
    const results = await both;

    expect(adapter.sent).toHaveLength(1);
    expect(results.map((result) => result.outcome).sort()).toEqual(['deferred', 'sent']);
    expect((await rowOf(ids[0])).status).toBe('sent');
  });

  it('una notificación ya enviada no se reenvía aunque alguien la despache otra vez', async () => {
    const { ids } = await seed([{ email: mail('repetida') }]);
    expect(await service.processNotification(ids[0], A.id)).toEqual({ outcome: 'sent', channel: 'email' });
    expect(await service.processNotification(ids[0], A.id)).toEqual({ outcome: 'sent', channel: 'email' });
    expect(adapter.sent).toHaveLength(1);
  });

  it('una notificación que no existe termina como failed sin llamar al adaptador', async () => {
    expect(
      await service.processNotification('00000000-0000-4000-8000-000000000000', A.id),
    ).toEqual({ outcome: 'failed' });
    expect(adapter.sent).toHaveLength(0);
  });
});
