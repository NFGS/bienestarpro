import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectModuleDisabled, setModule } from '../test-utils/module-gate';
import {
  createTwoCenters,
  expectNoLeak,
  findLeaks,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;
const OWNER_URL = process.env.MIGRATIONS_DATABASE_URL;
const MIGRATIONS_DIR = join(__dirname, '..', '..', 'drizzle');
const TARGET_0025 = '0025_notifications_source.sql';

/**
 * M2 deja de depender de M1 (paquete D1a, tarea 7; hallazgo L2): cada aviso guarda su origen
 * (`source_type` + `source_id`) y `GET /api/notifications?sourceType=&sourceId=` entrega los acuses de
 * publicaciones, encuestas, reuniones y eventos. `GET /api/events/:id/notifications` delega en él y
 * sigue con su compuerta `snacks`. Dos centros reales: ninguno ve los avisos del otro.
 */
describe('Acuses por origen: GET /api/notifications (M2 sin depender de M1)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  const savedRedisUrl = process.env.REDIS_URL;

  const coordinatorA = () => A.users.coordinacion;
  const bySource = (actor: TestCenter['users']['coordinacion'], type: string, id: string) =>
    ctx.call(actor, 'GET', `/api/notifications?sourceType=${type}&sourceId=${id}`);

  async function publishPublication(center: TestCenter, title: string): Promise<string> {
    const made = await ctx.call(center.users.coordinacion, 'POST', '/api/publications', {
      type: 'noticia',
      title,
      content: 'Contenido',
    });
    expect(made.statusCode, made.body).toBe(201);
    const id = made.json().id as string;
    const published = await ctx.call(center.users.coordinacion, 'POST', `/api/publications/${id}/publish`);
    expect(published.statusCode, published.body).toBe(200);
    return id;
  }

  async function publishEvent(center: TestCenter): Promise<string> {
    const made = await ctx.call(center.users.coordinacion, 'POST', '/api/events', {
      date: new Date(Date.now() + 30 * DAY_MS).toISOString().slice(0, 10),
      journey: 'manana',
    });
    expect(made.statusCode, made.body).toBe(201);
    const id = made.json().id as string;
    const published = await ctx.call(center.users.coordinacion, 'POST', `/api/events/${id}/publish`, {});
    expect(published.statusCode, published.body).toBe(200);
    return id;
  }

  beforeAll(async () => {
    delete process.env.REDIS_URL;
    ctx = await createTwoCenters({ tag: 'source', enableModules: ['snacks'], learnerConsent: true });
    ({ A, B } = ctx);
  });

  afterAll(async () => {
    if (savedRedisUrl !== undefined) {
      process.env.REDIS_URL = savedRedisUrl;
    }
    await ctx?.cleanup();
  });

  it('entrega los acuses de una publicación, con el contrato de salida exacto y sin payload', async () => {
    const id = await publishPublication(A, 'Noticia con acuses');

    const res = await bySource(coordinatorA(), 'publication', id);
    expect(res.statusCode, res.body).toBe(200);
    const rows = res.json() as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual([
      'attempts',
      'channelAttempted',
      'channelEffective',
      'createdAt',
      'eventId',
      'id',
      'lastError',
      'recipientEmail',
      'recipientName',
      'status',
      'statusReason',
      'templateVersion',
      'type',
      'updatedAt',
    ]);
    expect(rows[0]).toMatchObject({ status: 'pendiente', recipientEmail: A.learnerEmail, eventId: null });
    expect(res.body).not.toContain('payload');
    expect(res.body).not.toContain('detail');
  });

  it('entrega los acuses de una encuesta y de una reunión', async () => {
    const survey = await ctx.call(coordinatorA(), 'POST', '/api/surveys', {
      title: 'Encuesta con acuses',
      description: 'Descripción',
      anonymous: false,
      questions: [{ text: '¿Cómo te fue?', type: 'escala', scaleMin: 1, scaleMax: 5 }],
    });
    expect(survey.statusCode, survey.body).toBe(201);
    const surveyId = survey.json().id as string;
    expect((await ctx.call(coordinatorA(), 'POST', `/api/surveys/${surveyId}/publish`)).statusCode).toBe(200);

    const meeting = await ctx.call(coordinatorA(), 'POST', '/api/meetings', {
      title: 'Reunión con acuses',
      startsAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
      location: 'Sala 1',
      invitees: [{ inviteeType: 'ficha', inviteeId: A.groupId }],
    });
    expect(meeting.statusCode, meeting.body).toBe(201);
    const meetingId = meeting.json().id as string;

    const surveyRows = (await bySource(coordinatorA(), 'survey', surveyId)).json() as unknown[];
    const meetingRows = (await bySource(coordinatorA(), 'meeting', meetingId)).json() as unknown[];
    expect(surveyRows).toHaveLength(1);
    expect(meetingRows).toHaveLength(1);
    // Cada origen ve solo lo suyo.
    expect((await bySource(coordinatorA(), 'survey', meetingId)).json()).toEqual([]);
    expect((await bySource(coordinatorA(), 'meeting', surveyId)).json()).toEqual([]);
  });

  it('los avisos posteriores de la misma reunión (cancelación) quedan bajo el mismo origen', async () => {
    const meeting = await ctx.call(coordinatorA(), 'POST', '/api/meetings', {
      title: 'Reunión que se cancela',
      startsAt: new Date(Date.now() + 8 * DAY_MS).toISOString(),
      location: 'Sala 2',
      invitees: [{ inviteeType: 'ficha', inviteeId: A.groupId }],
    });
    const id = meeting.json().id as string;
    const cancelled = await ctx.call(coordinatorA(), 'POST', `/api/meetings/${id}/cancel`, { reason: 'imprevisto' });
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect((await bySource(coordinatorA(), 'meeting', id)).json()).toHaveLength(2);
    const page = await ctx.call(
      coordinatorA(),
      'GET',
      `/api/notifications?sourceType=meeting&sourceId=${id}&limit=1&offset=1`,
    );
    expect(page.statusCode, page.body).toBe(200);
    expect(page.json()).toHaveLength(1);
  });

  it('exige sourceType y sourceId válidos: sin ellos no hay listado sin filtro (400)', async () => {
    const id = await publishPublication(A, 'Noticia para validar');
    for (const url of [
      '/api/notifications',
      `/api/notifications?sourceId=${id}`,
      '/api/notifications?sourceType=publication',
      `/api/notifications?sourceType=inventado&sourceId=${id}`,
      '/api/notifications?sourceType=publication&sourceId=no-es-uuid',
    ]) {
      const res = await ctx.call(coordinatorA(), 'GET', url);
      expect(res.statusCode, `${url}: ${res.body}`).toBe(400);
    }
  });

  it('solo gestión: instructor, aprendiz y quien no inicia sesión no consultan los acuses', async () => {
    const id = await publishPublication(A, 'Noticia solo gestión');
    const url = `/api/notifications?sourceType=publication&sourceId=${id}`;
    expect((await ctx.call(null, 'GET', url)).statusCode).toBe(401);
    for (const role of ['instructor', 'aprendiz', 'auxiliar', 'cafeteria', 'porteria'] as const) {
      expect((await ctx.call(A.users[role], 'GET', url)).statusCode, role).toBe(403);
    }
    expect((await ctx.call(ctx.regionalSuperadmin, 'GET', url)).statusCode).toBe(400); // sin centro asignado
  });

  it('dos centros: ninguno ve los acuses del otro (ni confirma que el origen exista)', async () => {
    const idInB = await publishPublication(B, 'Noticia de B');
    const idInA = await publishPublication(A, 'Noticia de A');

    // El coordinador de A consulta un origen de B: lista vacía, igual que un origen inexistente.
    const cross = await bySource(coordinatorA(), 'publication', idInB);
    expectNoLeak('A consulta los acuses de B', cross, B.needles);
    expect(cross.json()).toEqual([]);
    const nonexistent = await bySource(coordinatorA(), 'publication', '00000000-0000-4000-8000-000000000000');
    expect(nonexistent.json()).toEqual([]);

    // Y al revés; lo de cada uno sigue intacto con su propio token.
    const reverse = await bySource(B.users.coordinacion, 'publication', idInA);
    expectNoLeak('B consulta los acuses de A', reverse, A.needles);
    expect(reverse.json()).toEqual([]);
    const own = await bySource(B.users.coordinacion, 'publication', idInB);
    expect(own.json()).toHaveLength(1);
    expect(findLeaks(own.body, A.needles)).toEqual([]);
  });

  it('GET /events/:id/notifications delega en el listado general y conserva su compuerta snacks', async () => {
    const eventId = await publishEvent(A);

    const viaEvent = await ctx.call(coordinatorA(), 'GET', `/api/events/${eventId}/notifications`);
    const viaSource = await bySource(coordinatorA(), 'event', eventId);
    expect(viaEvent.statusCode, viaEvent.body).toBe(200);
    expect(viaSource.statusCode, viaSource.body).toBe(200);
    expect(viaEvent.json()).toHaveLength(1);
    expect(viaEvent.json()).toEqual(viaSource.json());
    expect((viaEvent.json() as { eventId: string }[])[0].eventId).toBe(eventId);

    // M2 ya no depende de M1: con `snacks` apagado la ruta del evento se cierra, pero los acuses
    // (que se conservan) siguen consultables por el listado general del núcleo.
    await setModule(ctx, A.id, 'snacks', false);
    try {
      expectModuleDisabled(
        'acuses del evento con snacks apagado',
        await ctx.call(coordinatorA(), 'GET', `/api/events/${eventId}/notifications`),
        'snacks',
      );
      const still = await bySource(coordinatorA(), 'event', eventId);
      expect(still.statusCode).toBe(200);
      expect(still.json()).toEqual(viaSource.json());
    } finally {
      await setModule(ctx, A.id, 'snacks', true);
    }
  });
});

