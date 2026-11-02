import 'reflect-metadata';
import { count, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  meetingInvitees,
  meetingMinutes,
  meetings,
  notifications,
  outbox,
} from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import {
  expectForbiddenWithoutModuleState,
  expectModuleDisabled,
  setModule,
} from '../test-utils/module-gate';
import { MeetingsScheduler } from './meetings.scheduler';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const KEY = 'meetings' as const;
const DAY_MS = 86_400_000;

interface MeetingView {
  id: string;
  title: string;
  status: string;
  invitees: { id: string; inviteeId: string; rsvpStatus: string }[];
  minutes: { commitments: { id: string; text: string; done: boolean }[] } | null;
}

/**
 * ADR-0019 / regla de oro 6: reuniones y agenda (M8, `meetings`) con DOS centros. Incluye el
 * planificador de recordatorios (RF-38): el guard de HTTP no lo cubre, así que omite por su cuenta
 * los centros con el módulo apagado y retoma lo vencido al reactivarlo, una sola vez.
 */
describe('Compuerta de módulo: reuniones M8 (meetings)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let aScheduled: MeetingView;
  let aWithMinutes: MeetingView;
  let aCommitmentId: string;
  let bScheduled: MeetingView;

  const at = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

  async function schedule(
    center: TestCenter,
    title: string,
    days: number,
    extra: { reminderAt?: string } = {},
  ): Promise<MeetingView> {
    const created = await ctx.call(center.users.coordinacion, 'POST', '/api/meetings', {
      title,
      startsAt: at(days),
      location: 'Sala de juntas',
      invitees: [
        { inviteeType: 'usuario', inviteeId: center.users.instructor.id },
        { inviteeType: 'ficha', inviteeId: center.groupId },
      ],
      ...extra,
    });
    expect(created.statusCode, created.body).toBe(201);
    return viewOf(center, created.json().id as string);
  }

  async function viewOf(center: TestCenter, id: string): Promise<MeetingView> {
    const res = await ctx.call(center.users.coordinacion, 'GET', `/api/meetings/${id}`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as MeetingView;
  }

  const idsOf = async (center: TestCenter, url: string, role: 'coordinacion' | 'instructor' = 'coordinacion') => {
    const res = await ctx.call(center.users[role], 'GET', url);
    expect(res.statusCode, `${center.key} ${url}: ${res.body.slice(0, 160)}`).toBe(200);
    return (res.json() as { id: string }[]).map((row) => row.id).sort();
  };

  const rowsIn = (center: TestCenter, table: typeof meetings | typeof meetingInvitees | typeof meetingMinutes | typeof notifications | typeof outbox) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

  /** Recordatorios («Recordatorio: <título> …») que el hub tiene para el centro. */
  const remindersOf = (center: TestCenter, title: string) =>
    ctx.inTenant(center, async (tx) => {
      const rows = await tx.execute(
        sql`select count(*)::int as n from notifications where payload->>'detail' like ${`Recordatorio: ${title}%`}`,
      );
      return (rows as unknown as { n: number }[])[0].n;
    });

  /**
   * Vence el recordatorio de una reunión ahora mismo. Las reuniones se agendan con el recordatorio en
   * el futuro y se vencen justo antes de correr el planificador: así el momento en que quedan
   * reclamables lo decide la prueba y no el orden de las llamadas.
   */
  const makeDue = (center: TestCenter, id: string) =>
    ctx.inTenant(center, (tx) =>
      tx.update(meetings).set({ reminderAt: new Date(Date.now() - 60_000) }).where(eq(meetings.id, id)),
    );

  const reminderSentAt = (center: TestCenter, id: string) =>
    ctx.inTenant(center, async (tx) => {
      const [row] = await tx.select({ sentAt: meetings.reminderSentAt }).from(meetings).where(eq(meetings.id, id));
      return row.sentAt;
    });

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'mod-meetings', learnerConsent: true });
    ({ A, B } = ctx);
    aScheduled = await schedule(A, 'Reunión agendada de A', 10);
    bScheduled = await schedule(B, 'Reunión agendada de B', 11);

    aWithMinutes = await schedule(A, 'Reunión con acta de A', 12);
    expect((await ctx.call(A.users.coordinacion, 'POST', `/api/meetings/${aWithMinutes.id}/complete`)).statusCode).toBe(200);
    const minutes = await ctx.call(A.users.coordinacion, 'PUT', `/api/meetings/${aWithMinutes.id}/minutes`, {
      topics: 'Temas del acta de A',
      attendees: ['Persona de A'],
      commitments: [{ text: 'Compromiso de A' }],
    });
    expect(minutes.statusCode, minutes.body).toBe(200);
    aCommitmentId = minutes.json().commitments[0].id as string;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  describe('rutas HTTP', () => {
    it('está activo por defecto: A y B atienden su agenda y sus invitaciones', async () => {
      expect(await idsOf(A, '/api/meetings')).toEqual([aScheduled.id, aWithMinutes.id].sort());
      expect(await idsOf(B, '/api/meetings')).toEqual([bScheduled.id]);
      expect(await idsOf(A, '/api/meetings/invited', 'instructor')).toEqual([aScheduled.id, aWithMinutes.id].sort());
    });

    it('apagado en A: todas sus rutas responden 403 MODULE_DISABLED exacto, también las de los convocados', async () => {
      await setModule(ctx, A.id, KEY, false);
      const coord = A.users.coordinacion;
      const managed = [
        ['GET', '/api/meetings', undefined],
        ['POST', '/api/meetings', { title: 'Nueva', startsAt: at(20), location: 'Sala 2', invitees: [{ inviteeType: 'ficha', inviteeId: A.groupId }] }],
        ['GET', `/api/meetings/${aScheduled.id}`, undefined],
        ['PATCH', `/api/meetings/${aScheduled.id}`, { title: 'Otro título' }],
        ['POST', `/api/meetings/${aScheduled.id}/cancel`, { reason: 'x' }],
        ['POST', `/api/meetings/${aScheduled.id}/complete`, undefined],
        ['PUT', `/api/meetings/${aWithMinutes.id}/minutes`, { topics: 'x', attendees: [], commitments: [] }],
        ['PATCH', `/api/meetings/${aWithMinutes.id}/minutes/commitments/${aCommitmentId}`, { done: true }],
      ] as const;
      for (const [method, url, payload] of managed) {
        expectModuleDisabled(`coordinación: ${method} ${url}`, await ctx.call(coord, method, url, payload), KEY);
      }
      const invitee = A.users.instructor;
      expectModuleDisabled('convocado: GET invited', await ctx.call(invitee, 'GET', '/api/meetings/invited'), KEY);
      expectModuleDisabled('convocado: GET reunión', await ctx.call(invitee, 'GET', `/api/meetings/${aScheduled.id}`), KEY);
      expectModuleDisabled(
        'convocado: RSVP',
        await ctx.call(invitee, 'POST', `/api/meetings/${aScheduled.id}/rsvp`, { status: 'confirmado' }),
        KEY,
      );
    });

    it('sigue funcionando en B (el estado es por centro): agenda, RSVP y cancelación', async () => {
      expect(await idsOf(B, '/api/meetings')).toEqual([bScheduled.id]);
      const rsvp = await ctx.call(B.users.instructor, 'POST', `/api/meetings/${bScheduled.id}/rsvp`, { status: 'confirmado' });
      expect(rsvp.statusCode, rsvp.body).toBe(200);
      const extra = await schedule(B, 'Otra reunión de B', 13);
      const cancelled = await ctx.call(B.users.coordinacion, 'POST', `/api/meetings/${extra.id}/cancel`, { reason: 'Prueba' });
      expect(cancelled.statusCode, cancelled.body).toBe(200);
    });

    it('los datos de A se conservan mientras está apagado y lo rechazado no crea, cambia ni avisa nada', async () => {
      const before = {
        meetings: await rowsIn(A, meetings),
        invitees: await rowsIn(A, meetingInvitees),
        minutes: await rowsIn(A, meetingMinutes),
        notifications: await rowsIn(A, notifications),
        outbox: await rowsIn(A, outbox),
      };
      expect(before.meetings).toBe(2);
      const coord = A.users.coordinacion;
      await ctx.call(coord, 'POST', '/api/meetings', { title: 'No debe crearse', startsAt: at(21), location: 'Sala', invitees: [{ inviteeType: 'ficha', inviteeId: A.groupId }] });
      await ctx.call(coord, 'POST', `/api/meetings/${aScheduled.id}/cancel`, { reason: 'No debe cancelarse' });
      await ctx.call(A.users.instructor, 'POST', `/api/meetings/${aScheduled.id}/rsvp`, { status: 'rechazado' });
      expect({
        meetings: await rowsIn(A, meetings),
        invitees: await rowsIn(A, meetingInvitees),
        minutes: await rowsIn(A, meetingMinutes),
        notifications: await rowsIn(A, notifications),
        outbox: await rowsIn(A, outbox),
      }).toEqual(before);
      const [state] = await ctx.inTenant(A, (tx) => tx.select({ status: meetings.status }).from(meetings).where(eq(meetings.id, aScheduled.id)));
      expect(state.status).toBe('agendada');
    });

    it('reactivarlo en A devuelve la misma agenda, el acta y el compromiso, y permite operar de nuevo', async () => {
      await setModule(ctx, A.id, KEY, true);
      expect(await idsOf(A, '/api/meetings')).toEqual([aScheduled.id, aWithMinutes.id].sort());
      const restored = await viewOf(A, aWithMinutes.id);
      expect(restored.minutes?.commitments).toEqual([expect.objectContaining({ id: aCommitmentId, text: 'Compromiso de A', done: false })]);
      expect((await viewOf(A, aScheduled.id)).invitees.find((row) => row.inviteeId === A.users.instructor.id)?.rsvpStatus).toBe('pendiente');
      const rsvp = await ctx.call(A.users.instructor, 'POST', `/api/meetings/${aScheduled.id}/rsvp`, { status: 'confirmado' });
      expect(rsvp.statusCode, rsvp.body).toBe(200);
      const done = await ctx.call(A.users.coordinacion, 'PATCH', `/api/meetings/${aWithMinutes.id}/minutes/commitments/${aCommitmentId}`, { done: true });
      expect(done.statusCode, done.body).toBe(200);
    });

    it('un rol sin permiso recibe el 403 de siempre SIN MODULE_DISABLED, con el módulo activo y con el módulo apagado', async () => {
      for (const state of ['activo', 'apagado'] as const) {
        if (state === 'apagado') {
          await setModule(ctx, A.id, KEY, false);
        }
        for (const role of ['aprendiz', 'vocero', 'instructor', 'auxiliar', 'cafeteria', 'porteria'] as const) {
          for (const [method, url, payload] of [
            ['GET', '/api/meetings', undefined],
            ['POST', '/api/meetings', { title: 'No autorizada', startsAt: at(30), location: 'Sala', invitees: [] }],
            ['PATCH', `/api/meetings/${aScheduled.id}`, { title: 'No autorizada' }],
            ['POST', `/api/meetings/${aScheduled.id}/cancel`, {}],
            ['POST', `/api/meetings/${aScheduled.id}/complete`, undefined],
            ['PUT', `/api/meetings/${aWithMinutes.id}/minutes`, { topics: 'x', attendees: [], commitments: [] }],
            ['PATCH', `/api/meetings/${aWithMinutes.id}/minutes/commitments/${aCommitmentId}`, { done: true }],
          ] as const) {
            expectForbiddenWithoutModuleState(
              `${role} con el módulo ${state}: ${method} ${url}`,
              await ctx.call(A.users[role], method, url, payload),
              KEY,
            );
          }
        }
        const anonymous = await ctx.call(null, 'GET', '/api/meetings/invited');
        expect(anonymous.statusCode).toBe(401);
        expect(anonymous.body).not.toContain('MODULE_DISABLED');
      }
      await setModule(ctx, A.id, KEY, true);
    });
  });

  describe('planificador de recordatorios (RF-38): omite los centros con el módulo apagado y retoma al reactivar', () => {
    let aDue: MeetingView;
    let bDue: MeetingView;
    // La base es compartida con otros archivos de pruebas: las pasadas se limitan a los centros de este
    // archivo, para no reclamar los recordatorios de otros (ni que otros reclamen los de aquí).
    const mine = () => ({ centerIds: [A.id, B.id] });
    const A_TITLE = 'Recordatorio vencido de A';
    const B_TITLE = 'Recordatorio vencido de B';

    beforeAll(async () => {
      // Se agendan con el módulo activo (por la API apagado no se puede) y el recordatorio en el
      // futuro; luego se apaga A y, en la prueba, se vencen los dos justo antes de correr el planificador.
      const later = { reminderAt: new Date(Date.now() + DAY_MS).toISOString() };
      aDue = await schedule(A, A_TITLE, 5, later);
      bDue = await schedule(B, B_TITLE, 5, later);
      await setModule(ctx, A.id, KEY, false);
    });

    it('con meetings apagado en A, un recordatorio vencido de A ni se envía ni se marca; el de B sí', async () => {
      const scheduler = ctx.app.get(MeetingsScheduler);
      await makeDue(A, aDue.id);
      await makeDue(B, bDue.id);
      expect(await reminderSentAt(A, aDue.id)).toBeNull();

      await scheduler.runReminders(mine());

      // B (módulo activo): reclamado y enviado a la ficha y al convocado sin confirmar.
      expect(await reminderSentAt(B, bDue.id)).not.toBeNull();
      expect(await remindersOf(B, B_TITLE)).toBe(2);
      // A (módulo apagado): nada marcado, nada encolado.
      expect(await reminderSentAt(A, aDue.id)).toBeNull();
      expect(await remindersOf(A, A_TITLE)).toBe(0);

      // Pasadas repetidas siguen sin tocar A (no se acumulan marcas ni avisos).
      await scheduler.runReminders(mine());
      await scheduler.runReminders(mine());
      expect(await reminderSentAt(A, aDue.id)).toBeNull();
      expect(await remindersOf(A, A_TITLE)).toBe(0);
      expect(await remindersOf(B, B_TITLE)).toBe(2);
    });

    it('un centro apagado no le quita cupo a los demás: el de B se envía aunque A acumule recordatorios vencidos', async () => {
      // 25 recordatorios vencidos de A (más que el cupo de 20 por pasada) y uno nuevo de B.
      await ctx.inTenant(A, async (tx) => {
        for (let index = 0; index < 25; index += 1) {
          await tx.insert(meetings).values({
            centerId: A.id,
            title: `Vencido masivo ${index}`,
            startsAt: new Date(Date.now() + 2 * DAY_MS),
            location: 'Sala',
            organizerId: A.users.coordinacion.id,
            reminderAt: new Date(Date.now() - (index + 2) * 3_600_000),
          });
        }
      });
      const late = await schedule(B, 'Recordatorio tardío de B', 6, { reminderAt: new Date(Date.now() + DAY_MS).toISOString() });
      await makeDue(B, late.id);
      await ctx.app.get(MeetingsScheduler).runReminders(mine());
      expect(await reminderSentAt(B, late.id)).not.toBeNull();
      const unsent = await ctx.inTenant(A, async (tx) =>
        (await tx.select({ n: count() }).from(meetings).where(sql`${meetings.reminderAt} is not null and ${meetings.reminderSentAt} is null`))[0].n,
      );
      expect(unsent).toBe(26); // los 25 masivos + aDue, intactos
    });

    it('al reactivar, A recibe sus recordatorios vencidos UNA sola vez, también los más antiguos', async () => {
      // Lleva a aDue días atrás: el apagado pudo durar mucho y el recordatorio no se pierde.
      await ctx.inTenant(A, (tx) =>
        tx.update(meetings).set({ reminderAt: new Date(Date.now() - 3 * DAY_MS) }).where(eq(meetings.id, aDue.id)),
      );
      await setModule(ctx, A.id, KEY, true);
      const scheduler = ctx.app.get(MeetingsScheduler);

      // El cupo es de 20 por centro y pasada: los 26 pendientes de A salen en dos pasadas, ninguno se repite.
      await scheduler.runReminders(mine());
      await scheduler.runReminders(mine());

      expect(await reminderSentAt(A, aDue.id)).not.toBeNull();
      expect(await remindersOf(A, A_TITLE)).toBe(2);
      const unsent = await ctx.inTenant(A, async (tx) =>
        (await tx.select({ n: count() }).from(meetings).where(sql`${meetings.reminderAt} is not null and ${meetings.reminderSentAt} is null`))[0].n,
      );
      expect(unsent).toBe(0);

      await scheduler.runReminders(mine());
      expect(await remindersOf(A, A_TITLE)).toBe(2);
      expect(await remindersOf(B, B_TITLE)).toBe(2);
    });
  });
});
