import 'reflect-metadata';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { APP_ROLES } from '../auth/roles.constants';
import { groups } from '../db/schema';
import { createTwoCenters, expectDenied, type TwoCenters } from './two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const ownerUrl = process.env.MIGRATIONS_DATABASE_URL ?? (process.env.DATABASE_URL as string);
const DAY_MS = 86_400_000;

/**
 * Verifica la utilidad `two-centers.ts`: las pruebas de aislamiento de todos los módulos
 * dependen de que cree lo prometido y, sobre todo, de que NO deje restos que choquen con
 * otros archivos (por eso la limpieza se comprueba contra todas las tablas con `center_id`).
 */
describe('test-utils/two-centers: dos centros, usuarios por rol, tokens y limpieza', () => {
  let ctx: TwoCenters;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'tc-main' });
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('crea un usuario por cada rol en cada centro, y un superadmin regional sin centro', () => {
    for (const center of [ctx.A, ctx.B]) {
      expect(Object.keys(center.users).sort()).toEqual([...APP_ROLES].sort());
      for (const role of APP_ROLES) {
        expect(center.users[role].role).toBe(role);
        expect(center.users[role].centerId).toBe(center.id);
      }
    }
    expect(ctx.A.id).not.toBe(ctx.B.id);
    expect(ctx.regionalSuperadmin.centerId).toBeNull();
    expect(ctx.regionalSuperadmin.role).toBe('superadmin');
  });

  it('los tokens son aceptados por la aplicación y corresponden a cada usuario', async () => {
    for (const center of [ctx.A, ctx.B]) {
      for (const role of APP_ROLES) {
        const res = await ctx.call(center.users[role], 'GET', '/api/auth/me');
        expect(res.statusCode, `${center.key} ${role}`).toBe(200);
        expect(res.json()).toMatchObject({
          id: center.users[role].id,
          role,
          centerId: center.id,
        });
      }
    }
    const regional = await ctx.call(ctx.regionalSuperadmin, 'GET', '/api/auth/me');
    expect(regional.json()).toMatchObject({ role: 'superadmin', centerId: null });
  });

  it('una petición sin token o con un token ajeno a la aplicación recibe 401', async () => {
    expect((await ctx.call(null, 'GET', '/api/auth/me')).statusCode).toBe(401);
    expect((await ctx.call('no-es-un-token', 'GET', '/api/auth/me')).statusCode).toBe(401);
  });

  it('los datos mínimos (programa, ficha, aprendiz, asignación) existen solo en su centro', async () => {
    for (const [own, other] of [
      [ctx.A, ctx.B],
      [ctx.B, ctx.A],
    ] as const) {
      const rows = await ctx.inTenant(own, (tx) => tx.select({ id: groups.id }).from(groups));
      expect(rows.map((row) => row.id)).toEqual([own.groupId]);
      expect(rows.map((row) => row.id)).not.toContain(other.groupId);
    }
    // Sin contexto de centro la política no deja ver nada (falla cerrado).
    const [{ n }] = await ctx.sql<{ n: number }[]>`select count(*)::int as n from groups`;
    expect(n).toBe(0);
  });

  it('el coordinador de A ve la ficha de A y no la de B, con los tokens generados', async () => {
    const own = await ctx.call(ctx.A.users.coordinacion, 'GET', '/api/groups');
    expect(own.statusCode).toBe(200);
    expect((own.json() as { id: string }[]).map((group) => group.id)).toEqual([ctx.A.groupId]);
    expectDenied(
      'A pide la ficha de B',
      await ctx.call(ctx.A.users.coordinacion, 'GET', `/api/groups/${ctx.B.groupId}`),
      ctx.B.needles,
    );
  });

  it('el aprendiz de cada centro está vinculado por correo a su aprendiz del directorio', async () => {
    expect(ctx.A.learnerEmail).toBe(ctx.A.users.aprendiz.email);
    expect(ctx.B.learnerEmail).toBe(ctx.B.users.aprendiz.email);
    const learners = await ctx.call(ctx.A.users.instructor, 'GET', '/api/learners');
    expect((learners.json() as { id: string }[]).map((learner) => learner.id)).toEqual([
      ctx.A.learnerId,
    ]);
  });

  it('rechaza etiquetas que podrían chocar con otros archivos o romper los patrones', async () => {
    for (const tag of ['', 'Mayúsculas', 'con espacio', 'a_b', 'a.b', '-borde', 'doble--guion']) {
      await expect(createTwoCenters({ tag })).rejects.toThrow(/Etiqueta inválida/);
    }
  });
});

