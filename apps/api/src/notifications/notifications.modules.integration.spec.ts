import 'reflect-metadata';
import { count, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { notifications, outbox } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { expectModuleDisabled, setModule } from '../test-utils/module-gate';
import { NotificationsRelay } from './notifications.relay';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;
/** Estado de prueba para que ningún relay de OTRO archivo (la base es compartida) entregue los avisos antes de tiempo. */
const HELD = 'retenido';

/**
 * ADR-0019, regla 3 («los avisos ya encolados se entregan»): el relay del outbox no consulta
 * `center_modules`. Apagar un módulo detiene lo NUEVO (el guard rechaza al instante cualquier alta
 * que encolaría más avisos), pero lo que ya está en el outbox se entrega igual. Regla documentada en
 * `NotificationsRelay` y en `decisiones.md` §2.2.
 *
 * El relay reclama el outbox de TODOS los centros, así que esta prueba lo toca lo menos posible:
 * retiene sus propias filas (`retenido`: el reclamo solo toma `pendiente`) mientras prepara el
 * escenario, hace UNA sola pasada del relay y después solo espera el estado en la base de datos.
 */
describe('Relay del outbox: los avisos ya encolados se entregan aunque el módulo que los originó se apague', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let relay: NotificationsRelay;
  let heldInA = 0;
  let totalInA = 0;

  /**
   * Origina avisos con tres módulos distintos (publicación, reunión y encuesta) y retiene sus filas del
   * outbox apenas se crean. Devuelve cuántas retuvo.
   */
  async function originate(center: TestCenter): Promise<number> {
    let held = 0;
    const coord = center.users.coordinacion;
    const publication = await ctx.call(coord, 'POST', '/api/publications', {
      type: 'noticia',
      title: `Noticia de ${center.key}`,
      content: 'Contenido',
    });
    expect(publication.statusCode, publication.body).toBe(201);
    const published = await ctx.call(coord, 'POST', `/api/publications/${publication.json().id}/publish`);
    expect(published.statusCode, published.body).toBe(200);
    held += await moveOutbox(center, 'pendiente', HELD);

    const meeting = await ctx.call(coord, 'POST', '/api/meetings', {
      title: `Reunión de ${center.key}`,
      startsAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
      location: 'Sala 1',
      invitees: [
        { inviteeType: 'usuario', inviteeId: center.users.instructor.id },
        { inviteeType: 'ficha', inviteeId: center.groupId },
      ],
    });
    expect(meeting.statusCode, meeting.body).toBe(201);
    held += await moveOutbox(center, 'pendiente', HELD);

    const survey = await ctx.call(coord, 'POST', '/api/surveys', {
      title: `Encuesta de ${center.key}`,
      description: 'Descripción',
      anonymous: false,
      questions: [{ text: '¿Cómo te fue?', type: 'escala', scaleMin: 1, scaleMax: 5 }],
    });
    expect(survey.statusCode, survey.body).toBe(201);
    const surveyPublished = await ctx.call(coord, 'POST', `/api/surveys/${survey.json().id}/publish`);
    expect(surveyPublished.statusCode, surveyPublished.body).toBe(200);
    held += await moveOutbox(center, 'pendiente', HELD);
    return held;
  }

  const statusesOf = (center: TestCenter) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ status: notifications.status }).from(notifications)).map((row) => row.status));

  const outboxStatusesOf = (center: TestCenter) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ status: outbox.status }).from(outbox)).map((row) => row.status));

  const totalOf = (center: TestCenter) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(notifications).where(eq(notifications.centerId, center.id)))[0].n);

  /** Cambia el estado de las filas del outbox del centro; devuelve cuántas cambió. */
  const moveOutbox = (center: TestCenter, from: string, to: string) =>
    ctx.inTenant(center, async (tx) => (await tx.update(outbox).set({ status: to }).where(eq(outbox.status, from)).returning({ id: outbox.id })).length);

  /**
   * Espera (solo lee la base de datos; el trabajo lo hace la cola) a que todo lo del centro esté
   * enviado. «enviando» es un estado transitorio del despachador (D1a): no basta con que nada siga
   * «pendiente».
   */
  const untilDelivered = (center: TestCenter) =>
    vi.waitFor(
      async () => {
        const statuses = await statusesOf(center);
        expect(statuses.filter((status) => status !== 'sent')).toEqual([]);
      },
      { timeout: 30_000, interval: 300 },
    );

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'mod-relay', learnerConsent: true });
    ({ A, B } = ctx);
    relay = ctx.app.get(NotificationsRelay);
    heldInA = await originate(A);
    totalInA = (await outboxStatusesOf(A)).length;
    await originate(B);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('el outbox de A tiene avisos de tres módulos esperando salir (retenidos para que nadie más los entregue)', async () => {
    expect(totalInA).toBeGreaterThanOrEqual(3);
    expect(heldInA, 'ningún relay ajeno debió llevarse las filas antes de retenerlas').toBe(totalInA);
    for (const center of [A, B]) {
      const statuses = await statusesOf(center);
      // Publicación (aprendiz), reunión (instructor + aprendiz de la ficha) y encuesta (aprendiz): al menos 4.
      expect(statuses.length, center.key).toBeGreaterThanOrEqual(4);
      expect(new Set(statuses), center.key).toEqual(new Set(['pendiente']));
      expect(new Set(await outboxStatusesOf(center)), center.key).toEqual(new Set([HELD]));
    }
  });

  it('apagar los módulos de A detiene lo NUEVO: ningún alta puede encolar más avisos', async () => {
    for (const key of ['publications', 'meetings', 'surveys'] as const) {
      await setModule(ctx, A.id, key, false);
    }
    const before = await totalOf(A);
    const coord = A.users.coordinacion;
    expectModuleDisabled(
      'nueva reunión',
      await ctx.call(coord, 'POST', '/api/meetings', {
        title: 'No debe avisar',
        startsAt: new Date(Date.now() + 9 * DAY_MS).toISOString(),
        location: 'Sala',
        invitees: [{ inviteeType: 'ficha', inviteeId: A.groupId }],
      }),
      'meetings',
    );
    expectModuleDisabled('nueva noticia', await ctx.call(coord, 'POST', '/api/publications', { type: 'noticia', title: 'x', content: 'x' }), 'publications');
    expect(await totalOf(A)).toBe(before);
  });

  it('lo ya encolado SE ENTREGA aunque los tres módulos de A estén apagados, y nada se pierde ni se duplica', async () => {
    const before = await statusesOf(A);
    expect(before.every((status) => status === 'pendiente')).toBe(true);

    // Se sueltan las filas y se hace UNA pasada del relay, acotada a los dos centros de la prueba.
    expect(await moveOutbox(A, HELD, 'pendiente')).toBe(totalInA);
    expect(await moveOutbox(B, HELD, 'pendiente')).toBeGreaterThan(0);
    await relay.tick({ centerIds: [A.id, B.id] });
    await untilDelivered(A);

    const after = await statusesOf(A);
    expect(after).toHaveLength(before.length);
    expect(new Set(after)).toEqual(new Set(['sent']));
    expect(new Set(await outboxStatusesOf(A))).toEqual(new Set(['publicado']));
  });

  it('control: el centro con los módulos activos se entrega igual (la prueba no pasa en vacío)', async () => {
    await untilDelivered(B);
    expect(new Set(await statusesOf(B))).toEqual(new Set(['sent']));
  });

  it('al reactivar los módulos no se reenvía nada: los avisos entregados siguen siendo los mismos', async () => {
    const before = await totalOf(A);
    for (const key of ['publications', 'meetings', 'surveys'] as const) {
      await setModule(ctx, A.id, key, true);
    }
    expect(await totalOf(A)).toBe(before);
    expect(new Set(await statusesOf(A))).toEqual(new Set(['sent']));
    expect(new Set(await outboxStatusesOf(A))).toEqual(new Set(['publicado']));
  });
});
