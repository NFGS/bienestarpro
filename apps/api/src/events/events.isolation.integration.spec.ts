import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deliveries, eventParticipants, notifications } from '../db/schema';
import {
  createTwoCenters,
  expectDenied,
  expectNoLeak,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;

interface EventView {
  id: string;
  status: string;
  cafeteriaPreparedAt: string | null;
  groups: { id: string; groupCode: string; calculatedQuota: number; adjustedQuota: number | null }[];
  participantsByStatus: Record<string, number>;
  deliveriesTotal: number;
}

/**
 * SEG-15 / L12: refrigerios (M1, fuera del MVP pero con código vigente) entre DOS centros. Los
 * participantes, cupos, entregas y acuses viven en tablas con RLS; el identificador público de
 * la confirmación (token QR) es una capacidad y no debe servir para entregar en otro centro.
 */
describe('Aislamiento entre centros: refrigerios M1', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let bActive: EventView;
  let bDraft: EventView;
  let aActive: EventView;
  let bQrToken: string;
  let bParticipantId: string;
  let aQrToken: string;
  let needles: string[];

  const day = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

  async function createEvent(center: TestCenter, days: number, publish: boolean): Promise<EventView> {
    const coord = center.users.coordinacion;
    const created = await ctx.call(coord, 'POST', '/api/events', { date: day(days), journey: 'manana' });
    expect(created.statusCode, created.body).toBe(201);
    const id = created.json().id as string;
    if (publish) {
      const published = await ctx.call(coord, 'POST', `/api/events/${id}/publish`, {});
      expect(published.statusCode, published.body).toBe(200);
    }
    return viewOf(center, id);
  }

  async function viewOf(center: TestCenter, id: string): Promise<EventView> {
    const res = await ctx.call(center.users.coordinacion, 'GET', `/api/events/${id}`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as EventView;
  }

  const participantsOf = (center: TestCenter) =>
    ctx.inTenant(center, (tx) => tx.select().from(eventParticipants));

  const rowsIn = (center: TestCenter, table: typeof deliveries | typeof notifications | typeof eventParticipants) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

  beforeAll(async () => {
    // M1 (`snacks`) nace inactivo en todo centro: se activa en los dos para probar su aislamiento.
    ctx = await createTwoCenters({ tag: 'iso-events', enableModules: ['snacks'], learnerConsent: true });
    ({ A, B } = ctx);
    bActive = await createEvent(B, 30, true);
    bDraft = await createEvent(B, 31, false);
    aActive = await createEvent(A, 32, true);

    const [bParticipant] = await participantsOf(B);
    bQrToken = bParticipant.qrToken;
    bParticipantId = bParticipant.id;
    [{ qrToken: aQrToken }] = await participantsOf(A);

    needles = [
      ...B.needles,
      bActive.id,
      bDraft.id,
      bQrToken,
      bParticipantId,
      ...bActive.groups.map((group) => group.id),
    ];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('cada centro lista solo sus eventos y su convocatoria solo incluye a sus propios aprendices', async () => {
    const own = await ctx.call(A.users.coordinacion, 'GET', '/api/events');
    expectNoLeak('eventos de A', own, needles);
    expect((own.json() as { id: string }[]).map((event) => event.id)).toEqual([aActive.id]);
    expect(aActive.groups.map((group) => group.groupCode)).toEqual([A.groupCode]);
    expect(aActive.participantsByStatus).toEqual({ convocado: 1 });

    const participantsA = await participantsOf(A);
    expect(participantsA.map((row) => row.learnerId)).toEqual([A.learnerId]);
    expect((await participantsOf(B)).map((row) => row.learnerId)).toEqual([B.learnerId]);
    // Los avisos de la convocatoria de A solo se encolaron para A (y los de B para B).
    expect(await rowsIn(A, notifications)).toBe(1);
    expect(await rowsIn(B, notifications)).toBe(1);
    const mailA = await ctx.inTenant(A, (tx) => tx.select({ email: notifications.recipientEmail }).from(notifications));
    expect(mailA.map((row) => row.email)).toEqual([A.learnerEmail]);
  });

  it('A no lee el detalle, el consolidado de cafetería, la búsqueda ni los acuses de un evento de B (404)', async () => {
    for (const role of ['coordinacion', 'superadmin', 'auxiliar', 'instructor'] as const) {
      expectDenied(
        `${role} de A: detalle del evento de B`,
        await ctx.call(A.users[role], 'GET', `/api/events/${bActive.id}`),
        needles,
      );
    }
    for (const role of ['coordinacion', 'auxiliar', 'cafeteria'] as const) {
      expectDenied(
        `${role} de A: cafetería del evento de B`,
        await ctx.call(A.users[role], 'GET', `/api/events/${bActive.id}/cafeteria`),
        needles,
      );
    }
    for (const role of ['coordinacion', 'auxiliar'] as const) {
      expectDenied(
        `${role} de A: búsqueda por documento en el evento de B`,
        await ctx.call(A.users[role], 'GET', `/api/events/${bActive.id}/participants/search?document=${B.learnerDocument}`),
        needles,
      );
    }
    // Los acuses de B vacíos para A (la ruta vive en el módulo de notificaciones).
    const acks = await ctx.call(A.users.coordinacion, 'GET', `/api/events/${bActive.id}/notifications`);
    expectNoLeak('acuses del evento de B', acks, needles);
    expect(acks.json()).toEqual([]);
  });

  it('historial de entregas: el aprendiz de B es 404 para coordinación, auxiliar e instructor de A', async () => {
    for (const role of ['coordinacion', 'auxiliar', 'instructor', 'superadmin'] as const) {
      expectDenied(
        `${role} de A: entregas del aprendiz de B`,
        await ctx.call(A.users[role], 'GET', `/api/learners/${B.learnerId}/deliveries`),
        needles,
      );
    }
    // Control: el instructor de A sí consulta a su aprendiz.
    expect((await ctx.call(A.users.instructor, 'GET', `/api/learners/${A.learnerId}/deliveries`)).statusCode).toBe(200);
  });

  it('A no publica, ajusta cupos, prepara ni cierra eventos de B (404) y B queda idéntico', async () => {
    const coord = A.users.coordinacion;
    const before = { active: await viewOf(B, bActive.id), draft: await viewOf(B, bDraft.id) };
    expect(before.draft.status).toBe('borrador');
    expect(before.active.status).toBe('activo');

    expectDenied(
      'publicar el borrador de B',
      await ctx.call(coord, 'POST', `/api/events/${bDraft.id}/publish`, {}),
      needles,
    );
    expectDenied(
      'ajustar el cupo del evento de B',
      await ctx.call(coord, 'PATCH', `/api/events/${bActive.id}/groups/${bActive.groups[0].id}/quota`, {
        quota: 999,
        reason: 'secuestro de cupo',
      }),
      needles,
    );
    expectDenied(
      'ajustar el cupo con un evento de A y el grupo de B',
      await ctx.call(coord, 'PATCH', `/api/events/${aActive.id}/groups/${bActive.groups[0].id}/quota`, {
        quota: 999,
        reason: 'secuestro de cupo',
      }),
      needles,
    );
    for (const role of ['coordinacion', 'cafeteria'] as const) {
      expectDenied(
        `${role} de A marca preparado el evento de B`,
        await ctx.call(A.users[role], 'POST', `/api/events/${bActive.id}/cafeteria/prepared`),
        needles,
      );
    }
    expectDenied('cerrar el evento de B', await ctx.call(coord, 'POST', `/api/events/${bActive.id}/close`), needles);

    expect(await viewOf(B, bActive.id)).toEqual(before.active);
    expect(await viewOf(B, bDraft.id)).toEqual(before.draft);
  });

  it('A no registra entregas en un evento de B ni con el QR de B dentro de un evento de A', async () => {
    const deliveriesBefore = { a: await rowsIn(A, deliveries), b: await rowsIn(B, deliveries) };
    const auxiliar = A.users.auxiliar;

    expectDenied(
      'entrega por QR de B en el evento de B',
      await ctx.call(auxiliar, 'POST', `/api/events/${bActive.id}/deliveries`, {
        method: 'qr',
        qrToken: bQrToken,
        clientUuid: randomUUID(),
      }),
      needles,
    );
    expectDenied(
      'entrega manual al aprendiz de B en el evento de B',
      await ctx.call(auxiliar, 'POST', `/api/events/${bActive.id}/deliveries`, {
        method: 'manual',
        learnerId: B.learnerId,
        reason: 'secuestro de entrega',
        override: true,
        clientUuid: randomUUID(),
      }),
      needles,
    );
    // El evento es de A, pero el QR y el aprendiz son de B: el participante «no existe» en A.
    expectDenied(
      'QR de B dentro de un evento de A',
      await ctx.call(auxiliar, 'POST', `/api/events/${aActive.id}/deliveries`, {
        method: 'qr',
        qrToken: bQrToken,
        clientUuid: randomUUID(),
      }),
      needles,
    );
    expectDenied(
      'entrega manual al aprendiz de B dentro de un evento de A',
      await ctx.call(auxiliar, 'POST', `/api/events/${aActive.id}/deliveries`, {
        method: 'manual',
        learnerId: B.learnerId,
        reason: 'secuestro de entrega',
        override: true,
        clientUuid: randomUUID(),
      }),
      needles,
    );

    expect(await rowsIn(A, deliveries)).toBe(deliveriesBefore.a);
    expect(await rowsIn(B, deliveries)).toBe(deliveriesBefore.b);
    const participant = (await participantsOf(B)).find((row) => row.id === bParticipantId);
    expect(participant?.status).toBe('convocado');
    expect((await viewOf(B, bActive.id)).deliveriesTotal).toBe(0);
  });

  it('sentido inverso: B no entrega, cierra ni consulta el evento de A, y el QR de A no sirve en B', async () => {
    const auxiliar = B.users.auxiliar;
    expectDenied('B lee el evento de A', await ctx.call(B.users.coordinacion, 'GET', `/api/events/${aActive.id}`), A.needles);
    expectDenied('B cierra el evento de A', await ctx.call(B.users.coordinacion, 'POST', `/api/events/${aActive.id}/close`), A.needles);
    expectDenied(
      'QR de A en el evento de A usado por B',
      await ctx.call(auxiliar, 'POST', `/api/events/${aActive.id}/deliveries`, {
        method: 'qr',
        qrToken: aQrToken,
        clientUuid: randomUUID(),
      }),
      A.needles,
    );
    expectDenied(
      'QR de A dentro de un evento de B',
      await ctx.call(auxiliar, 'POST', `/api/events/${bActive.id}/deliveries`, {
        method: 'qr',
        qrToken: aQrToken,
        clientUuid: randomUUID(),
      }),
      [...A.needles, aQrToken],
    );
    expect((await viewOf(A, aActive.id)).status).toBe('activo');
  });

  it('control: la entrega legítima de cada centro sí funciona, así los rechazos anteriores no son una falla general', async () => {
    const res = await ctx.call(A.users.auxiliar, 'POST', `/api/events/${aActive.id}/deliveries`, {
      method: 'qr',
      qrToken: aQrToken,
      clientUuid: randomUUID(),
      override: true,
      reason: 'Entrega de control sin confirmación previa',
    });
    expect(res.statusCode, res.body).toBe(201);
    expect((await viewOf(A, aActive.id)).deliveriesTotal).toBe(1);
    expect((await viewOf(B, bActive.id)).deliveriesTotal).toBe(0);
  });

  it('escalada: quien en A no tiene permiso recibe 403 en las rutas de eventos de B', async () => {
    for (const role of ['aprendiz', 'vocero', 'porteria'] as const) {
      for (const [method, url] of [
        ['GET', `/api/events/${bActive.id}`],
        ['GET', `/api/events/${bActive.id}/cafeteria`],
        ['GET', `/api/events/${bActive.id}/participants/search?document=${B.learnerDocument}`],
        ['GET', `/api/learners/${B.learnerId}/deliveries`],
      ] as const) {
        expectDenied(`${role} de A: ${method} ${url}`, await ctx.call(A.users[role], method, url), needles, [403]);
      }
    }
    for (const role of ['instructor', 'cafeteria'] as const) {
      expectDenied(
        `${role} de A cierra el evento de B`,
        await ctx.call(A.users[role], 'POST', `/api/events/${bActive.id}/close`),
        needles,
        [403],
      );
    }
    expectDenied(
      'el instructor de A busca por documento en el evento de B',
      await ctx.call(A.users.instructor, 'GET', `/api/events/${bActive.id}/participants/search?document=${B.learnerDocument}`),
      needles,
      [403],
    );
  });
});
