import 'reflect-metadata';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { meetings, notifications, outbox } from '../db/schema';
import {
  createTwoCenters,
  expectDenied,
  expectNoLeak,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;

interface MeetingView {
  id: string;
  title: string;
  status: string;
  invitees: { id: string; inviteeId: string; rsvpStatus: string }[];
  minutes: { topics: string; commitments: { id: string; text: string; done: boolean }[] } | null;
}

/**
 * SEG-15 / L12: reuniones y agenda (M8: convocados, RSVP y actas) entre DOS centros. `users` no
 * tiene RLS: que A no pueda convocar a personas de B lo decide el servicio (SEG-15), no la base.
 */
describe('Aislamiento entre centros: reuniones M8', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let bScheduled: MeetingView;
  let bWithMinutes: MeetingView;
  let bCommitmentId: string;
  let aScheduled: MeetingView;
  let needles: string[];

  const at = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

  async function schedule(center: TestCenter, title: string, days: number): Promise<MeetingView> {
    const created = await ctx.call(center.users.coordinacion, 'POST', '/api/meetings', {
      title,
      startsAt: at(days),
      location: 'Sala de juntas',
      invitees: [
        { inviteeType: 'usuario', inviteeId: center.users.instructor.id },
        { inviteeType: 'ficha', inviteeId: center.groupId },
      ],
    });
    expect(created.statusCode, created.body).toBe(201);
    return viewOf(center, created.json().id as string);
  }

  async function viewOf(center: TestCenter, id: string): Promise<MeetingView> {
    const res = await ctx.call(center.users.coordinacion, 'GET', `/api/meetings/${id}`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as MeetingView;
  }

  const rowsIn = (center: TestCenter, table: typeof meetings | typeof outbox | typeof notifications) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'iso-meetings' });
    ({ A, B } = ctx);

    bScheduled = await schedule(B, 'Reunión reservada de B', 10);
    // El convocado de B confirma: hay un RSVP real que proteger.
    const rsvp = await ctx.call(B.users.instructor, 'POST', `/api/meetings/${bScheduled.id}/rsvp`, {
      status: 'confirmado',
    });
    expect(rsvp.statusCode, rsvp.body).toBe(200);
    bScheduled = await viewOf(B, bScheduled.id);

    const done = await schedule(B, 'Acta reservada de B', 11);
    expect((await ctx.call(B.users.coordinacion, 'POST', `/api/meetings/${done.id}/complete`)).statusCode).toBe(200);
    const minutes = await ctx.call(B.users.coordinacion, 'PUT', `/api/meetings/${done.id}/minutes`, {
      topics: 'Temas reservados de B',
      attendees: ['Persona de B'],
      commitments: [{ text: 'Compromiso reservado de B' }],
    });
    expect(minutes.statusCode, minutes.body).toBe(200);
    bCommitmentId = minutes.json().commitments[0].id as string;
    bWithMinutes = await viewOf(B, done.id);

    aScheduled = await schedule(A, 'Reunión de A', 12);
    needles = [
      ...B.needles,
      bScheduled.id,
      bWithMinutes.id,
      bCommitmentId,
      'reservada de B',
      'reservados de B',
      'Persona de B',
    ];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('cada centro lista solo sus reuniones y sus invitaciones', async () => {
    const own = await ctx.call(A.users.coordinacion, 'GET', '/api/meetings');
    expectNoLeak('agenda de A', own, needles);
    expect((own.json() as MeetingView[]).map((meeting) => meeting.id)).toEqual([aScheduled.id]);

    const invitedA = await ctx.call(A.users.instructor, 'GET', '/api/meetings/invited');
    expectNoLeak('invitaciones del instructor de A', invitedA, needles);
    expect((invitedA.json() as MeetingView[]).map((meeting) => meeting.id)).toEqual([aScheduled.id]);

    const invitedB = await ctx.call(B.users.instructor, 'GET', '/api/meetings/invited');
    expect((invitedB.json() as MeetingView[]).map((meeting) => meeting.id).sort()).toEqual(
      [bScheduled.id, bWithMinutes.id].sort(),
    );
  });

  it('A no lee una reunión de B por id (404), tampoco quien en A sería «solo convocado»', async () => {
    for (const role of ['coordinacion', 'superadmin', 'instructor', 'aprendiz', 'auxiliar'] as const) {
      for (const id of [bScheduled.id, bWithMinutes.id]) {
        expectDenied(
          `${role} de A lee la reunión ${id} de B`,
          await ctx.call(A.users[role], 'GET', `/api/meetings/${id}`),
          needles,
        );
      }
    }
  });

  it('A no edita, cancela ni cierra reuniones de B (404) y B queda idéntico', async () => {
    const coord = A.users.coordinacion;
    const before = { scheduled: await viewOf(B, bScheduled.id), minutes: await viewOf(B, bWithMinutes.id) };
    const outboxBefore = await rowsIn(B, outbox);
    const notificationsBefore = await rowsIn(B, notifications);

    expectDenied(
      'PATCH de la reunión de B',
      await ctx.call(coord, 'PATCH', `/api/meetings/${bScheduled.id}`, {
        title: 'Título secuestrado',
        startsAt: at(30),
      }),
      needles,
    );
    expectDenied(
      'cancelar la reunión de B',
      await ctx.call(coord, 'POST', `/api/meetings/${bScheduled.id}/cancel`, { reason: 'secuestro' }),
      needles,
    );
    expectDenied(
      'marcar como realizada la reunión de B',
      await ctx.call(coord, 'POST', `/api/meetings/${bScheduled.id}/complete`),
      needles,
    );

    expect(await viewOf(B, bScheduled.id)).toEqual(before.scheduled);
    expect(await viewOf(B, bWithMinutes.id)).toEqual(before.minutes);
    expect(await rowsIn(B, outbox)).toBe(outboxBefore);
    expect(await rowsIn(B, notifications)).toBe(notificationsBefore);
  });

  it('actas: A no registra, versiona ni marca compromisos del acta de B (404)', async () => {
    const coord = A.users.coordinacion;
    const before = await viewOf(B, bWithMinutes.id);
    expectDenied(
      'PUT del acta de B',
      await ctx.call(coord, 'PUT', `/api/meetings/${bWithMinutes.id}/minutes`, {
        topics: 'Acta secuestrada',
        attendees: [],
        commitments: [],
      }),
      needles,
    );
    expectDenied(
      'marcar un compromiso del acta de B',
      await ctx.call(
        coord,
        'PATCH',
        `/api/meetings/${bWithMinutes.id}/minutes/commitments/${bCommitmentId}`,
        { done: true },
      ),
      needles,
    );
    // Tampoco usando la reunión de A con el compromiso de B.
    expectDenied(
      'compromiso de B con una reunión de A',
      await ctx.call(
        coord,
        'PATCH',
        `/api/meetings/${aScheduled.id}/minutes/commitments/${bCommitmentId}`,
        { done: true },
      ),
      needles,
    );
    const after = await viewOf(B, bWithMinutes.id);
    expect(after).toEqual(before);
    expect(after.minutes?.commitments[0]).toMatchObject({ id: bCommitmentId, done: false });
  });

  it('RSVP: un convocado de A no responde por una reunión de B ni altera sus convocados', async () => {
    const before = await viewOf(B, bScheduled.id);
    for (const status of ['confirmado', 'rechazado'] as const) {
      for (const role of ['instructor', 'coordinacion', 'aprendiz'] as const) {
        expectDenied(
          `${role} de A responde «${status}» a la reunión de B`,
          await ctx.call(A.users[role], 'POST', `/api/meetings/${bScheduled.id}/rsvp`, { status }),
          needles,
        );
      }
    }
    const after = await viewOf(B, bScheduled.id);
    expect(after.invitees).toEqual(before.invitees);
    expect(after.invitees.find((row) => row.inviteeId === B.users.instructor.id)?.rsvpStatus).toBe('confirmado');
  });

  it('A no convoca a personas ni fichas de B (400), solas o mezcladas con las propias, y no se crea ni se avisa nada', async () => {
    const coord = A.users.coordinacion;
    const meetingsBefore = await rowsIn(A, meetings);
    const outboxBefore = await rowsIn(A, outbox);
    const base = { title: 'Reunión cruzada', startsAt: at(20), location: 'Sala 2' };
    const cases: [string, { inviteeType: string; inviteeId: string }[]][] = [
      ['usuario de B', [{ inviteeType: 'usuario', inviteeId: B.users.instructor.id }]],
      ['ficha de B', [{ inviteeType: 'ficha', inviteeId: B.groupId }]],
      [
        'propios y de B',
        [
          { inviteeType: 'usuario', inviteeId: A.users.instructor.id },
          { inviteeType: 'usuario', inviteeId: B.users.coordinacion.id },
          { inviteeType: 'ficha', inviteeId: A.groupId },
        ],
      ],
      ['superadmin regional', [{ inviteeType: 'usuario', inviteeId: ctx.regionalSuperadmin.id }]],
    ];
    for (const [label, invitees] of cases) {
      expectDenied(`convocar a ${label}`, await ctx.call(coord, 'POST', '/api/meetings', { ...base, invitees }), needles, [400]);
    }
    expect(await rowsIn(A, meetings)).toBe(meetingsBefore);
    expect(await rowsIn(A, outbox)).toBe(outboxBefore);
  });

  it('A no edita su propia reunión para convocar a alguien de B (400) y los convocados no cambian', async () => {
    const before = await viewOf(A, aScheduled.id);
    expectDenied(
      'reemplazar convocados por un usuario de B',
      await ctx.call(A.users.coordinacion, 'PATCH', `/api/meetings/${aScheduled.id}`, {
        invitees: [
          { inviteeType: 'usuario', inviteeId: A.users.instructor.id },
          { inviteeType: 'usuario', inviteeId: B.users.instructor.id },
        ],
      }),
      needles,
      [400],
    );
    expect((await viewOf(A, aScheduled.id)).invitees).toEqual(before.invitees);
  });

  it('sentido inverso: B no alcanza la reunión de A ni responde por ella', async () => {
    expectDenied(
      'B lee la reunión de A',
      await ctx.call(B.users.coordinacion, 'GET', `/api/meetings/${aScheduled.id}`),
      A.needles,
    );
    expectDenied(
      'B cancela la reunión de A',
      await ctx.call(B.users.coordinacion, 'POST', `/api/meetings/${aScheduled.id}/cancel`, {}),
      A.needles,
    );
    expectDenied(
      'el instructor de B responde por la reunión de A',
      await ctx.call(B.users.instructor, 'POST', `/api/meetings/${aScheduled.id}/rsvp`, { status: 'confirmado' }),
      A.needles,
    );
    expect((await viewOf(A, aScheduled.id)).status).toBe('agendada');
  });

  it('escalada: quien en A no gestiona recibe 403 al intentar modificar la reunión o el acta de B', async () => {
    for (const role of ['auxiliar', 'instructor', 'aprendiz', 'vocero', 'cafeteria', 'porteria'] as const) {
      const actor = A.users[role];
      for (const [method, url, payload] of [
        ['PATCH', `/api/meetings/${bScheduled.id}`, { title: 'No autorizado' }],
        ['POST', `/api/meetings/${bScheduled.id}/cancel`, {}],
        ['POST', `/api/meetings/${bScheduled.id}/complete`, {}],
        ['PUT', `/api/meetings/${bWithMinutes.id}/minutes`, { topics: 'No autorizado', attendees: [], commitments: [] }],
        ['PATCH', `/api/meetings/${bWithMinutes.id}/minutes/commitments/${bCommitmentId}`, { done: true }],
        ['GET', '/api/meetings', undefined],
      ] as const) {
        expectDenied(`${role} de A: ${method} ${url}`, await ctx.call(actor, method, url, payload), needles, [403]);
      }
    }
  });
});
