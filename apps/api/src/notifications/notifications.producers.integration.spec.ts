import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { count, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { events, meetings, notifications, outbox, publications, surveys } from '../db/schema';
import { deferred } from '../test-utils/notification-fakes';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { NotificationsService } from './notifications.service';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;

/**
 * Productores del hub (paquete D1a, hallazgo L7): publicaciones, encuestas, eventos y reuniones
 * escriben el outbox DENTRO de su transacción de negocio (ADR-0004 D1), y publicar dos veces a la
 * vez (doble clic) difunde una sola vez. Base de datos real; el único doble es un espía sobre
 * `NotificationsService.enqueue` para hacer fallar al productor después de escribir el outbox.
 */
describe('Productores de avisos: atómicos con la acción de negocio y sin doble difusión (D1a, L7)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let service: NotificationsService;
  const savedRedisUrl = process.env.REDIS_URL;

  const coordinator = () => A.users.coordinacion;

  const outboxCount = () =>
    ctx.inTenant(A, async (tx) => (await tx.select({ n: count() }).from(outbox))[0].n);
  const notificationCount = () =>
    ctx.inTenant(A, async (tx) => (await tx.select({ n: count() }).from(notifications))[0].n);

  /** Hace fallar al productor DESPUÉS de que el outbox se escribió en la transacción que le pasó. */
  function failAfterEnqueue() {
    // El 500 esperado no debe llenar la salida de la prueba con la traza del filtro de excepciones.
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const original = service.enqueue.bind(service);
    return vi.spyOn(service, 'enqueue').mockImplementation(async (params, tx) => {
      await original(params, tx);
      throw new Error('fallo simulado después de escribir el outbox');
    });
  }

  async function createPublication(title: string): Promise<string> {
    const res = await ctx.call(coordinator(), 'POST', '/api/publications', {
      type: 'noticia',
      title,
      content: 'Contenido de prueba',
    });
    expect(res.statusCode, res.body).toBe(201);
    return res.json().id as string;
  }

  async function createSurvey(title: string): Promise<string> {
    const res = await ctx.call(coordinator(), 'POST', '/api/surveys', {
      title,
      description: 'Descripción',
      anonymous: false,
      questions: [{ text: '¿Cómo te fue?', type: 'escala', scaleMin: 1, scaleMax: 5 }],
    });
    expect(res.statusCode, res.body).toBe(201);
    return res.json().id as string;
  }

  /** Retiene el cerrojo de la fila desde otra conexión hasta `release()`. */
  async function holdRowLock(table: 'publications' | 'surveys', id: string) {
    const release = deferred();
    const locked = deferred();
    const holder = ctx.sql.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${A.id}, true)`;
      await tx.unsafe(`select id from ${table} where id = '${id}' for update`);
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

  const blockedUpdates = async (table: string) =>
    (
      await ctx.sql<{ n: number }[]>`
        select count(*)::int as n from pg_stat_activity
         where datname = current_database() and wait_event_type = 'Lock'
           and query ilike ${`update "${table}"%`}`
    )[0].n;

  beforeAll(async () => {
    delete process.env.REDIS_URL;
    ctx = await createTwoCenters({ tag: 'producers', enableModules: ['snacks'], learnerConsent: true });
    ({ A } = ctx);
    service = ctx.app.get(NotificationsService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await ctx.inTenant(A, async (tx) => {
      await tx.delete(notifications);
      await tx.delete(outbox);
    });
  });

  afterAll(async () => {
    if (savedRedisUrl !== undefined) {
      process.env.REDIS_URL = savedRedisUrl;
    }
    await ctx?.cleanup();
  });

  describe('(viii) si el productor falla dentro de su transacción, no queda outbox ni cambio de negocio', () => {
    it('publicaciones: publicar', async () => {
      const id = await createPublication('Noticia atómica');
      failAfterEnqueue();

      const failed = await ctx.call(coordinator(), 'POST', `/api/publications/${id}/publish`);
      expect(failed.statusCode).toBe(500);
      const [row] = await ctx.inTenant(A, (tx) => tx.select().from(publications).where(eq(publications.id, id)));
      expect(row.status).toBe('borrador');
      expect(row.publishedAt).toBeNull();
      expect(await outboxCount()).toBe(0);
      expect(await notificationCount()).toBe(0);

      // Control: sin el fallo, la misma acción publica Y deja el aviso (la prueba no pasa en vacío).
      vi.restoreAllMocks();
      const ok = await ctx.call(coordinator(), 'POST', `/api/publications/${id}/publish`);
      expect(ok.statusCode, ok.body).toBe(200);
      expect(ok.json().notificationsQueued).toBe(1);
      expect(await outboxCount()).toBe(1);
      expect(await notificationCount()).toBe(1);
    });

    it('encuestas: publicar', async () => {
      const id = await createSurvey('Encuesta atómica');
      failAfterEnqueue();

      const failed = await ctx.call(coordinator(), 'POST', `/api/surveys/${id}/publish`);
      expect(failed.statusCode).toBe(500);
      const [row] = await ctx.inTenant(A, (tx) => tx.select().from(surveys).where(eq(surveys.id, id)));
      expect(row.status).toBe('borrador');
      expect(await outboxCount()).toBe(0);
      expect(await notificationCount()).toBe(0);

      vi.restoreAllMocks();
      const ok = await ctx.call(coordinator(), 'POST', `/api/surveys/${id}/publish`);
      expect(ok.statusCode, ok.body).toBe(200);
      expect(await outboxCount()).toBe(1);
      expect(await notificationCount()).toBe(1);
    });

    it('eventos (M1): publicar la convocatoria', async () => {
      const created = await ctx.call(coordinator(), 'POST', '/api/events', {
        date: new Date(Date.now() + 30 * DAY_MS).toISOString().slice(0, 10),
        journey: 'manana',
      });
      expect(created.statusCode, created.body).toBe(201);
      const id = created.json().id as string;
      failAfterEnqueue();

      const failed = await ctx.call(coordinator(), 'POST', `/api/events/${id}/publish`, {});
      expect(failed.statusCode).toBe(500);
      const [row] = await ctx.inTenant(A, (tx) => tx.select().from(events).where(eq(events.id, id)));
      expect(row.status).toBe('borrador');
      expect(await outboxCount()).toBe(0);
      expect(await notificationCount()).toBe(0);

      vi.restoreAllMocks();
      const ok = await ctx.call(coordinator(), 'POST', `/api/events/${id}/publish`, {});
      expect(ok.statusCode, ok.body).toBe(200);
      expect(ok.json().notificationsQueued).toBe(1);
      expect(await outboxCount()).toBe(1);
      expect(await notificationCount()).toBe(1);
    });

    it('reuniones: agendar con convocados', async () => {
      const body = {
        title: 'Reunión atómica',
        startsAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        location: 'Sala 1',
        invitees: [{ inviteeType: 'ficha', inviteeId: A.groupId }],
      };
      failAfterEnqueue();

      const failed = await ctx.call(coordinator(), 'POST', '/api/meetings', body);
      expect(failed.statusCode).toBe(500);
      const created = await ctx.inTenant(A, async (tx) => (await tx.select({ n: count() }).from(meetings))[0].n);
      expect(created).toBe(0);
      expect(await outboxCount()).toBe(0);
      expect(await notificationCount()).toBe(0);

      vi.restoreAllMocks();
      const ok = await ctx.call(coordinator(), 'POST', '/api/meetings', body);
      expect(ok.statusCode, ok.body).toBe(201);
      expect(ok.json().notificationsQueued).toBe(1);
      expect(await outboxCount()).toBe(1);
      expect(await notificationCount()).toBe(1);
    });
  });

  describe('(ix) doble clic en publicar: una sola difusión y 409 en la segunda', () => {
    it('publicaciones', async () => {
      const id = await createPublication('Noticia de doble clic');
      // Barrera: con el cerrojo de la fila en poder de la prueba, las DOS peticiones leen «borrador»
      // y quedan bloqueadas en su UPDATE; al soltarlo compiten de verdad.
      const lock = await holdRowLock('publications', id);
      const both = Promise.all([
        ctx.call(coordinator(), 'POST', `/api/publications/${id}/publish`),
        ctx.call(coordinator(), 'POST', `/api/publications/${id}/publish`),
      ]);
      await vi.waitFor(async () => {
        expect(await blockedUpdates('publications')).toBe(2);
      });
      await lock.release();
      const responses = await both;

      expect(responses.map((res) => res.statusCode).sort()).toEqual([200, 409]);
      const conflict = responses.find((res) => res.statusCode === 409);
      expect(conflict?.json().message).toBe('La publicación ya fue publicada');
      expect(await outboxCount()).toBe(1);
      expect(await notificationCount()).toBe(1);
      const [row] = await ctx.inTenant(A, (tx) => tx.select().from(publications).where(eq(publications.id, id)));
      expect(row.status).toBe('publicada');
    });

    it('encuestas', async () => {
      const id = await createSurvey('Encuesta de doble clic');
      const lock = await holdRowLock('surveys', id);
      const both = Promise.all([
        ctx.call(coordinator(), 'POST', `/api/surveys/${id}/publish`),
        ctx.call(coordinator(), 'POST', `/api/surveys/${id}/publish`),
      ]);
      await vi.waitFor(async () => {
        expect(await blockedUpdates('surveys')).toBe(2);
      });
      await lock.release();
      const responses = await both;

      expect(responses.map((res) => res.statusCode).sort()).toEqual([200, 409]);
      const conflict = responses.find((res) => res.statusCode === 409);
      expect(conflict?.json().message).toBe('La encuesta ya fue publicada');
      expect(await outboxCount()).toBe(1);
      expect(await notificationCount()).toBe(1);
    });

    it('publicar de nuevo una publicación ya publicada sigue respondiendo 409 sin difundir otra vez', async () => {
      const id = await createPublication('Noticia ya publicada');
      expect((await ctx.call(coordinator(), 'POST', `/api/publications/${id}/publish`)).statusCode).toBe(200);
      const again = await ctx.call(coordinator(), 'POST', `/api/publications/${id}/publish`);
      expect(again.statusCode).toBe(409);
      expect(await outboxCount()).toBe(1);
    });
  });
});
