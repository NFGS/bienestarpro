import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTwoCenters,
  expectDenied,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

interface Contact {
  id: string;
  learnerId: string;
  name: string;
  relationship: string;
  phone: string;
}

/**
 * SEG-15 / L12: contactos de emergencia (M10, datos sensibles) entre DOS centros. Además de que
 * A no los vea ni los toque, una lectura rechazada no debe dejar un registro de lectura: la
 * bitácora de B no puede llenarse de accesos que no ocurrieron, ni la de A de lecturas de B.
 */
describe('Aislamiento entre centros: contactos de emergencia M10', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let bContact: Contact;
  let aContact: Contact;
  let needles: string[];

  const SECRET_NAME = 'Contacto Reservado de B';
  const SECRET_PHONE = '3109998877';

  async function createContact(
    center: TestCenter,
    payload: { name: string; relationship: string; phone: string },
  ): Promise<Contact> {
    const consent = await ctx.call(
      center.users.coordinacion,
      'POST',
      `/api/learners/${center.learnerId}/consents`,
      { policyVersion: 'aviso-privacidad-v1' },
    );
    expect(consent.statusCode).toBe(201);
    const created = await ctx.call(
      center.users.coordinacion,
      'POST',
      `/api/learners/${center.learnerId}/emergency-contacts`,
      payload,
    );
    expect(created.statusCode, created.body).toBe(201);
    return created.json() as Contact;
  }

  const readsBy = async (actorId: string): Promise<number> => {
    const [{ n }] = await ctx.sql<{ n: number }[]>`
      select count(*)::int as n from audit_log
      where action = 'emergency_contact.read' and actor_id = ${actorId}`;
    return n;
  };

  const contactsOf = async (center: TestCenter): Promise<Contact[]> => {
    const res = await ctx.call(
      center.users.coordinacion,
      'GET',
      `/api/learners/${center.learnerId}/emergency-contacts`,
    );
    expect(res.statusCode).toBe(200);
    return res.json() as Contact[];
  };

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'iso-emergency' });
    ({ A, B } = ctx);
    bContact = await createContact(B, {
      name: SECRET_NAME,
      relationship: 'Madre',
      phone: SECRET_PHONE,
    });
    aContact = await createContact(A, {
      name: 'Contacto de A',
      relationship: 'Padre',
      phone: '3201112233',
    });
    needles = [...B.needles, bContact.id, SECRET_NAME, SECRET_PHONE];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('cada centro lista solo los contactos de sus aprendices', async () => {
    const own = await contactsOf(A);
    expect(own.map((contact) => contact.id)).toEqual([aContact.id]);
    expect(JSON.stringify(own)).not.toContain(SECRET_PHONE);
    expect((await contactsOf(B)).map((contact) => contact.id)).toEqual([bContact.id]);
  });

  it('A no lee los contactos del aprendiz de B (404) y la lectura rechazada no deja registro de acceso', async () => {
    const coord = A.users.coordinacion;
    const readsBefore = await readsBy(coord.id);
    for (const actor of [coord, A.users.superadmin]) {
      expectDenied(
        `lectura de los contactos de B por ${actor.role} de A`,
        await ctx.call(actor, 'GET', `/api/learners/${B.learnerId}/emergency-contacts`),
        needles,
      );
    }
    expect(await readsBy(coord.id)).toBe(readsBefore);
    expect(await readsBy(A.users.superadmin.id)).toBe(0);
    // Ninguna lectura atribuida a gente de A aparece, en ningún centro (las de B son de B).
    const actorsOfA = Object.values(A.users).map((user) => user.id);
    const [{ n }] = await ctx.sql<{ n: number }[]>`
      select count(*)::int as n from audit_log
      where action = 'emergency_contact.read' and actor_id in ${ctx.sql(actorsOfA)}
        and entity_id = ${B.learnerId}`;
    expect(n).toBe(0);
  });

  it('A no registra contactos para el aprendiz de B, ni siquiera con consentimiento vigente en B', async () => {
    expectDenied(
      'alta de contacto para el aprendiz de B',
      await ctx.call(A.users.coordinacion, 'POST', `/api/learners/${B.learnerId}/emergency-contacts`, {
        name: 'Intruso',
        relationship: 'Tío',
        phone: '3000000000',
      }),
      needles,
    );
    const contacts = await contactsOf(B);
    expect(contacts.map((contact) => contact.name)).toEqual([SECRET_NAME]);
  });

  it('A no modifica ni borra un contacto de B (404) y el contacto de B queda intacto', async () => {
    const coord = A.users.coordinacion;
    expectDenied(
      'PATCH del contacto de B',
      await ctx.call(coord, 'PATCH', `/api/emergency-contacts/${bContact.id}`, {
        name: 'Nombre secuestrado',
        phone: '3000000001',
      }),
      needles,
    );
    expectDenied(
      'DELETE del contacto de B',
      await ctx.call(coord, 'DELETE', `/api/emergency-contacts/${bContact.id}`),
      needles,
    );
    expect(await contactsOf(B)).toEqual([expect.objectContaining({
      id: bContact.id,
      name: SECRET_NAME,
      phone: SECRET_PHONE,
    })]);
  });

  it('B tampoco alcanza el contacto de A (sentido inverso)', async () => {
    const coord = B.users.coordinacion;
    expectDenied(
      'B lee los contactos del aprendiz de A',
      await ctx.call(coord, 'GET', `/api/learners/${A.learnerId}/emergency-contacts`),
      A.needles,
    );
    expectDenied(
      'B modifica el contacto de A',
      await ctx.call(coord, 'PATCH', `/api/emergency-contacts/${aContact.id}`, { name: 'Intruso' }),
      A.needles,
    );
    expectDenied(
      'B borra el contacto de A',
      await ctx.call(coord, 'DELETE', `/api/emergency-contacts/${aContact.id}`),
      A.needles,
    );
    expect((await contactsOf(A)).map((contact) => contact.id)).toEqual([aContact.id]);
  });

  it('la lectura legítima sí queda registrada en el centro de quien la hace y sin datos del contacto', async () => {
    const coord = A.users.coordinacion;
    const before = await readsBy(coord.id);
    await contactsOf(A);
    expect(await readsBy(coord.id)).toBe(before + 1);
    const rows = await ctx.sql<{ center_id: string; detail: unknown }[]>`
      select center_id, detail from audit_log
      where action = 'emergency_contact.read' and actor_id = ${coord.id}`;
    expect(rows.every((row) => row.center_id === A.id)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('3201112233');
  });

  it('escalada: ningún otro rol de A alcanza contactos, ni los de A ni los de B', async () => {
    for (const role of ['auxiliar', 'instructor', 'aprendiz', 'vocero', 'cafeteria', 'porteria'] as const) {
      for (const learner of [A.learnerId, B.learnerId]) {
        expectDenied(
          `${role} de A lee contactos del aprendiz ${learner}`,
          await ctx.call(A.users[role], 'GET', `/api/learners/${learner}/emergency-contacts`),
          needles,
          [403],
        );
      }
    }
  });

  it('el superadmin regional (sin centro) tampoco consulta contactos: 400 por falta de centro', async () => {
    const res = await ctx.call(
      ctx.regionalSuperadmin,
      'GET',
      `/api/learners/${B.learnerId}/emergency-contacts`,
    );
    expectDenied('superadmin regional', res, needles, [400, 403]);
  });
});
