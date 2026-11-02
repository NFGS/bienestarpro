import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DbService } from '../db/db.module';
import { notifications } from '../db/schema';
import { ScriptedEmailAdapter, deferred } from '../test-utils/notification-fakes';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { NOTIFICATION_ADAPTERS } from './adapters';
import { NotificationsService } from './notifications.service';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;
const ACQUIRE_TIMEOUT_MS = 4_000;

/**
 * La aplicación entera trabaja con un pool de UNA sola conexión (`DATABASE_POOL_MAX=1`). Cada
 * transacción `withTenant` retiene esa conexión hasta terminar, así que cualquier operación que pida
 * una segunda mientras tiene la primera abierta (el defecto de L2 y L7) se queda esperando para
 * siempre: la prueba lo convierte en un fallo claro en vez de un cuelgue.
 */
describe('Una sola conexión alcanza: el envío no la retiene y los productores no piden una segunda (D1a, L2 y L7)', () => {
  const adapter = new ScriptedEmailAdapter();
  let ctx: TwoCenters;
  let A: TestCenter;
  let service: NotificationsService;
  let dbService: DbService;
  const saved = { redis: process.env.REDIS_URL, pool: process.env.DATABASE_POOL_MAX };

  /** Resuelve con el valor, o con `'retenida'` si la conexión no se liberó a tiempo. */
  async function orStuck<T>(work: Promise<T>): Promise<T | 'retenida'> {
    let timer: NodeJS.Timeout | undefined;
    const stuck = new Promise<'retenida'>((resolve) => {
      timer = setTimeout(() => resolve('retenida'), ACQUIRE_TIMEOUT_MS);
    });
    try {
      return await Promise.race([work, stuck]);
    } finally {
      clearTimeout(timer);
    }
  }

  beforeAll(async () => {
    delete process.env.REDIS_URL;
    process.env.DATABASE_POOL_MAX = '1';
    ctx = await createTwoCenters({
      tag: 'pool-uno',
      learnerConsent: true,
      configure: (builder) => builder.overrideProvider(NOTIFICATION_ADAPTERS).useValue([adapter]),
    });
    ({ A } = ctx);
    service = ctx.app.get(NotificationsService);
    dbService = ctx.app.get(DbService);
  });

  afterAll(async () => {
    for (const [name, value] of [
      ['REDIS_URL', saved.redis],
      ['DATABASE_POOL_MAX', saved.pool],
    ] as const) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    await ctx?.cleanup();
  });

  it('(x) mientras el adaptador está enviando, la única conexión del pool está libre', async () => {
    const gate = deferred();
    const entered = deferred();
    adapter.onSend = async () => {
      entered.resolve();
      await gate.promise; // SMTP lento
    };
    const { outboxId } = await service.enqueue({
      centerId: A.id,
      eventType: 'generico',
      recipients: [{ name: 'Destinatario lento', email: ctx.email('lento') }],
      payload: { detail: 'prueba', critical: false },
    });

    const [row] = await dbService.withTenant(A.id, (db) =>
      db.select({ id: notifications.id }).from(notifications),
    );
    const sending = service.processNotification(row.id, A.id);
    await entered.promise;

    // Con el envío en curso, una consulta por el MISMO pool (de una conexión) tiene que pasar.
    const during = await orStuck(
      dbService.withTenant(A.id, (db) =>
        db.select({ status: notifications.status }).from(notifications),
      ),
    );
    expect(during).not.toBe('retenida');
    expect(during).toEqual([{ status: 'enviando' }]);

    gate.resolve();
    expect(await sending).toEqual({ outcome: 'sent', channel: 'email' });
    const after = await dbService.withTenant(A.id, (db) =>
      db.select({ status: notifications.status }).from(notifications),
    );
    expect(after).toEqual([{ status: 'sent' }]);
    expect(outboxId).toBeTruthy();
  });

  it('reuniones: agendar con aviso usa una sola conexión (antes pedía una segunda dentro de la transacción)', async () => {
    const created = await orStuck(
      ctx.call(A.users.coordinacion, 'POST', '/api/meetings', {
        title: 'Reunión con un solo pool',
        startsAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        location: 'Sala 1',
        invitees: [{ inviteeType: 'ficha', inviteeId: A.groupId }],
      }),
    );
    expect(created).not.toBe('retenida');
    if (created === 'retenida') {
      return;
    }
    expect(created.statusCode, created.body).toBe(201);
    expect(created.json().notificationsQueued).toBe(1);
  });

  it('publicaciones: publicar con avisos usa una sola conexión', async () => {
    const made = await ctx.call(A.users.coordinacion, 'POST', '/api/publications', {
      type: 'noticia',
      title: 'Noticia con un solo pool',
      content: 'Contenido',
    });
    expect(made.statusCode, made.body).toBe(201);
    const published = await orStuck(
      ctx.call(A.users.coordinacion, 'POST', `/api/publications/${made.json().id}/publish`),
    );
    expect(published).not.toBe('retenida');
    if (published === 'retenida') {
      return;
    }
    expect(published.statusCode, published.body).toBe(200);
    expect(published.json().notificationsQueued).toBe(1);
  });
});
