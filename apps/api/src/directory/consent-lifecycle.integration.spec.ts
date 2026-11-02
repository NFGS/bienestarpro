import 'reflect-metadata';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveSegmentLearners } from '../common/segments';
import { DbService, type Database } from '../db/db.module';
import { consents, emergencyContacts, learners, notifications, outbox } from '../db/schema';
import { NOTIFICATION_ADAPTERS } from '../notifications/adapters';
import { NOTIFICATIONS_CLOCK } from '../notifications/clock';
import {
  DEFAULT_NOTIFICATIONS_CONFIG,
  NOTIFICATIONS_CONFIG,
  type NotificationsConfig,
} from '../notifications/notifications.config';
import { NotificationsRelay } from '../notifications/notifications.relay';
import { NotificationsService } from '../notifications/notifications.service';
import { ManualClock, ScriptedEmailAdapter } from '../test-utils/notification-fakes';
import {
  createTwoCenters,
  expectDenied,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;
const POLICY = 'aviso-privacidad-v1';

const CONFIG: NotificationsConfig = {
  ...DEFAULT_NOTIFICATIONS_CONFIG,
  rateLimitPerHour: 1_000,
  queueName: 'notifications-d1b-consent',
};

interface Learner {
  id: string;
  email: string;
}

/**
 * Consentimiento en los envíos y en los datos sensibles (paquete D1b, SEG-07; RF-11, RN-09, RNF-03;
 * ADR-0011 D1, D3 y D4). Decisión del MVP: para notificar se exige consentimiento VIGENTE (no basta
 * con «no revocado»), sin excepciones (ver `common/consent.ts`). Base de datos real y dos centros.
 */
describe('Consentimiento vigente: difusiones, revocación, retiro, menores y contactos (D1b, SEG-07)', () => {
  const clock = new ManualClock();
  const adapter = new ScriptedEmailAdapter();
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let service: NotificationsService;
  let dbService: DbService;
  const savedRedisUrl = process.env.REDIS_URL;
  let sequence = 0;

  const coord = (center: TestCenter = A) => center.users.coordinacion;
  const tick = (center: TestCenter = A) =>
    new NotificationsRelay(dbService, service, clock, CONFIG).tick({ centerIds: [center.id] });

  async function newLearner(
    center: TestCenter,
    options: { consent?: boolean; minor?: boolean } = {},
  ): Promise<Learner> {
    sequence += 1;
    const address = ctx.email(`aprendiz${sequence}${center.key.toLowerCase()}`);
    const made = await ctx.call(coord(center), 'POST', '/api/learners', {
      groupId: center.groupId,
      document: ctx.document(),
      fullName: `Aprendiz ${sequence} ${center.key}`,
      email: address,
      ...(options.minor ? { isMinor: true } : {}),
    });
    expect(made.statusCode, made.body).toBe(201);
    const learner = { id: made.json().id as string, email: address };
    if (options.consent) {
      await grant(center, learner.id);
    }
    return learner;
  }

  async function grant(
    center: TestCenter,
    learnerId: string,
    payload: Record<string, unknown> = { policyVersion: POLICY },
  ): Promise<string> {
    const res = await ctx.call(coord(center), 'POST', `/api/learners/${learnerId}/consents`, payload);
    expect(res.statusCode, res.body).toBe(201);
    return res.json().id as string;
  }

  async function revoke(center: TestCenter, consentId: string) {
    const res = await ctx.call(coord(center), 'PATCH', `/api/consents/${consentId}/revoke`);
    expect(res.statusCode, res.body).toBe(200);
    return res;
  }

  async function publishToGroup(center: TestCenter, title: string) {
    const made = await ctx.call(coord(center), 'POST', '/api/publications', {
      type: 'noticia',
      title,
      content: 'Contenido de prueba',
      segments: [{ segmentType: 'ficha', segmentValue: center.groupId }],
    });
    expect(made.statusCode, made.body).toBe(201);
    const id = made.json().id as string;
    const published = await ctx.call(coord(center), 'POST', `/api/publications/${id}/publish`);
    expect(published.statusCode, published.body).toBe(200);
    return { id, recipients: published.json().recipients as number, queued: published.json().notificationsQueued as number };
  }

  /** Estado y motivo de los avisos de cada aprendiz en un origen (sin aviso = ausente). */
  async function statusByLearner(center: TestCenter, sourceId: string) {
    const rows = await ctx.inTenant(center, (tx) =>
      tx
        .select({
          learnerId: notifications.recipientLearnerId,
          status: notifications.status,
          reason: notifications.statusReason,
        })
        .from(notifications)
        .where(eq(notifications.sourceId, sourceId)),
    );
    return new Map(rows.map((row) => [row.learnerId, { status: row.status, reason: row.reason }]));
  }

  const auditDetail = async (action: string, learnerId: string) => {
    const [row] = await ctx.sql<{ detail: Record<string, unknown> }[]>`
      select detail from audit_log where action = ${action} and entity_id = ${learnerId}
       order by created_at desc limit 1`;
    return row?.detail;
  };

  beforeAll(async () => {
    delete process.env.REDIS_URL;
    ctx = await createTwoCenters({
      tag: 'd1b-consent',
      configure: (builder) =>
        builder
          .overrideProvider(NOTIFICATION_ADAPTERS)
          .useValue([adapter])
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
    adapter.sent.length = 0;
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

  describe('versión del aviso y menores de edad (SEG-07, ADR-0011 D4)', () => {
    it('una versión del aviso desconocida se rechaza (400) indicando las vigentes; la conocida se registra', async () => {
      const learner = await newLearner(A);
      const unknown = await ctx.call(coord(), 'POST', `/api/learners/${learner.id}/consents`, {
        policyVersion: 'aviso-inventado-v9',
      });
      expect(unknown.statusCode).toBe(400);
      expect(JSON.stringify(unknown.json().message)).toContain(POLICY);
      const known = await ctx.call(coord(), 'POST', `/api/learners/${learner.id}/consents`, { policyVersion: POLICY });
      expect(known.statusCode, known.body).toBe(201);
      expect(known.json()).toMatchObject({ policyVersion: POLICY, subjectType: 'titular', revokedAt: null });
    });

    it('menor de edad: el titular no puede autorizar, el representante debe dar nombre y documento, y sus datos no salen por la API', async () => {
      const minor = await newLearner(A, { minor: true });
      const asTitular = await ctx.call(coord(), 'POST', `/api/learners/${minor.id}/consents`, { policyVersion: POLICY });
      expect(asTitular.statusCode).toBe(400);
      expect(asTitular.json().message).toContain('menor de edad');

      const incomplete = await ctx.call(coord(), 'POST', `/api/learners/${minor.id}/consents`, {
        policyVersion: POLICY,
        subjectType: 'representante_legal',
        guardianName: 'Marta Gómez',
      });
      expect(incomplete.statusCode).toBe(400);
      expect(incomplete.json().message).toContain('nombre y su documento');

      const GUARDIAN_DOCUMENT = '24681357';
      const complete = await ctx.call(coord(), 'POST', `/api/learners/${minor.id}/consents`, {
        policyVersion: POLICY,
        subjectType: 'representante_legal',
        guardianName: 'Marta Gómez',
        guardianDocument: GUARDIAN_DOCUMENT,
        evidenceRef: 'Radicado 2026-0042',
      });
      expect(complete.statusCode, complete.body).toBe(201);
      expect(complete.json().subjectType).toBe('representante_legal');
      expect(complete.body).not.toContain(GUARDIAN_DOCUMENT);
      expect(complete.body).not.toContain('Marta');

      // Se guardan como evidencia, pero el detalle de la ficha (que leen instructores) no los muestra.
      const [stored] = await ctx.inTenant(A, (tx) =>
        tx.select().from(consents).where(eq(consents.id, complete.json().id as string)),
      );
      expect(stored).toMatchObject({
        guardianName: 'Marta Gómez',
        guardianDocument: GUARDIAN_DOCUMENT,
        evidenceRef: 'Radicado 2026-0042',
      });
      const detail = await ctx.call(coord(), 'GET', `/api/groups/${A.groupId}`);
      expect(detail.statusCode).toBe(200);
      expect(detail.body).not.toContain(GUARDIAN_DOCUMENT);
      expect(detail.body).not.toContain('Radicado');
      // Y el menor con autorización del representante sí es destinatario.
      const published = await publishToGroup(A, 'Aviso para el menor');
      expect((await statusByLearner(A, published.id)).has(minor.id)).toBe(true);
    });

    it('la base de datos tampoco admite un representante legal sin sus datos ni un tipo inventado', async () => {
      const learner = await newLearner(A);
      for (const values of [
        { subjectType: 'representante_legal', guardianName: null, guardianDocument: null },
        { subjectType: 'tutor', guardianName: null, guardianDocument: null },
      ]) {
        await expect(
          ctx.inTenant(A, (tx) =>
            tx.insert(consents).values({ centerId: A.id, learnerId: learner.id, policyVersion: POLICY, ...values }),
          ),
        ).rejects.toThrow();
      }
    });

    it('marcar como menor a quien consintió como titular le quita la vigencia: sale de las difusiones y sus contactos se bloquean', async () => {
      const learner = await newLearner(A, { consent: true });
      const before = await publishToGroup(A, 'Antes de marcar menor');
      expect((await statusByLearner(A, before.id)).has(learner.id)).toBe(true);

      const marked = await ctx.call(coord(), 'PATCH', `/api/learners/${learner.id}`, { isMinor: true });
      expect(marked.statusCode, marked.body).toBe(200);
      expect(marked.json().isMinor).toBe(true);

      const after = await publishToGroup(A, 'Después de marcar menor');
      expect((await statusByLearner(A, after.id)).has(learner.id)).toBe(false);
      const contacts = await ctx.call(coord(), 'GET', `/api/learners/${learner.id}/emergency-contacts`);
      expect(contacts.statusCode).toBe(409);
    });
  });

  describe('difusiones: solo a quien tiene consentimiento vigente', () => {
    it('publicaciones, encuestas y fichas convocadas excluyen a quien nunca consintió y a quien revocó', async () => {
      const consented = await newLearner(A, { consent: true });
      const never = await newLearner(A);
      const revokedLearner = await newLearner(A);
      await revoke(A, await grant(A, revokedLearner.id));

      const publication = await publishToGroup(A, 'Solo con consentimiento');
      const reached = await statusByLearner(A, publication.id);
      expect(reached.has(consented.id)).toBe(true);
      for (const excluded of [never.id, revokedLearner.id, A.learnerId]) {
        expect(reached.has(excluded), excluded).toBe(false);
      }
      expect(publication.recipients).toBe(reached.size);

      const survey = await ctx.call(coord(), 'POST', '/api/surveys', {
        title: 'Encuesta con consentimiento',
        description: 'Descripción',
        anonymous: false,
        segments: [{ segmentType: 'ficha', segmentValue: A.groupId }],
        questions: [{ text: '¿Cómo te fue?', type: 'escala', scaleMin: 1, scaleMax: 5 }],
      });
      const surveyId = survey.json().id as string;
      expect((await ctx.call(coord(), 'POST', `/api/surveys/${surveyId}/publish`)).statusCode).toBe(200);
      expect([...(await statusByLearner(A, surveyId)).keys()].sort()).toEqual([...reached.keys()].sort());

      const meeting = await ctx.call(coord(), 'POST', '/api/meetings', {
        title: 'Reunión con la ficha',
        startsAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        location: 'Sala 1',
        invitees: [{ inviteeType: 'ficha', inviteeId: A.groupId }],
      });
      expect(meeting.statusCode, meeting.body).toBe(201);
      expect([...(await statusByLearner(A, meeting.json().id as string)).keys()].sort()).toEqual(
        [...reached.keys()].sort(),
      );
    });

    it('resolveSegmentLearners aplica el filtro en todo el centro, por jornada y por programa', async () => {
      const consented = await newLearner(A, { consent: true });
      const never = await newLearner(A);
      const segmentsCases = [
        [],
        [{ segmentType: 'jornada', segmentValue: 'manana' }],
        [{ segmentType: 'programa', segmentValue: A.programId }],
        [{ segmentType: 'ficha', segmentValue: A.groupId }],
      ];
      for (const segments of segmentsCases) {
        const ids = (
          await ctx.inTenant(A, (tx) => resolveSegmentLearners(tx as unknown as Database, segments))
        ).map((learner) => learner.id);
        expect(ids, JSON.stringify(segments)).toContain(consented.id);
        expect(ids, JSON.stringify(segments)).not.toContain(never.id);
        expect(ids, JSON.stringify(segments)).not.toContain(A.learnerId);
      }
    });

    it('enqueue descarta por sí mismo a los aprendices sin consentimiento (convocatorias de M1, personas convocadas, productores futuros)', async () => {
      const consented = await newLearner(A, { consent: true });
      const never = await newLearner(A);
      const result = await service.enqueue({
        centerId: A.id,
        eventType: 'generico',
        recipients: [
          { learnerId: consented.id, name: 'Con consentimiento', email: consented.email },
          { learnerId: never.id, name: 'Sin consentimiento', email: never.email },
          // Sin `learnerId`: se reconoce por el correo normalizado.
          { name: 'Sin consentimiento, por correo', email: never.email.toUpperCase() },
          // Un aprendiz de OTRO centro no existe aquí: no se puede verificar, se descarta (falla cerrado).
          { learnerId: B.learnerId, name: 'De otro centro', email: B.learnerEmail },
        ],
        payload: { detail: 'aviso de prueba' },
      });
      expect(result).toMatchObject({ queued: 1, excluded: 3 });
    });

    it('una persona convocada a una reunión que es aprendiz sin consentimiento tampoco recibe el aviso', async () => {
      const learner = await newLearner(A);
      // Su cuenta, creada después del aprendiz: queda vinculada a él (D1b, L4).
      const account = await ctx.call(coord(), 'POST', '/api/users', {
        document: ctx.document(),
        email: learner.email,
        name: 'Vocera sin consentimiento',
        password: 'ClaveSegura123*',
        role: 'vocero',
      });
      expect(account.statusCode, account.body).toBe(201);
      const meeting = await ctx.call(coord(), 'POST', '/api/meetings', {
        title: 'Reunión con vocera',
        startsAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        location: 'Sala 2',
        invitees: [
          { inviteeType: 'usuario', inviteeId: account.json().id },
          { inviteeType: 'usuario', inviteeId: A.users.instructor.id },
        ],
      });
      expect(meeting.statusCode, meeting.body).toBe(201);
      expect(meeting.json().notificationsQueued).toBe(1); // solo el instructor
    });
  });

  describe('revocación y retiro: los avisos pendientes se cancelan en la misma transacción', () => {
    it('revocar cancela los avisos que aún no salieron de esa persona (consentimiento_revocado), no los de otros, y lo audita', async () => {
      const leaving = await newLearner(A);
      const leavingConsent = await grant(A, leaving.id);
      const staying = await newLearner(A, { consent: true });
      const publication = await publishToGroup(A, 'Aviso pendiente');
      let states = await statusByLearner(A, publication.id);
      expect(states.get(leaving.id)?.status).toBe('pendiente');

      await revoke(A, leavingConsent);
      states = await statusByLearner(A, publication.id);
      expect(states.get(leaving.id)).toEqual({ status: 'cancelled', reason: 'consentimiento_revocado' });
      expect(states.get(staying.id)).toEqual({ status: 'pendiente', reason: null });
      expect(await auditDetail('consent.revoked', leaving.id)).toMatchObject({ notificationsCancelled: 1 });

      // El relay entrega lo de los demás y no toca lo cancelado.
      await tick();
      states = await statusByLearner(A, publication.id);
      expect(states.get(leaving.id)?.status).toBe('cancelled');
      expect(states.get(staying.id)?.status).toBe('sent');
      expect(adapter.sent.map((message) => message.to)).not.toContain(leaving.email);
      expect(adapter.sent.map((message) => message.to)).toContain(staying.email);
    });

    it('si le queda otro consentimiento vigente, revocar uno no cancela nada', async () => {
      const learner = await newLearner(A);
      const first = await grant(A, learner.id);
      await grant(A, learner.id);
      const publication = await publishToGroup(A, 'Con dos consentimientos');
      await revoke(A, first);
      expect((await statusByLearner(A, publication.id)).get(learner.id)?.status).toBe('pendiente');
      expect(await auditDetail('consent.revoked', learner.id)).toMatchObject({ notificationsCancelled: 0 });
    });

    it('retirar a un aprendiz cancela sus avisos pendientes (aprendiz_retirado) y conserva sus datos', async () => {
      const learner = await newLearner(A, { consent: true });
      const publication = await publishToGroup(A, 'Aviso antes del retiro');
      const retired = await ctx.call(coord(), 'PATCH', `/api/learners/${learner.id}`, { status: 'retirado' });
      expect(retired.statusCode, retired.body).toBe(200);
      expect((await statusByLearner(A, publication.id)).get(learner.id)).toEqual({
        status: 'cancelled',
        reason: 'aprendiz_retirado',
      });
      expect(await auditDetail('learner.updated', learner.id)).toMatchObject({ notificationsCancelled: 1 });
      const [kept] = await ctx.inTenant(A, (tx) => tx.select().from(learners).where(eq(learners.id, learner.id)));
      expect(kept).toMatchObject({ status: 'retirado', email: learner.email });
      const keptConsents = await ctx.inTenant(A, (tx) =>
        tx.select().from(consents).where(eq(consents.learnerId, learner.id)),
      );
      expect(keptConsents).toHaveLength(1);
    });

    it('carrera encolar/revocar: si la revocación no alcanzó un aviso, el despachador lo cancela al despacharlo', async () => {
      const learner = await newLearner(A, { consent: true });
      const publication = await publishToGroup(A, 'Aviso en carrera');
      // La revocación que confirmó antes que el productor no vio este aviso: se simula marcándola directo.
      await ctx.inTenant(A, (tx) =>
        tx.update(consents).set({ revokedAt: new Date() }).where(eq(consents.learnerId, learner.id)),
      );
      await tick();
      expect((await statusByLearner(A, publication.id)).get(learner.id)).toEqual({
        status: 'cancelled',
        reason: 'sin_consentimiento_vigente',
      });
      expect(adapter.sent.map((message) => message.to)).not.toContain(learner.email);
    });
  });

  describe('contactos de emergencia: bloqueados sin consentimiento vigente (ADR-0011 D3)', () => {
    it('al revocar, la lectura responde 409 con un mensaje claro y los datos se conservan; con un consentimiento nuevo se vuelven a leer', async () => {
      const learner = await newLearner(A);
      const consentId = await grant(A, learner.id);
      const created = await ctx.call(coord(), 'POST', `/api/learners/${learner.id}/emergency-contacts`, {
        name: 'Contacto bloqueable',
        relationship: 'Madre',
        phone: '3105550099',
      });
      expect(created.statusCode, created.body).toBe(201);
      expect((await ctx.call(coord(), 'GET', `/api/learners/${learner.id}/emergency-contacts`)).statusCode).toBe(200);

      await revoke(A, consentId);
      const blocked = await ctx.call(coord(), 'GET', `/api/learners/${learner.id}/emergency-contacts`);
      expect(blocked.statusCode).toBe(409);
      expect(blocked.json().message).toContain('bloqueados');
      expect(blocked.body).not.toContain('3105550099');
      // No se borra nada: la retención la define jurídica.
      const stored = await ctx.inTenant(A, (tx) =>
        tx.select().from(emergencyContacts).where(eq(emergencyContacts.learnerId, learner.id)),
      );
      expect(stored).toHaveLength(1);

      await grant(A, learner.id);
      const again = await ctx.call(coord(), 'GET', `/api/learners/${learner.id}/emergency-contacts`);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toHaveLength(1);
    });
  });

  describe('aislamiento entre dos centros (RNF-13)', () => {
    it('revocar y retirar en A no toca los avisos ni los consentimientos de B; A no revoca ni lee lo de B', async () => {
      const bLearner = await newLearner(B);
      const bConsent = await grant(B, bLearner.id);
      const bPublication = await publishToGroup(B, 'Aviso de B');
      const aLearner = await newLearner(A);
      const aConsent = await grant(A, aLearner.id);
      await publishToGroup(A, 'Aviso de A');

      await revoke(A, aConsent);
      expect(
        (await ctx.call(coord(), 'PATCH', `/api/learners/${aLearner.id}`, { status: 'retirado' })).statusCode,
      ).toBe(200);
      expect((await statusByLearner(B, bPublication.id)).get(bLearner.id)?.status).toBe('pendiente');

      const needles = [...B.needles, bLearner.id, bLearner.email, bConsent];
      expectDenied('A revoca un consentimiento de B', await ctx.call(coord(), 'PATCH', `/api/consents/${bConsent}/revoke`), needles);
      expectDenied(
        'A lee los contactos de un aprendiz de B',
        await ctx.call(coord(), 'GET', `/api/learners/${bLearner.id}/emergency-contacts`),
        needles,
      );
      const [stillValid] = await ctx.inTenant(B, (tx) =>
        tx.select().from(consents).where(eq(consents.id, bConsent)),
      );
      expect(stillValid.revokedAt).toBeNull();
      // La cancelación de A no ve avisos de B ni siquiera por id de aprendiz.
      expect(await ctx.inTenant(A, (tx) => service.cancelPendingForLearner(tx as unknown as Database, bLearner.id, 'consentimiento_revocado'))).toBe(0);
      expect((await statusByLearner(B, bPublication.id)).get(bLearner.id)?.status).toBe('pendiente');
    });
  });
});
