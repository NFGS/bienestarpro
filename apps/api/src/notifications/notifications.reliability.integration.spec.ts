import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Queue } from 'bullmq';
import { eq } from 'drizzle-orm';
import IORedis from 'ioredis';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DbService, type Database } from '../db/db.module';
import { notifications, outbox } from '../db/schema';
import { FakeJobQueue, ManualClock } from '../test-utils/notification-fakes';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { NOTIFICATIONS_CLOCK } from './clock';
import {
  DEFAULT_NOTIFICATIONS_CONFIG,
  NOTIFICATIONS_CONFIG,
  type NotificationsConfig,
} from './notifications.config';
import { NotificationsRelay, type NotificationJobData } from './notifications.relay';
import { NotificationsService } from './notifications.service';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** Redis real solo para la prueba de `jobId`; la aplicación de prueba no abre su propio worker. */
const REDIS_URL = process.env.REDIS_URL;

const CONFIG: NotificationsConfig = {
  ...DEFAULT_NOTIFICATIONS_CONFIG,
  outboxLeaseSeconds: 30,
  rescueAfterSeconds: 120,
  enqueueTimeoutMs: 2_000,
  queueName: 'notifications-d1a-relay',
};

/**
 * Relay del outbox: arrendamiento, publicación tras encolar y `jobId` (paquete D1a, hallazgo L2).
 *
 * Todo corre contra la base de datos real con la cola falsa de `test-utils/notification-fakes.ts`
 * (y, para el `jobId`, una cola BullMQ real con un nombre propio) y un reloj manual: ningún
 * `sleep`, ninguna fecha fija. Cada relay se acota a los centros de la prueba (`centerIds`) para no
 * reclamar el outbox de otros archivos que comparten la base de datos.
 */
