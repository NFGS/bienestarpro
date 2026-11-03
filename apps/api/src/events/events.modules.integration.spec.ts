import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deliveries, eventGroups, eventParticipants, events, notifications, outbox } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import {
  expectForbiddenWithoutModuleState,
  expectModuleDisabled,
  setModule,
} from '../test-utils/module-gate';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const KEY = 'snacks' as const;
const DAY_MS = 86_400_000;
/** Un identificador cualquiera: la compuerta responde antes de que la ruta busque el recurso. */
const SOME_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

interface EventView {
  id: string;
  status: string;
  deliveriesTotal: number;
  participantsByStatus: Record<string, number>;
}

type Method = 'GET' | 'POST' | 'PATCH';
type Route = readonly [method: Method, url: string, payload?: unknown];

/**
 * ADR-0019 / regla de oro 6: refrigerios (M1, `snacks`), el único módulo con código que nace
 * INACTIVO en todo centro (SEG-08 / L10). Cubre `/api/events/**`, el historial de entregas de un
 * aprendiz y los acuses de notificaciones de un evento (vive en el controlador de M2, núcleo).
 * La confirmación pública por token tiene su propia prueba: `public-confirmation.modules.integration.spec.ts`.
 */
describe('Compuerta de módulo: refrigerios M1 (snacks), inactivo por defecto', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let aEvent: EventView;

  const day = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

  /** Todas las rutas del módulo con identificadores de A, para recorrerlas con distintos roles. */
  const routesOf = (event: string, learner: string): Route[] => [
    ['GET', '/api/events'],
    ['POST', '/api/events', { date: day(40), journey: 'manana' }],
    ['GET', `/api/events/${event}`],
    ['POST', `/api/events/${event}/publish`, {}],
    ['PATCH', `/api/events/${event}/groups/${SOME_ID}/quota`, { quota: 1, reason: 'Ajuste de prueba' }],
    ['GET', `/api/events/${event}/participants/search?document=123456`],
    ['POST', `/api/events/${event}/deliveries`, { method: 'manual', learnerId: learner, clientUuid: randomUUID(), reason: 'Prueba', override: true }],
    ['GET', `/api/events/${event}/cafeteria`],
    ['POST', `/api/events/${event}/cafeteria/prepared`],
    ['POST', `/api/events/${event}/close`],
    ['GET', `/api/events/${event}/notifications`],
    ['GET', `/api/learners/${learner}/deliveries`],
  ];

  async function createAndPublish(center: TestCenter, days: number): Promise<EventView> {
    const coord = center.users.coordinacion;
    const created = await ctx.call(coord, 'POST', '/api/events', { date: day(days), journey: 'manana' });
    expect(created.statusCode, created.body).toBe(201);
    const id = created.json().id as string;
    const published = await ctx.call(coord, 'POST', `/api/events/${id}/publish`, {});
    expect(published.statusCode, published.body).toBe(200);
    return viewOf(center, id);
  }

  async function viewOf(center: TestCenter, id: string): Promise<EventView> {
    const res = await ctx.call(center.users.coordinacion, 'GET', `/api/events/${id}`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as EventView;
  }

  const eventIds = async (center: TestCenter): Promise<string[]> => {
    const res = await ctx.call(center.users.coordinacion, 'GET', '/api/events');
    expect(res.statusCode, `${center.key}: ${res.body.slice(0, 160)}`).toBe(200);
    return (res.json() as { id: string }[]).map((row) => row.id).sort();
  };

  const rowsIn = (
    center: TestCenter,
    table: typeof events | typeof eventGroups | typeof eventParticipants | typeof deliveries | typeof notifications | typeof outbox,
  ) => ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

  const snapshot = async (center: TestCenter) => ({
    events: await rowsIn(center, events),
    groups: await rowsIn(center, eventGroups),
    participants: await rowsIn(center, eventParticipants),
    deliveries: await rowsIn(center, deliveries),
    notifications: await rowsIn(center, notifications),
    outbox: await rowsIn(center, outbox),
  });

  beforeAll(async () => {
    // Sin `enableModules`: M1 nace inactivo, que es justo lo que se prueba primero.
    ctx = await createTwoCenters({ tag: 'mod-snacks', learnerConsent: true });
    ({ A, B } = ctx);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('nace inactivo en los dos centros: toda ruta responde 403 MODULE_DISABLED exacto, incluidos acuses e historial', async () => {
    for (const center of [A, B]) {
      const state = await ctx.call(center.users.coordinacion, 'GET', '/api/me/modules');
      expect(state.json().modules.find((module: { key: string }) => module.key === KEY)).toMatchObject({
        enabled: false,
        available: true,
      });
      for (const [method, url, payload] of routesOf(SOME_ID, center.learnerId)) {
        expectModuleDisabled(
          `${center.key} coordinación: ${method} ${url}`,
          await ctx.call(center.users.coordinacion, method, url, payload),
          KEY,
        );
      }
    }
    // Y quien opera la entrega o la cocina tampoco entra: el módulo está apagado para todos.
    expectModuleDisabled('auxiliar: entregas', await ctx.call(A.users.auxiliar, 'POST', `/api/events/${SOME_ID}/deliveries`, {}), KEY);
    expectModuleDisabled('cafetería: consolidado', await ctx.call(A.users.cafeteria, 'GET', `/api/events/${SOME_ID}/cafeteria`), KEY);
    expectModuleDisabled('instructor: lista', await ctx.call(A.users.instructor, 'GET', '/api/events'), KEY);
  });

  it('lo demás sigue disponible con M1 apagado: notificaciones y directorio son núcleo', async () => {
    for (const url of ['/api/notification-templates', '/api/groups', '/api/learners', '/api/me/notification-preferences']) {
      const res = await ctx.call(A.users.coordinacion, 'GET', url);
      expect(res.statusCode, `${url}: ${res.body.slice(0, 120)}`).toBe(200);
    }
  });

  it('el superadmin lo activa SOLO en A: A opera de punta a punta y B sigue apagado', async () => {
    await setModule(ctx, A.id, KEY, true);
    aEvent = await createAndPublish(A, 30);
    expect(aEvent.participantsByStatus).toEqual({ convocado: 1 });

    const delivery = await ctx.call(A.users.auxiliar, 'POST', `/api/events/${aEvent.id}/deliveries`, {
      method: 'manual',
      learnerId: A.learnerId,
      clientUuid: randomUUID(),
      reason: 'Entrega excepcional de prueba',
      override: true,
    });
    expect(delivery.statusCode, delivery.body).toBe(201);
    expect((await viewOf(A, aEvent.id)).deliveriesTotal).toBe(1);

    const acks = await ctx.call(A.users.coordinacion, 'GET', `/api/events/${aEvent.id}/notifications`);
    expect(acks.statusCode, acks.body).toBe(200);
    const history = await ctx.call(A.users.coordinacion, 'GET', `/api/learners/${A.learnerId}/deliveries`);
    expect(history.statusCode, history.body).toBe(200);
    expect(history.json()).toHaveLength(1);
    expect((await ctx.call(A.users.cafeteria, 'GET', `/api/events/${aEvent.id}/cafeteria`)).statusCode).toBe(200);

    expectModuleDisabled('B sigue apagado: lista', await ctx.call(B.users.coordinacion, 'GET', '/api/events'), KEY);
    expectModuleDisabled('B sigue apagado: alta', await ctx.call(B.users.coordinacion, 'POST', '/api/events', { date: day(31), journey: 'manana' }), KEY);
  });

  it('apagado de nuevo en A: todas sus rutas responden 403 MODULE_DISABLED exacto a cada rol permitido', async () => {
    await setModule(ctx, A.id, KEY, false);
    for (const [method, url, payload] of routesOf(aEvent.id, A.learnerId)) {
      expectModuleDisabled(`coordinación: ${method} ${url}`, await ctx.call(A.users.coordinacion, method, url, payload), KEY);
    }
    expectModuleDisabled('auxiliar: entregas', await ctx.call(A.users.auxiliar, 'POST', `/api/events/${aEvent.id}/deliveries`, {}), KEY);
    expectModuleDisabled('auxiliar: acuses', await ctx.call(A.users.auxiliar, 'GET', `/api/events/${aEvent.id}/notifications`), KEY);
    expectModuleDisabled('cafetería: consolidado', await ctx.call(A.users.cafeteria, 'GET', `/api/events/${aEvent.id}/cafeteria`), KEY);
    expectModuleDisabled('cafetería: preparado', await ctx.call(A.users.cafeteria, 'POST', `/api/events/${aEvent.id}/cafeteria/prepared`), KEY);
    expectModuleDisabled('instructor: historial', await ctx.call(A.users.instructor, 'GET', `/api/learners/${A.learnerId}/deliveries`), KEY);
  });

  it('el estado es por centro: con M1 activo en B y apagado en A, B opera y sus datos no se mezclan', async () => {
    await setModule(ctx, B.id, KEY, true);
    const bEvent = await createAndPublish(B, 31);
    expect(await eventIds(B)).toEqual([bEvent.id]);
    expectModuleDisabled('A sigue apagado', await ctx.call(A.users.coordinacion, 'GET', '/api/events'), KEY);
    expect((await ctx.call(B.users.coordinacion, 'GET', `/api/events/${bEvent.id}/notifications`)).statusCode).toBe(200);
  });

  it('los datos de A se conservan mientras está apagado y lo rechazado no crea, entrega ni cierra nada', async () => {
    const before = await snapshot(A);
    expect(before).toMatchObject({ events: 1, participants: 1, deliveries: 1 });
    const coord = A.users.coordinacion;
    await ctx.call(coord, 'POST', '/api/events', { date: day(45), journey: 'manana' });
    await ctx.call(coord, 'POST', `/api/events/${aEvent.id}/close`);
    await ctx.call(A.users.auxiliar, 'POST', `/api/events/${aEvent.id}/deliveries`, {
      method: 'manual',
      learnerId: A.learnerId,
      clientUuid: randomUUID(),
      reason: 'No debe registrarse',
      override: true,
    });
    expect(await snapshot(A)).toEqual(before);
    const [row] = await ctx.inTenant(A, (tx) => tx.select({ status: events.status }).from(events));
    expect(row.status).toBe('activo');
  });

  it('reactivarlo en A devuelve el mismo evento con su entrega, y se puede cerrar', async () => {
    await setModule(ctx, A.id, KEY, true);
    expect(await eventIds(A)).toEqual([aEvent.id]);
    const restored = await viewOf(A, aEvent.id);
    expect(restored).toMatchObject({ id: aEvent.id, status: 'activo', deliveriesTotal: 1 });
    expect(restored.participantsByStatus).toEqual({ entregado: 1 });
    const history = await ctx.call(A.users.coordinacion, 'GET', `/api/learners/${A.learnerId}/deliveries`);
    expect(history.json()).toHaveLength(1);
    const closed = await ctx.call(A.users.coordinacion, 'POST', `/api/events/${aEvent.id}/close`);
    expect(closed.statusCode, closed.body).toBe(200);
  });

  it('un rol sin permiso recibe el 403 de siempre SIN MODULE_DISABLED, con el módulo activo y con el módulo apagado', async () => {
    // Cada ruta con un rol que NO está en sus @Roles (la matriz de permisos lleva el detalle por ruta).
    const denied: [Route, readonly ('aprendiz' | 'vocero' | 'porteria' | 'instructor' | 'cafeteria' | 'auxiliar')[]][] = [
      [['POST', '/api/events', { date: day(50), journey: 'manana' }], ['aprendiz', 'vocero', 'porteria', 'instructor', 'cafeteria', 'auxiliar']],
      [['GET', '/api/events'], ['aprendiz', 'vocero', 'porteria', 'cafeteria']],
      [['POST', `/api/events/${aEvent.id}/close`], ['aprendiz', 'vocero', 'porteria', 'instructor', 'cafeteria', 'auxiliar']],
      [['POST', `/api/events/${aEvent.id}/deliveries`, {}], ['aprendiz', 'vocero', 'porteria', 'instructor', 'cafeteria']],
      [['GET', `/api/events/${aEvent.id}/cafeteria`], ['aprendiz', 'vocero', 'porteria', 'instructor']],
      [['GET', `/api/events/${aEvent.id}/notifications`], ['aprendiz', 'vocero', 'porteria', 'instructor', 'cafeteria']],
      [['GET', `/api/learners/${A.learnerId}/deliveries`], ['aprendiz', 'vocero', 'porteria', 'cafeteria']],
    ];
    for (const state of ['activo', 'apagado'] as const) {
      if (state === 'apagado') {
        await setModule(ctx, A.id, KEY, false);
      }
      for (const [[method, url, payload], roles] of denied) {
        for (const role of roles) {
          expectForbiddenWithoutModuleState(
            `${role} con el módulo ${state}: ${method} ${url}`,
            await ctx.call(A.users[role], method, url, payload),
            KEY,
          );
        }
      }
      const anonymous = await ctx.call(null, 'GET', '/api/events');
      expect(anonymous.statusCode).toBe(401);
      expect(anonymous.body).not.toContain('MODULE_DISABLED');
    }
    await setModule(ctx, A.id, KEY, true);
  });
});
