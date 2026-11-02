import 'reflect-metadata';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { notifications, outbox } from '../db/schema';
import {
  createTwoCenters,
  expectDenied,
  expectNoLeak,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const DAY_MS = 86_400_000;

interface Template {
  id: string;
  type: string;
  channel: string;
  version: number;
  status: string;
  content: string;
}

interface Preferences {
  channels: string[] | null;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  updatedAt?: string;
}

/**
 * SEG-15 / L12: notificaciones (M2) entre DOS centros: plantillas versionadas, preferencias
 * personales y acuses de eventos. La difusión (outbox y notifications) tampoco debe cruzar de
 * centro. Los eventos pertenecen a M1 (fuera del MVP); aquí solo sirven para generar acuses.
 */
describe('Aislamiento entre centros: notificaciones M2', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let bTemplateV1: Template;
  let bEventId: string;
  let needles: string[];

  const SECRET_TEMPLATE = 'Plantilla reservada de B para {{name}}';

  const templatesOf = async (center: TestCenter): Promise<Template[]> => {
    const res = await ctx.call(center.users.coordinacion, 'GET', '/api/notification-templates');
    expect(res.statusCode).toBe(200);
    return res.json() as Template[];
  };

  const preferencesOf = async (center: TestCenter, role: 'coordinacion' | 'aprendiz'): Promise<Preferences> => {
    const res = await ctx.call(center.users[role], 'GET', '/api/me/notification-preferences');
    expect(res.statusCode).toBe(200);
    return res.json() as Preferences;
  };

  const rowsIn = (center: TestCenter, table: typeof notifications | typeof outbox) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

  beforeAll(async () => {
    // Los acuses de eventos pertenecen a M1 (`snacks`), que nace inactivo: se activa en los dos centros.
    ctx = await createTwoCenters({ tag: 'iso-notifications', enableModules: ['snacks'], learnerConsent: true });
    ({ A, B } = ctx);
    const coordB = B.users.coordinacion;

    const created = await ctx.call(coordB, 'POST', '/api/notification-templates', {
      type: 'generico',
      channel: 'email',
      content: SECRET_TEMPLATE,
    });
    expect(created.statusCode, created.body).toBe(201);
    bTemplateV1 = created.json() as Template;
    const bumped = await ctx.call(coordB, 'PATCH', `/api/notification-templates/${bTemplateV1.id}`, {
      content: `${SECRET_TEMPLATE} (versión 2)`,
    });
    expect(bumped.statusCode, bumped.body).toBe(200);

    const prefs = await ctx.call(B.users.aprendiz, 'PUT', '/api/me/notification-preferences', {
      channels: ['email'],
      quietHoursStart: '21:00',
      quietHoursEnd: '05:00',
    });
    expect(prefs.statusCode, prefs.body).toBe(200);

    const date = new Date(Date.now() + 21 * DAY_MS).toISOString().slice(0, 10);
    const event = await ctx.call(coordB, 'POST', '/api/events', { date, journey: 'manana' });
    expect(event.statusCode, event.body).toBe(201);
    bEventId = event.json().id as string;
    const published = await ctx.call(coordB, 'POST', `/api/events/${bEventId}/publish`, {});
    expect(published.statusCode, published.body).toBe(200);

    needles = [...B.needles, bTemplateV1.id, bEventId, 'reservada de B'];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('las plantillas son por centro: A no ve las de B y la numeración de versiones es independiente', async () => {
    const coordA = A.users.coordinacion;
    const empty = await ctx.call(coordA, 'GET', '/api/notification-templates');
    expectNoLeak('plantillas de A', empty, needles);
    expect(empty.json()).toEqual([]);

    // B ya va por la versión 2 de (generico, email); A empieza en 1.
    const own = await ctx.call(coordA, 'POST', '/api/notification-templates', {
      type: 'generico',
      channel: 'email',
      content: 'Plantilla propia de A',
    });
    expect(own.statusCode, own.body).toBe(201);
    expect((own.json() as Template).version).toBe(1);
    expect((await templatesOf(B)).map((template) => template.version).sort()).toEqual([1, 2]);
    expectNoLeak('plantillas de A tras crear la suya', await ctx.call(coordA, 'GET', '/api/notification-templates'), needles);
  });

  it('A no versiona ni altera una plantilla de B (404) y las de B quedan idénticas', async () => {
    const before = await templatesOf(B);
    expectDenied(
      'PATCH de la plantilla de B',
      await ctx.call(A.users.coordinacion, 'PATCH', `/api/notification-templates/${bTemplateV1.id}`, {
        content: 'Contenido secuestrado por A',
      }),
      needles,
    );
    expect(await templatesOf(B)).toEqual(before);
    expect(before.find((template) => template.id === bTemplateV1.id)?.status).toBe('historica');
    expect(JSON.stringify(before)).not.toContain('secuestrado');
  });

  it('las preferencias son personales: sin parámetro que apunte a otra persona y sin efecto sobre B', async () => {
    const before = await preferencesOf(B, 'aprendiz');
    expect(before).toMatchObject({ channels: ['email'], quietHoursStart: '21:00', quietHoursEnd: '05:00' });

    // A las ve por defecto, no las de B, aunque pida a B por parámetro.
    const own = await ctx.call(
      A.users.aprendiz,
      'GET',
      `/api/me/notification-preferences?userId=${B.users.aprendiz.id}`,
    );
    expectNoLeak('preferencias de A pidiendo a B', own, needles);
    expect(own.json()).toMatchObject({ channels: null, quietHoursStart: null, quietHoursEnd: null });

    // Un `userId` en el cuerpo se descarta: se actualiza la fila de quien llama.
    const put = await ctx.call(A.users.aprendiz, 'PUT', '/api/me/notification-preferences', {
      userId: B.users.aprendiz.id,
      channels: ['whatsapp'],
    });
    expect(put.statusCode, put.body).toBe(200);
    expect(put.json()).toMatchObject({ userId: A.users.aprendiz.id, centerId: A.id });
    expect(await preferencesOf(B, 'aprendiz')).toEqual(before);
  });

  it('los acuses de un evento de B vienen vacíos para A y completos (sin payload) para B', async () => {
    for (const role of ['coordinacion', 'auxiliar', 'superadmin'] as const) {
      const res = await ctx.call(A.users[role], 'GET', `/api/events/${bEventId}/notifications`);
      expectNoLeak(`acuses del evento de B para ${role} de A`, res, needles);
      expect(res.json(), role).toEqual([]);
    }
    for (const role of ['instructor', 'aprendiz', 'vocero', 'cafeteria', 'porteria'] as const) {
      expect(
        (await ctx.call(A.users[role], 'GET', `/api/events/${bEventId}/notifications`)).statusCode,
        role,
      ).toBe(403);
    }

    const own = await ctx.call(B.users.coordinacion, 'GET', `/api/events/${bEventId}/notifications`);
    expect(own.statusCode).toBe(200);
    const acks = own.json() as Record<string, unknown>[];
    expect(acks.length).toBeGreaterThan(0);
    expect(acks.map((ack) => ack.recipientEmail)).toEqual([B.learnerEmail]);
    expect(acks.every((ack) => !('payload' in ack))).toBe(true);
  });

  it('la difusión no cruza de centro: lo que B encola no llega a A, ni lo de A a B', async () => {
    expect(await rowsIn(B, notifications)).toBeGreaterThan(0);
    expect(await rowsIn(A, notifications)).toBe(0);
    expect(await rowsIn(A, outbox)).toBe(0);

    // A publica algo: se encola solo en A.
    const bBefore = { notifications: await rowsIn(B, notifications), outbox: await rowsIn(B, outbox) };
    const publication = await ctx.call(A.users.coordinacion, 'POST', '/api/publications', {
      type: 'noticia',
      title: 'Noticia de A para su centro',
      content: 'Contenido de la noticia de A',
    });
    expect(publication.statusCode, publication.body).toBe(201);
    const published = await ctx.call(
      A.users.coordinacion,
      'POST',
      `/api/publications/${publication.json().id}/publish`,
    );
    expect(published.statusCode, published.body).toBe(200);
    expect(await rowsIn(A, notifications)).toBe(1);
    expect(await rowsIn(B, notifications)).toBe(bBefore.notifications);
    expect(await rowsIn(B, outbox)).toBe(bBefore.outbox);
    const emails = await ctx.inTenant(A, (tx) =>
      tx.select({ email: notifications.recipientEmail }).from(notifications),
    );
    expect(emails.map((row) => row.email)).toEqual([A.learnerEmail]);
  });

  it('escalada: solo gestión de A toca plantillas; ningún otro rol, ni siquiera para leer', async () => {
    for (const role of ['auxiliar', 'instructor', 'aprendiz', 'vocero', 'cafeteria', 'porteria'] as const) {
      expectDenied(
        `${role} de A lista plantillas`,
        await ctx.call(A.users[role], 'GET', '/api/notification-templates'),
        needles,
        [403],
      );
      expectDenied(
        `${role} de A versiona la plantilla de B`,
        await ctx.call(A.users[role], 'PATCH', `/api/notification-templates/${bTemplateV1.id}`, {
          content: 'Contenido no autorizado',
        }),
        needles,
        [403],
      );
    }
  });

  it('el superadmin regional (sin centro) no administra plantillas de un centro: 400 por falta de centro', async () => {
    const res = await ctx.call(ctx.regionalSuperadmin, 'GET', '/api/notification-templates');
    expectDenied('superadmin regional', res, needles, [400, 403]);
  });
});