describe('Relay del outbox: nada se pierde, nada se duplica (D1a, L2)', () => {
  const clock = new ManualClock();
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let service: NotificationsService;
  let dbService: DbService;
  const savedRedisUrl = process.env.REDIS_URL;

  const scopeA = () => ({ centerIds: [A.id] });

  function makeRelay(queue: FakeJobQueue | undefined, overrides: Partial<NotificationsConfig> = {}) {
    const relay = new NotificationsRelay(dbService, service, clock, { ...CONFIG, ...overrides });
    relay.useQueue(queue);
    return relay;
  }

  async function seed(center: TestCenter, recipients: number, label: string) {
    const { outboxId } = await service.enqueue({
      centerId: center.id,
      eventType: 'generico',
      recipients: Array.from({ length: recipients }, (_, index) => ({
        name: `Destinatario ${label} ${index}`,
        email: `${ctx.tag}.${label}.${index}@bienestarpro.local`,
      })),
      payload: { detail: `prueba ${label}`, critical: false },
    });
    return { outboxId, notificationIds: await notificationIdsOf(center, outboxId) };
  }

  const notificationIdsOf = (center: TestCenter, outboxId: string) =>
    ctx.inTenant(center, async (tx) =>
      (await tx.select({ id: notifications.id }).from(notifications).where(eq(notifications.outboxId, outboxId))).map(
        (row) => row.id,
      ),
    );

  const outboxRow = (center: TestCenter, id: string) =>
    ctx.inTenant(center, async (tx) => (await tx.select().from(outbox).where(eq(outbox.id, id)))[0]);

  /** Lo que haría una instancia del relay que muere justo después de reclamar. */
  const claimAs = (owner: string, centers: TestCenter[], limit = 20) =>
    ctx.sql<{ id: string }[]>`
      select id from claim_pending_outbox(
        ${limit}::integer, ${CONFIG.outboxLeaseSeconds}::integer, ${owner}::text,
        ${clock.now().toISOString()}::timestamptz, ${`{${centers.map((center) => center.id).join(',')}}`}::uuid[])`;

  beforeAll(async () => {
    delete process.env.REDIS_URL;
    ctx = await createTwoCenters({
      tag: 'rel-outbox',
      configure: (builder) =>
        builder
          .overrideProvider(NOTIFICATIONS_CLOCK)
          .useValue(clock)
          .overrideProvider(NOTIFICATIONS_CONFIG)
          .useValue(CONFIG),
    });
    ({ A, B } = ctx);
    service = ctx.app.get(NotificationsService);
    dbService = ctx.app.get(DbService);
  });

  beforeEach(() => {
    clock.syncWithRealTime();
  });

  afterEach(async () => {
    for (const center of [A, B]) {
      await ctx.inTenant(center, async (tx) => {
        await tx.delete(notifications);
        await tx.delete(outbox);
      });
    }
  });

  afterAll(async () => {
    if (savedRedisUrl !== undefined) {
      process.env.REDIS_URL = savedRedisUrl;
    }
    await ctx?.cleanup();
  });

  it('el reclamo es un arrendamiento: deja la fila «reclamado» con dueño y vencimiento, no «publicado»', async () => {
    const { outboxId } = await seed(A, 2, 'arrendamiento');

    const claimed = await claimAs('instancia-1', [A]);
    expect(claimed.map((row) => row.id)).toEqual([outboxId]);

    const row = await outboxRow(A, outboxId);
    expect(row.status).toBe('reclamado');
    expect(row.claimedBy).toBe('instancia-1');
    expect(row.claimedUntil?.getTime()).toBe(clock.now().getTime() + CONFIG.outboxLeaseSeconds * 1000);
    expect(row.publishedAt).toBeNull();

    // Mientras el arrendamiento vive nadie más la reclama; al vencer (límite inclusivo), sí.
    expect(await claimAs('instancia-2', [A])).toHaveLength(0);
    clock.advance(CONFIG.outboxLeaseSeconds * 1000 - 1);
    expect(await claimAs('instancia-2', [A])).toHaveLength(0);
    clock.advance(1);
    expect((await claimAs('instancia-2', [A])).map((r) => r.id)).toEqual([outboxId]);
    expect((await outboxRow(A, outboxId)).claimedBy).toBe('instancia-2');
  });

  it('solo publica quien sigue sosteniendo la fila: una instancia que perdió el arrendamiento no puede marcarla', async () => {
    const { outboxId } = await seed(A, 1, 'dueno');
    await claimAs('vieja', [A]);
    clock.advance(CONFIG.outboxLeaseSeconds * 1000);
    await claimAs('nueva', [A]);

    const mark = (owner: string) =>
      ctx.sql<{ published: boolean }[]>`
        select mark_outbox_published(${outboxId}::uuid, ${owner}::text, ${clock.now().toISOString()}::timestamptz) as published`;
    expect((await mark('vieja'))[0].published).toBe(false);
    expect((await outboxRow(A, outboxId)).status).toBe('reclamado');
    expect((await mark('nueva'))[0].published).toBe(true);

    const row = await outboxRow(A, outboxId);
    expect(row.status).toBe('publicado');
    expect(row.claimedBy).toBeNull();
    expect(row.claimedUntil).toBeNull();
    expect(row.publishedAt?.getTime()).toBe(clock.now().getTime());
    // Una fila ya publicada no se reclama ni se vuelve a marcar.
    expect(await claimAs('otra', [A])).toHaveLength(0);
    expect((await mark('nueva'))[0].published).toBe(false);
  });

  it('(i) la instancia muere tras reclamar y antes de encolar: otra la toma al vencer el arrendamiento; no se pierde ni se duplica', async () => {
    const { outboxId, notificationIds } = await seed(A, 3, 'caida');
    await claimAs('instancia-muerta', [A]);

    const queue = new FakeJobQueue();
    const relay = makeRelay(queue);
    // Con el arrendamiento vivo no se toca nada.
    await relay.tick(scopeA());
    expect(queue.attempts).toHaveLength(0);
    expect((await outboxRow(A, outboxId)).claimedBy).toBe('instancia-muerta');

    clock.advance(CONFIG.outboxLeaseSeconds * 1000);
    await relay.tick(scopeA());

    expect([...queue.attemptsPerNotification().values()]).toEqual([1, 1, 1]);
    expect(new Set(queue.acceptedNotificationIds())).toEqual(new Set(notificationIds));
    const row = await outboxRow(A, outboxId);
    expect(row.status).toBe('publicado');
    expect(row.claimedBy).toBeNull();

    // La instancia «muerta» despierta tarde e intenta publicar: ya no es suya.
    const late = await ctx.sql<{ published: boolean }[]>`
      select mark_outbox_published(${outboxId}::uuid, 'instancia-muerta'::text, ${clock.now().toISOString()}::timestamptz) as published`;
    expect(late[0].published).toBe(false);
    // Y una pasada posterior no vuelve a encolar nada.
    await relay.tick(scopeA());
    expect(queue.attempts).toHaveLength(3);
  });

  it('(i) muere a medio encolar: la siguiente instancia vuelve a ofrecer todo y la cola ignora lo que ya tenía', async () => {
    const { notificationIds } = await seed(A, 3, 'medio');
    const queue = new FakeJobQueue();
    // La instancia muerta alcanzó a dejar UN trabajo en la cola antes de morir.
    await queue.add('send', { notificationId: notificationIds[0], centerId: A.id }, { jobId: notificationIds[0] });
    await claimAs('instancia-muerta', [A]);
    clock.advance(CONFIG.outboxLeaseSeconds * 1000);

    await makeRelay(queue).tick(scopeA());

    expect(queue.accepted.size).toBe(3);
    expect(new Set(queue.acceptedNotificationIds())).toEqual(new Set(notificationIds));
    // El primero se ofreció dos veces (la cola ignoró la segunda); los demás, una.
    expect(queue.attemptsPerNotification().get(notificationIds[0])).toBe(2);
    expect(queue.attemptsPerNotification().get(notificationIds[1])).toBe(1);
  });

  it('(ii) si queue.add falla, la fila se libera para el próximo ciclo y se reintenta sin perder ni duplicar nada', async () => {
    const { outboxId, notificationIds } = await seed(A, 3, 'fallo');
    const queue = new FakeJobQueue();
    queue.failWhen = (call) => call === 2;
    const relay = makeRelay(queue);

    await relay.tick(scopeA());
    let row = await outboxRow(A, outboxId);
    expect(row.status).toBe('pendiente');
    expect(row.claimedBy).toBeNull();
    expect(row.publishedAt).toBeNull();
    expect(queue.accepted.size).toBe(1);

    await relay.tick(scopeA());
    row = await outboxRow(A, outboxId);
    expect(row.status).toBe('publicado');
    expect(new Set(queue.acceptedNotificationIds())).toEqual(new Set(notificationIds));
    expect(queue.accepted.size).toBe(3);
    // 2 intentos en la primera pasada (uno falló) + 3 en la segunda; la cola ignoró el repetido.
    expect(queue.attempts).toHaveLength(5);
  });

  it('publicado solo DESPUÉS de encolar todas las notificaciones: durante cada add la fila sigue «reclamado»', async () => {
    const { outboxId } = await seed(A, 3, 'orden');
    const queue = new FakeJobQueue();
    const seen: string[] = [];
    queue.onAdd = async () => {
      seen.push((await outboxRow(A, outboxId)).status);
    };

    await makeRelay(queue).tick(scopeA());

    expect(seen).toEqual(['reclamado', 'reclamado', 'reclamado']);
    expect((await outboxRow(A, outboxId)).status).toBe('publicado');
  });

  it('un queue.add que se cuelga no cuelga el ciclo: vence el tiempo de espera y la fila se libera', async () => {
    const { outboxId } = await seed(A, 1, 'colgado');
    const queue = new FakeJobQueue();
    queue.onAdd = () => new Promise<void>(() => undefined);
    const relay = makeRelay(queue, { enqueueTimeoutMs: 200 });

    await relay.tick(scopeA());

    const row = await outboxRow(A, outboxId);
    expect(row.status).toBe('pendiente');
    expect(row.claimedBy).toBeNull();
  });

  it('(iii) dos relays concurrentes sobre 200 filas: cada notificación se encola exactamente una vez', async () => {
    await ctx.inTenant(A, async (tx) => {
      for (let index = 0; index < 200; index += 1) {
        await service.enqueue(
          {
            centerId: A.id,
            eventType: 'generico',
            recipients: [{ name: `Carga ${index}`, email: `${ctx.tag}.carga.${index}@bienestarpro.local` }],
            payload: { detail: 'carga', critical: false },
          },
          tx as unknown as Database,
        );
      }
    });
    const all = await ctx.inTenant(A, (tx) => tx.select({ id: notifications.id }).from(notifications));
    expect(all).toHaveLength(200);

    // La cola cede el turno en cada add para que los dos relays se intercalen de verdad.
    const queue = new FakeJobQueue();
    queue.onAdd = () => new Promise<void>((resolve) => setImmediate(resolve));
    const relays = [makeRelay(queue, { relayBatchSize: 7 }), makeRelay(queue, { relayBatchSize: 7 })];
    expect(relays[0].instanceId).not.toBe(relays[1].instanceId);

    let handled = 0;
    const perRelay = [0, 0];
    for (let round = 0; round < 60; round += 1) {
      const results = await Promise.all(relays.map((relay) => relay.tick(scopeA())));
      perRelay[0] += results[0];
      perRelay[1] += results[1];
      handled += results[0] + results[1];
      const open = await ctx.inTenant(A, (tx) => tx.select({ status: outbox.status }).from(outbox));
      if (open.every((row) => row.status === 'publicado')) {
        break;
      }
    }

    expect(handled).toBe(200);
    // Las dos instancias trabajaron de verdad (no es una prueba con un solo relay).
    expect(perRelay[0]).toBeGreaterThan(0);
    expect(perRelay[1]).toBeGreaterThan(0);
    expect(queue.attempts).toHaveLength(200);
    expect([...queue.attemptsPerNotification().values()].every((times) => times === 1)).toBe(true);
    expect(new Set(queue.acceptedNotificationIds())).toEqual(new Set(all.map((row) => row.id)));
    const rows = await ctx.inTenant(A, (tx) => tx.select({ status: outbox.status }).from(outbox));
    expect(new Set(rows.map((row) => row.status))).toEqual(new Set(['publicado']));
  });

  it('(iv) cada trabajo se encola con jobId = id de la notificación y opciones de reintento para fallos de infraestructura', async () => {
    const { notificationIds } = await seed(A, 2, 'jobid');
    const queue = new FakeJobQueue();
    await makeRelay(queue).tick(scopeA());

    expect(queue.attempts).toHaveLength(2);
    for (const entry of queue.attempts) {
      expect(entry.name).toBe('send');
      expect(entry.opts?.jobId).toBe(entry.data.notificationId);
      expect(entry.data.centerId).toBe(A.id);
      expect(entry.opts?.attempts).toBe(3);
      expect(entry.opts?.removeOnFail).toBe(true);
    }
    expect(new Set(queue.attempts.map((entry) => entry.opts?.jobId))).toEqual(new Set(notificationIds));
  });

  describe.skipIf(!REDIS_URL)('con BullMQ real', () => {
    it('(iv) un jobId repetido no duplica el trabajo: reencolar tras un corte deja los mismos trabajos', async () => {
      const connection = new IORedis(REDIS_URL as string, { maxRetriesPerRequest: null });
      const queue = new Queue<NotificationJobData>(`notifications-d1a-${randomUUID()}`, { connection });
      try {
        const { outboxId, notificationIds } = await seed(A, 3, 'bullmq');
        const relay = makeRelay(undefined);
        relay.useQueue(queue);

        await relay.tick(scopeA());
        const waitingIds = async () => (await queue.getJobs(['waiting', 'delayed'])).map((job) => job.id).sort();
        expect(await waitingIds()).toEqual([...notificationIds].sort());

        // El corte: la fila vuelve a estar disponible (como si nadie hubiera llegado a marcarla).
        await ctx.inTenant(A, (tx) =>
          tx
            .update(outbox)
            .set({ status: 'pendiente', claimedBy: null, claimedUntil: null, publishedAt: null })
            .where(eq(outbox.id, outboxId)),
        );
        await relay.tick(scopeA());

        expect(await waitingIds()).toEqual([...notificationIds].sort());
        expect((await queue.getJobCounts('waiting', 'delayed', 'active')).waiting).toBe(3);
      } finally {
        await queue.obliterate({ force: true }).catch(() => undefined);
        await queue.close();
        await connection.quit();
      }
    });
  });

  it('una notificación con hora de intento futura se encola con retraso (no se adelanta)', async () => {
    const { notificationIds } = await seed(A, 1, 'retraso');
    const notBefore = new Date(clock.now().getTime() + 90_000);
    await ctx.inTenant(A, (tx) =>
      tx.update(notifications).set({ nextAttemptAt: notBefore }).where(eq(notifications.id, notificationIds[0])),
    );
    const queue = new FakeJobQueue();
    await makeRelay(queue).tick(scopeA());
    expect(queue.attempts[0].opts?.delay).toBe(90_000);
  });

  it('el relay acotado a un centro no reclama el outbox de otro', async () => {
    const mine = await seed(A, 1, 'propio');
    const theirs = await seed(B, 1, 'ajeno');
    const queue = new FakeJobQueue();
    await makeRelay(queue).tick(scopeA());

    expect((await outboxRow(A, mine.outboxId)).status).toBe('publicado');
    expect((await outboxRow(B, theirs.outboxId)).status).toBe('pendiente');
    expect(queue.acceptedNotificationIds()).toEqual(mine.notificationIds);
  });

  it('apagado ordenado: libera lo que la instancia aún sostiene y no toca lo de otras', async () => {
    const own = await seed(A, 1, 'apagado-propio');
    const foreign = await seed(A, 1, 'apagado-ajeno');
    const relay = makeRelay(new FakeJobQueue());
    // Esta instancia sostiene la primera fila; otra instancia, la segunda.
    await ctx.sql`
      select id from claim_pending_outbox(1::integer, 30::integer, ${relay.instanceId}::text,
        ${clock.now().toISOString()}::timestamptz, ${`{${A.id}}`}::uuid[])`;
    await ctx.sql`
      select id from claim_pending_outbox(1::integer, 30::integer, 'otra-instancia'::text,
        ${clock.now().toISOString()}::timestamptz, ${`{${A.id}}`}::uuid[])`;
    const owners = [
      (await outboxRow(A, own.outboxId)).claimedBy,
      (await outboxRow(A, foreign.outboxId)).claimedBy,
    ];
    expect(owners.sort()).toEqual([relay.instanceId, 'otra-instancia'].sort());

    await relay.onModuleDestroy();

    const rows = await ctx.inTenant(A, (tx) => tx.select().from(outbox));
    const foreignRow = rows.find((row) => row.claimedBy === 'otra-instancia');
    expect(foreignRow?.status).toBe('reclamado');
    expect(rows.filter((row) => row.status === 'pendiente')).toHaveLength(1);
    expect(rows.some((row) => row.claimedBy === relay.instanceId)).toBe(false);
  });

  it('rescate: un trabajo que se perdió en Redis se vuelve a encolar cuando lleva demasiado vencido, no antes', async () => {
    const { notificationIds } = await seed(A, 2, 'rescate');
    const queue = new FakeJobQueue();
    const relay = makeRelay(queue);
    await relay.tick(scopeA());
    expect(queue.accepted.size).toBe(2);

    queue.clear(); // Redis perdió los trabajos.
    await relay.tick(scopeA());
    expect(queue.accepted.size).toBe(0); // todavía dentro de la ventana de gracia

    clock.advance((CONFIG.rescueAfterSeconds + 1) * 1000);
    await relay.tick(scopeA());
    expect(new Set(queue.acceptedNotificationIds())).toEqual(new Set(notificationIds));
  });

  it('rescate: una notificación diferida o en reintento no se rescata antes de su hora', async () => {
    const { notificationIds } = await seed(A, 1, 'rescate-futuro');
    const queue = new FakeJobQueue();
    const relay = makeRelay(queue);
    await relay.tick(scopeA());
    await ctx.inTenant(A, (tx) =>
      tx
        .update(notifications)
        .set({ nextAttemptAt: new Date(clock.now().getTime() + 3600_000) })
        .where(eq(notifications.id, notificationIds[0])),
    );
    queue.clear();

    clock.advance((CONFIG.rescueAfterSeconds + 1) * 1000);
    await relay.tick(scopeA());

    expect(queue.accepted.size).toBe(0);
  });
});
