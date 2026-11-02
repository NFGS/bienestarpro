import 'reflect-metadata';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DbService } from '../db/db.module';
import { learners, notificationPreferences, notifications, outbox } from '../db/schema';
import { CRITICAL_REASON_URGENT_CANCELLATION } from '../meetings/meetings.service';
import { ManualClock, ScriptedEmailAdapter } from '../test-utils/notification-fakes';
import { createTwoCenters, type TestCenter, type TestUser, type TwoCenters } from '../test-utils/two-centers';
import type { NotificationChannel, NotificationChannelAdapter, OutgoingMessage } from './adapters';
import { NOTIFICATION_ADAPTERS } from './adapters';
import { NOTIFICATIONS_CLOCK } from './clock';
import { toColombiaWallClock } from './notification-states';
import {
  DEFAULT_NOTIFICATIONS_CONFIG,
  NOTIFICATIONS_CONFIG,
  type NotificationsConfig,
} from './notifications.config';
import { NotificationsRelay } from './notifications.relay';
import { NotificationsService } from './notifications.service';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const CONFIG: NotificationsConfig = {
  ...DEFAULT_NOTIFICATIONS_CONFIG,
  // Muchos avisos al mismo correo en el archivo: el límite por hora no debe interferir.
  rateLimitPerHour: 1_000,
  queueName: 'notifications-d1b-recipients',
};

/** Adaptador de push o WhatsApp que registra cada intento y puede fallar a pedido. */
class RecordingAdapter implements NotificationChannelAdapter {
  readonly sent: OutgoingMessage[] = [];
  fail = false;

  constructor(readonly channel: NotificationChannel) {}

  async send(message: OutgoingMessage): Promise<{ providerId: string }> {
    this.sent.push(message);
    if (this.fail) {
      throw new Error(`${this.channel} caído (simulado)`);
    }
    return { providerId: `${this.channel}-${this.sent.length}` };
  }
}

type Producer = 'publication' | 'survey' | 'meeting';

/**
 * Destinatarios, preferencias, horario silencioso y avisos críticos EN ENVÍOS REALES (paquete D1b,
 * hallazgo L4; RF-24, RN-05, RN-11, RNF-09). Productor real → outbox → relay (modo directo) →
 * despachador, con base de datos real, adaptadores programables y reloj manual (sin fechas fijas).
 * Antes de D1b ningún productor pasaba la cuenta del destinatario y el despachador solo aplicaba
 * preferencias y silencio cuando la tenía: la pantalla de Preferencias no cambiaba ningún envío.
 */