/** Sentencias de una migración, separadas como las separa drizzle-kit. */
function statementsOf(file: string): string[] {
  return readFileSync(join(MIGRATIONS_DIR, file), 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

/**
 * Migración 0025 sobre DATOS HEREDADOS, en una base de datos DESECHABLE creada para la prueba.
 *
 * Antes corría sobre la base que comparten todos los archivos de pruebas: su `ALTER TABLE
 * notifications` pide un candado exclusivo sobre una tabla que otros archivos usan a la vez, y con
 * el equipo cargado llegó a bloquear la prueba de cerrojo del despachador (hallazgo de D1b). Ahora
 * crea su propia base, aplica las migraciones hasta la 0024, siembra avisos «de antes de 0025» y
 * aplica la 0025 dos veces. Necesita el rol propietario con permiso para crear bases de datos (el
 * de CI y el de `verify.sh`); sin él la prueba se omite.
 */
describe.skipIf(!OWNER_URL)('Migración 0025: relleno del origen desde event_id (base desechable)', () => {
  const name = `bp_mig0025_${randomBytes(4).toString('hex')}`;
  let admin: postgres.Sql;
  let scratch: postgres.Sql;
  const ids = { centerA: '', centerB: '', eventA: '', eventB: '', publication: '' };

  async function apply(file: string): Promise<void> {
    for (const statement of statementsOf(file)) {
      await scratch.unsafe(statement);
    }
  }

  /** Avisos del centro, con su origen, leídos bajo el contexto de ese centro (RLS). */
  const sourcesOf = async (center: string) =>
    scratch.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${center}, true)`;
      return tx<{ event_id: string | null; source_type: string | null; source_id: string | null }[]>`
        select event_id, source_type, source_id from notifications
         where center_id = ${center} order by event_id nulls last, source_type`;
    });

  beforeAll(async () => {
    admin = postgres(OWNER_URL as string, { max: 1, onnotice: () => undefined });
    await admin.unsafe(`create database "${name}"`);
    const url = new URL(OWNER_URL as string);
    url.pathname = `/${name}`;
    scratch = postgres(url.toString(), { max: 1, onnotice: () => undefined });

    const previous = readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith('.sql') && file < TARGET_0025)
      .sort();
    expect(previous.at(-1)).toBe('0024_notifications_reliability.sql');
    for (const file of previous) {
      await apply(file);
    }

    // Datos heredados (antes de 0025): avisos de eventos con solo `event_id`, en dos centros, y un
    // aviso sin evento (otro origen) que el relleno no debe tocar.
    const [centerA] = await scratch<{ id: string }[]>`insert into centers (name) values ('Centro A') returning id`;
    const [centerB] = await scratch<{ id: string }[]>`insert into centers (name) values ('Centro B') returning id`;
    ids.centerA = centerA.id;
    ids.centerB = centerB.id;
    for (const [key, center] of [
      ['eventA', ids.centerA],
      ['eventB', ids.centerB],
    ] as const) {
      await scratch.begin(async (tx) => {
        await tx`select set_config('app.centro_id', ${center}, true)`;
        const [event] = await tx<{ id: string }[]>`
          insert into events (center_id, date, journey)
          values (${center}, current_date + 1, 'manana') returning id`;
        ids[key] = event.id;
        const [box] = await tx<{ id: string }[]>`
          insert into outbox (center_id, event_type, payload)
          values (${center}, 'convocatoria', '{}'::jsonb) returning id`;
        await tx`
          insert into notifications (center_id, outbox_id, event_id, type, payload)
          values (${center}, ${box.id}, ${event.id}, 'convocatoria', '{}'::jsonb)`;
        if (center === ids.centerA) {
          await tx`
            insert into notifications (center_id, outbox_id, type, payload)
            values (${center}, ${box.id}, 'generico', '{}'::jsonb)`;
        }
      });
    }
  });

  afterAll(async () => {
    await scratch?.end();
    if (admin) {
      await admin.unsafe(`drop database if exists "${name}" with (force)`);
      await admin.end();
    }
  });

  it('rellena las filas que solo tienen event_id, en cada centro, deja intacto lo demás y se puede repetir', async () => {
    for (let run = 1; run <= 2; run += 1) {
      await apply(TARGET_0025);
      const a = await sourcesOf(ids.centerA);
      expect(a, `ejecución ${run}: centro A`).toEqual([
        { event_id: ids.eventA, source_type: 'event', source_id: ids.eventA },
        { event_id: null, source_type: null, source_id: null },
      ]);
      const b = await sourcesOf(ids.centerB);
      expect(b, `ejecución ${run}: centro B`).toEqual([
        { event_id: ids.eventB, source_type: 'event', source_id: ids.eventB },
      ]);
    }
    // El relleno recorre los centros con `set_config`: no debe dejar un centro activo en la sesión.
    const [{ setting }] = await scratch<{ setting: string | null }[]>`
      select nullif(current_setting('app.centro_id', true), '') as setting`;
    expect(setting).toBeNull();
  });
});