describe('test-utils/two-centers: limpieza completa', () => {
  const owner = postgres(ownerUrl, { max: 2, onnotice: () => undefined });

  afterAll(async () => {
    await owner.end();
  });

  /** Filas de todas las tablas con `center_id` para esos centros (con el contexto de cada centro). */
  async function tenantRows(centerIds: string[]): Promise<Record<string, number>> {
    const tables = await owner<{ name: string }[]>`
      select c.relname as name
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'center_id' and a.attnum > 0 and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'r' and c.relname not in ('users', 'audit_log')`;
    const found: Record<string, number> = {};
    for (const centerId of centerIds) {
      await owner.begin(async (tx) => {
        await tx`select set_config('app.centro_id', ${centerId}, true)`;
        for (const { name } of tables) {
          const [{ n }] = await tx<{ n: number }[]>`
            select count(*)::int as n from ${tx(name)} where center_id = ${centerId}`;
          if (n > 0) {
            found[name] = (found[name] ?? 0) + n;
          }
        }
      });
    }
    return found;
  }

  it('borra datos de todos los módulos, usuarios creados por la prueba, auditoría y centros', async () => {
    // M1 (`snacks`) nace inactivo: se activa para que el evento de abajo sea parte de lo que se limpia.
    const ctx = await createTwoCenters({ tag: 'tc-clean', enableModules: ['snacks'] });
    const centerIds = [ctx.A.id, ctx.B.id];
    const userIds = [
      ...Object.values(ctx.A.users).map((user) => user.id),
      ...Object.values(ctx.B.users).map((user) => user.id),
      ctx.regionalSuperadmin.id,
    ];
    const coord = ctx.B.users.coordinacion;

    // Datos en tablas de varios módulos, creados con la API como lo haría un spec real.
    const learnerConsent = await ctx.call(coord, 'POST', `/api/learners/${ctx.B.learnerId}/consents`, {
      policyVersion: 'aviso-privacidad-v1',
    });
    expect(learnerConsent.statusCode).toBe(201);
    const contact = await ctx.call(coord, 'POST', `/api/learners/${ctx.B.learnerId}/emergency-contacts`, {
      name: 'Contacto de prueba',
      relationship: 'Madre',
      phone: '3001234567',
    });
    expect(contact.statusCode).toBe(201);
    const date = new Date(Date.now() + 14 * DAY_MS).toISOString().slice(0, 10);
    const event = await ctx.call(coord, 'POST', '/api/events', { date, journey: 'manana' });
    expect(event.statusCode).toBe(201);
    const published = await ctx.call(coord, 'POST', `/api/events/${event.json().id}/publish`, {});
    expect(published.statusCode).toBe(200);
    expect(
      (await ctx.call(coord, 'POST', '/api/publications', {
        type: 'noticia',
        title: 'Noticia de prueba',
        content: 'Contenido de la noticia de prueba',
      })).statusCode,
    ).toBe(201);
    expect(
      (await ctx.call(coord, 'POST', '/api/surveys', {
        title: 'Encuesta de prueba',
        description: 'Descripción de la encuesta',
        anonymous: false,
        questions: [
          { text: '¿Cómo te sientes?', type: 'unica', options: [{ label: 'Bien' }, { label: 'Mal' }] },
        ],
      })).statusCode,
    ).toBe(201);
    expect(
      (await ctx.call(coord, 'POST', '/api/meetings', {
        title: 'Reunión de prueba',
        startsAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        location: 'Sala 1',
        invitees: [{ inviteeType: 'usuario', inviteeId: ctx.B.users.instructor.id }],
      })).statusCode,
    ).toBe(201);
    expect(
      (await ctx.call(coord, 'POST', '/api/notification-templates', {
        type: 'generico',
        channel: 'email',
        content: 'Hola {{name}}',
      })).statusCode,
    ).toBe(201);
    expect(
      (await ctx.call(ctx.B.users.aprendiz, 'PUT', '/api/me/notification-preferences', {
        channels: ['email'],
      })).statusCode,
    ).toBe(200);
    // Un usuario creado por la propia prueba, con el correo que la limpieza reconoce.
    const extraEmail = ctx.email('creado-por-la-prueba');
    const extra = await ctx.call(coord, 'POST', '/api/users', {
      document: ctx.document(),
      email: extraEmail,
      name: 'Usuario creado por la prueba',
      password: 'ClaveSegura123*',
      role: 'auxiliar',
    });
    expect(extra.statusCode).toBe(201);
    userIds.push(extra.json().id as string);

    // Hay datos de verdad antes de limpiar (la comprobación posterior no es vacía por accidente).
    const before = await tenantRows(centerIds);
    for (const table of [
      'programs',
      'groups',
      'learners',
      'group_instructors',
      'consents',
      'emergency_contacts',
      'events',
      'event_participants',
      'outbox',
      'notifications',
      'publications',
      'surveys',
      'survey_questions',
      'meetings',
      'meeting_invitees',
      'notification_templates',
      'notification_preferences',
    ]) {
      expect(before[table], `antes de limpiar debía haber filas en ${table}`).toBeGreaterThan(0);
    }
    const [{ audit }] = await owner<{ audit: number }[]>`
      select count(*)::int as audit from audit_log where center_id in ${owner(centerIds)}`;
    expect(audit).toBeGreaterThan(0);

    await ctx.cleanup();

    expect(await tenantRows(centerIds)).toEqual({});
    const [{ centers, accounts, trail }] = await owner<{ centers: number; accounts: number; trail: number }[]>`
      select
        (select count(*)::int from centers where id in ${owner(centerIds)}) as centers,
        (select count(*)::int from users where id in ${owner(userIds)}) as accounts,
        (select count(*)::int from audit_log
          where center_id in ${owner(centerIds)} or actor_id in ${owner(userIds)}) as trail`;
    expect({ centers, accounts, trail }).toEqual({ centers: 0, accounts: 0, trail: 0 });
  });

  it('recoge los restos de una corrida abortada con la misma etiqueta antes de crear los nuevos', async () => {
    const stale = await owner<{ id: string }[]>`
      insert into centers (name) values ('Aislamiento [tc-stale] A') returning id`;
    await owner`insert into users (center_id, document, email, name, password_hash, role)
      values (${stale[0].id}, '777000111222', 'tc-stale.a.coordinacion@bienestarpro.local',
              'Resto de una corrida abortada', 'x', 'coordinacion')`;
    await owner.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${stale[0].id}, true)`;
      await tx`insert into programs (center_id, name) values (${stale[0].id}, 'Programa huérfano')`;
    });

    const ctx = await createTwoCenters({ tag: 'tc-stale' });
    try {
      const [{ n }] = await owner<{ n: number }[]>`
        select count(*)::int as n from centers where id = ${stale[0].id}`;
      expect(n).toBe(0);
      const [{ users }] = await owner<{ users: number }[]>`
        select count(*)::int as users from users where document = '777000111222'`;
      expect(users).toBe(0);
      expect(ctx.A.id).not.toBe(stale[0].id);
    } finally {
      await ctx.cleanup();
    }
  });

  it('cleanup puede llamarse dos veces sin error', async () => {
    const ctx = await createTwoCenters({ tag: 'tc-twice' });
    await ctx.cleanup();
    await expect(ctx.cleanup()).resolves.toBeUndefined();
  });
});