describe('Avisos reales: cuenta del destinatario, preferencias, silencio y críticos (D1b, L4)', () => {
  const clock = new ManualClock();
  const email = new ScriptedEmailAdapter();
  const push = new RecordingAdapter('push');
  const whatsapp = new RecordingAdapter('whatsapp');
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let service: NotificationsService;
  let dbService: DbService;
  const savedRedisUrl = process.env.REDIS_URL;

  const coord = () => A.users.coordinacion;
  const apprentice = () => A.users.aprendiz;
  /** Una pasada del relay en modo directo, solo sobre el centro A (la base es compartida). */
  const tick = () => new NotificationsRelay(dbService, service, clock, CONFIG).tick({ centerIds: [A.id] });

  const rowsOf = (sourceType: string, sourceId: string) =>
    ctx.inTenant(A, (tx) =>
      tx
        .select()
        .from(notifications)
        .where(and(eq(notifications.sourceType, sourceType), eq(notifications.sourceId, sourceId))),
    );

  /** La notificación del aprendiz del centro A en ese origen (la última, si hay varias). */
  async function learnerRowOf(sourceType: string, sourceId: string, detailPrefix?: string) {
    const rows = (await rowsOf(sourceType, sourceId)).filter(
      (row) =>
        row.recipientLearnerId === A.learnerId &&
        (detailPrefix === undefined ||
          String((row.payload as Record<string, unknown>).detail).startsWith(detailPrefix)),
    );
    expect(rows, `aviso del aprendiz en ${sourceType}`).toHaveLength(1);
    return rows[0];
  }

  const hhmm = (date: Date) =>
    `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;

  /** La persona fija sus preferencias por la API, como en la pantalla «Mis preferencias». */
  async function setPreferences(
    user: TestUser,
    preferences: { channels?: string[]; quiet?: boolean },
  ): Promise<void> {
    const wall = toColombiaWallClock(clock.now());
    const res = await ctx.call(user, 'PUT', '/api/me/notification-preferences', {
      ...(preferences.channels ? { channels: preferences.channels } : {}),
      // Silencio desde una hora antes hasta una hora después de «ahora» (hora de Colombia).
      ...(preferences.quiet
        ? {
            quietHoursStart: hhmm(new Date(wall.getTime() - HOUR_MS)),
            quietHoursEnd: hhmm(new Date(wall.getTime() + HOUR_MS)),
          }
        : {}),
    });
    expect(res.statusCode, res.body).toBe(200);
  }

  async function produce(kind: Producer, label: string): Promise<{ type: string; id: string }> {
    if (kind === 'publication') {
      const made = await ctx.call(coord(), 'POST', '/api/publications', {
        type: 'noticia',
        title: `Noticia ${label}`,
        content: 'Contenido de prueba',
        segments: [{ segmentType: 'ficha', segmentValue: A.groupId }],
      });
      expect(made.statusCode, made.body).toBe(201);
      const id = made.json().id as string;
      const published = await ctx.call(coord(), 'POST', `/api/publications/${id}/publish`);
      expect(published.statusCode, published.body).toBe(200);
      return { type: 'publication', id };
    }
    if (kind === 'survey') {
      const made = await ctx.call(coord(), 'POST', '/api/surveys', {
        title: `Encuesta ${label}`,
        description: 'Descripción de prueba',
        anonymous: false,
        segments: [{ segmentType: 'ficha', segmentValue: A.groupId }],
        questions: [{ text: '¿Cómo te fue?', type: 'escala', scaleMin: 1, scaleMax: 5 }],
      });
      expect(made.statusCode, made.body).toBe(201);
      const id = made.json().id as string;
      const published = await ctx.call(coord(), 'POST', `/api/surveys/${id}/publish`);
      expect(published.statusCode, published.body).toBe(200);
      return { type: 'survey', id };
    }
    const id = await scheduleMeeting(`Reunión ${label}`, 7 * DAY_MS);
    return { type: 'meeting', id };
  }

  async function scheduleMeeting(title: string, startsInMs: number): Promise<string> {
    const made = await ctx.call(coord(), 'POST', '/api/meetings', {
      title,
      startsAt: new Date(Date.now() + startsInMs).toISOString(),
      location: 'Sala de bienestar',
      invitees: [
        { inviteeType: 'ficha', inviteeId: A.groupId },
        { inviteeType: 'usuario', inviteeId: A.users.instructor.id },
      ],
    });
    expect(made.statusCode, made.body).toBe(201);
    return made.json().id as string;
  }

  const mailsTo = (address: string) => email.sent.filter((message) => message.to === address);

  beforeAll(async () => {
    delete process.env.REDIS_URL;
    ctx = await createTwoCenters({
      tag: 'd1b-recipients',
      enableModules: ['snacks'],
      learnerConsent: true,
      configure: (builder) =>
        builder
          .overrideProvider(NOTIFICATION_ADAPTERS)
          .useValue([push, whatsapp, email])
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
    email.sent.length = 0;
    email.onSend = () => undefined;
    push.sent.length = 0;
    push.fail = false;
    whatsapp.sent.length = 0;
    whatsapp.fail = false;
  });

  afterEach(async () => {
    await ctx.inTenant(A, async (tx) => {
      await tx.delete(notifications);
      await tx.delete(outbox);
      await tx.delete(notificationPreferences);
      await tx.update(learners).set({ userId: null }).where(eq(learners.id, A.learnerId));
    });
  });

  afterAll(async () => {
    if (savedRedisUrl !== undefined) {
      process.env.REDIS_URL = savedRedisUrl;
    }
    await ctx?.cleanup();
  });

  describe('cuenta del destinatario: la resuelve enqueue, en la transacción del productor', () => {
    it('los cuatro productores escriben la cuenta del aprendiz (respaldo por correo) y la de la persona convocada', async () => {
      const publication = await produce('publication', 'cuenta');
      const survey = await produce('survey', 'cuenta');
      const meeting = await produce('meeting', 'cuenta');
      const event = await ctx.call(coord(), 'POST', '/api/events', {
        date: new Date(Date.now() + 30 * DAY_MS).toISOString().slice(0, 10),
        journey: 'manana',
      });
      expect(event.statusCode, event.body).toBe(201);
      const eventId = event.json().id as string;
      expect((await ctx.call(coord(), 'POST', `/api/events/${eventId}/publish`, {})).statusCode).toBe(200);

      for (const [type, id] of [
        ['publication', publication.id],
        ['survey', survey.id],
        ['meeting', meeting.id],
        ['event', eventId],
      ]) {
        const row = await learnerRowOf(type, id);
        expect(row.recipientUserId, type).toBe(apprentice().id);
        expect(row.recipientEmail, type).toBe(A.learnerEmail);
      }
      const instructorRows = (await rowsOf('meeting', meeting.id)).filter(
        (row) => row.recipientEmail === A.users.instructor.email,
      );
      expect(instructorRows.map((row) => [row.recipientUserId, row.recipientLearnerId])).toEqual([
        [A.users.instructor.id, null],
      ]);
    });

    it('con vínculo explícito gana learners.user_id, aunque el correo coincida con otra cuenta', async () => {
      await ctx.inTenant(A, (tx) =>
        tx.update(learners).set({ userId: A.users.vocero.id }).where(eq(learners.id, A.learnerId)),
      );
      const publication = await produce('publication', 'vinculo');
      const row = await learnerRowOf('publication', publication.id);
      expect(row.recipientUserId).toBe(A.users.vocero.id);
    });

    it('nunca toma una cuenta de otro centro: un correo de B en un aviso de A queda sin cuenta', async () => {
      const { outboxId } = await service.enqueue({
        centerId: A.id,
        eventType: 'generico',
        recipients: [{ name: 'Persona de B', email: `  ${B.users.aprendiz.email.toUpperCase()} ` }],
        payload: { detail: 'aviso de prueba' },
      });
      const [row] = await ctx.inTenant(A, (tx) =>
        tx.select().from(notifications).where(eq(notifications.outboxId, outboxId)),
      );
      expect(row.recipientUserId).toBeNull();
      expect(row.recipientLearnerId).toBeNull();
      expect(row.recipientEmail).toBe(B.users.aprendiz.email);
    });
  });

  describe.each<Producer>(['publication', 'survey', 'meeting'])('%s → outbox → despacho', (kind) => {
    it('(a) si la persona deshabilitó el correo y no hay otro canal posible, termina skipped (preferencias) y no se le escribe', async () => {
      await setPreferences(apprentice(), { channels: ['push', 'whatsapp'] });
      const source = await produce(kind, 'sin-correo');
      await tick();

      const row = await learnerRowOf(source.type, source.id);
      expect(row.status).toBe('skipped');
      expect(row.statusReason).toBe('preferencias');
      expect(row.attempts).toBe(0);
      expect(mailsTo(A.learnerEmail)).toHaveLength(0);
      expect(push.sent).toHaveLength(0);
      expect(whatsapp.sent).toHaveLength(0);
      // El acuse dice por qué no salió.
      const acks = await ctx.call(coord(), 'GET', `/api/notifications?sourceType=${source.type}&sourceId=${source.id}`);
      expect(acks.json()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ recipientEmail: A.learnerEmail, status: 'skipped', statusReason: 'preferencias' }),
        ]),
      );
    });

    it('(a) con el correo habilitado sale por correo', async () => {
      await setPreferences(apprentice(), { channels: ['email'] });
      const source = await produce(kind, 'con-correo');
      await tick();

      const row = await learnerRowOf(source.type, source.id);
      expect(row.status).toBe('sent');
      expect(row.channelEffective).toBe('email');
      expect(mailsTo(A.learnerEmail)).toHaveLength(1);
    });

    it('(b) el horario silencioso difiere el aviso no crítico y lo entrega al terminar', async () => {
      await setPreferences(apprentice(), { quiet: true });
      const source = await produce(kind, 'silencio');
      await tick();

      let row = await learnerRowOf(source.type, source.id);
      expect(row.status).toBe('pendiente');
      expect(row.nextAttemptAt?.getTime()).toBeGreaterThan(clock.now().getTime());
      expect(row.nextAttemptAt?.getTime()).toBeLessThanOrEqual(clock.now().getTime() + HOUR_MS);
      expect(mailsTo(A.learnerEmail)).toHaveLength(0);

      clock.advance(2 * HOUR_MS);
      await tick();
      row = await learnerRowOf(source.type, source.id);
      expect(row.status).toBe('sent');
      expect(row.statusReason).toBeNull();
      expect(mailsTo(A.learnerEmail)).toHaveLength(1);
    });
  });

  it('(a) un canal deshabilitado nunca se usa, aunque haya destino: la cascada salta al siguiente habilitado', async () => {
    await setPreferences(apprentice(), { channels: ['whatsapp', 'email'] });
    whatsapp.fail = true;
    const { outboxId } = await service.enqueue({
      centerId: A.id,
      eventType: 'generico',
      recipients: [{ name: 'Aprendiz A', email: A.learnerEmail, phone: '+573001112233' }],
      payload: { detail: 'aviso con teléfono' },
    });
    await tick();

    const [row] = await ctx.inTenant(A, (tx) =>
      tx.select().from(notifications).where(eq(notifications.outboxId, outboxId)),
    );
    expect(row.recipientUserId).toBe(apprentice().id);
    expect(row.status).toBe('sent');
    expect(row.channelEffective).toBe('email');
    expect(row.attempts).toBe(2);
    expect(push.sent).toHaveLength(0); // deshabilitado: ni se intenta
    expect(whatsapp.sent).toHaveLength(1);
    expect(mailsTo(A.learnerEmail)).toHaveLength(1);
  });

  it('una lista de canales vacía se rechaza con un mensaje claro (400)', async () => {
    const res = await ctx.call(apprentice(), 'PUT', '/api/me/notification-preferences', { channels: [] });
    expect(res.statusCode).toBe(400);
    expect(JSON.stringify(res.json().message)).toContain('Elige al menos un canal');
  });

  describe('(c) aviso crítico: cancelar una reunión que empieza en las próximas 24 horas', () => {
    it('ignora el horario silencioso, sale de inmediato y la excepción queda registrada con su motivo', async () => {
      await setPreferences(apprentice(), { quiet: true });
      const id = await scheduleMeeting('Reunión urgente', 2 * HOUR_MS);
      const cancelled = await ctx.call(coord(), 'POST', `/api/meetings/${id}/cancel`, { reason: 'imprevisto' });
      expect(cancelled.statusCode, cancelled.body).toBe(200);
      await tick();

      const cancellation = await learnerRowOf('meeting', id, 'Reunión cancelada');
      expect(cancellation.status).toBe('sent');
      expect(cancellation.statusReason).toBe('critico_ignora_silencio');
      expect(cancellation.payload).toMatchObject({
        critical: true,
        criticalReason: CRITICAL_REASON_URGENT_CANCELLATION,
      });
      // El aviso de agenda (no crítico) sigue esperando el fin del silencio.
      const scheduled = await learnerRowOf('meeting', id, 'Reunión agendada');
      expect(scheduled.status).toBe('pendiente');
      expect(mailsTo(A.learnerEmail)).toHaveLength(1);
    });

    it('NO ignora las preferencias de canal: con el correo deshabilitado termina skipped (preferencias)', async () => {
      await setPreferences(apprentice(), { channels: ['push'], quiet: true });
      const id = await scheduleMeeting('Reunión urgente sin correo', 2 * HOUR_MS);
      expect((await ctx.call(coord(), 'POST', `/api/meetings/${id}/cancel`, {})).statusCode).toBe(200);
      await tick();

      const cancellation = await learnerRowOf('meeting', id, 'Reunión cancelada');
      expect(cancellation.status).toBe('skipped');
      expect(cancellation.statusReason).toBe('preferencias');
      expect(mailsTo(A.learnerEmail)).toHaveLength(0);
    });

    it('la cancelación de una reunión lejana no es crítica: espera el fin del silencio', async () => {
      await setPreferences(apprentice(), { quiet: true });
      const id = await scheduleMeeting('Reunión lejana', 3 * DAY_MS);
      expect((await ctx.call(coord(), 'POST', `/api/meetings/${id}/cancel`, {})).statusCode).toBe(200);
      await tick();

      const cancellation = await learnerRowOf('meeting', id, 'Reunión cancelada');
      expect(cancellation.payload).toMatchObject({ critical: false });
      expect(cancellation.status).toBe('pendiente');
      expect(cancellation.nextAttemptAt).not.toBeNull();
      expect(mailsTo(A.learnerEmail)).toHaveLength(0);
    });
  });
});
