import 'reflect-metadata';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { emergencyContacts } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import {
  expectForbiddenWithoutModuleState,
  expectModuleDisabled,
  setModule,
} from '../test-utils/module-gate';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const KEY = 'emergency_contacts' as const;

interface Contact {
  id: string;
  learnerId: string;
  name: string;
  relationship: string;
  phone: string;
}

/**
 * ADR-0019 / regla de oro 6: contactos de emergencia (M10, `emergency_contacts`) con DOS centros.
 * Solo los cuatro endpoints de contactos llevan la compuerta; el resto del directorio (M9) es
 * núcleo y debe seguir disponible aunque el módulo esté apagado.
 */
describe('Compuerta de módulo: contactos de emergencia M10 (emergency_contacts)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let aContact: Contact;
  let bContact: Contact;

  const SECRET_PHONE = '3105550001';

  async function createContact(center: TestCenter, name: string, phone: string): Promise<Contact> {
    const coord = center.users.coordinacion;
    const consent = await ctx.call(coord, 'POST', `/api/learners/${center.learnerId}/consents`, {
      policyVersion: 'aviso-privacidad-v1',
    });
    expect(consent.statusCode, consent.body).toBe(201);
    const created = await ctx.call(coord, 'POST', `/api/learners/${center.learnerId}/emergency-contacts`, {
      name,
      relationship: 'Madre',
      phone,
    });
    expect(created.statusCode, created.body).toBe(201);
    return created.json() as Contact;
  }

  const contactsOf = async (center: TestCenter): Promise<Contact[]> => {
    const res = await ctx.call(center.users.coordinacion, 'GET', `/api/learners/${center.learnerId}/emergency-contacts`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as Contact[];
  };

  /** Lecturas registradas en la bitácora por un actor (cada lectura legítima deja una). */
  const readsBy = async (actorId: string): Promise<number> => {
    const [{ n }] = await ctx.sql<{ n: number }[]>`
      select count(*)::int as n from audit_log
      where action = 'emergency_contact.read' and actor_id = ${actorId}`;
    return n;
  };

  /** Filas de `emergency_contacts` del centro (la tabla tiene RLS: se cuenta con su contexto). */
  const rowsIn = (center: TestCenter) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(emergencyContacts))[0].n);

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'mod-emergency' });
    ({ A, B } = ctx);
    aContact = await createContact(A, 'Contacto de A', '3201112233');
    bContact = await createContact(B, 'Contacto de B', SECRET_PHONE);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('está activo por defecto en los dos centros', async () => {
    expect((await contactsOf(A)).map((contact) => contact.id)).toEqual([aContact.id]);
    expect((await contactsOf(B)).map((contact) => contact.id)).toEqual([bContact.id]);
  });

  it('apagado en A: sus cuatro rutas responden 403 MODULE_DISABLED exacto, también al superadmin del centro', async () => {
    await setModule(ctx, A.id, KEY, false);
    const readsBefore = await readsBy(A.users.coordinacion.id);
    const routes = [
      ['POST', `/api/learners/${A.learnerId}/emergency-contacts`, { name: 'Nuevo', relationship: 'Tío', phone: '3000000000' }],
      ['GET', `/api/learners/${A.learnerId}/emergency-contacts`, undefined],
      ['PATCH', `/api/emergency-contacts/${aContact.id}`, { name: 'Cambiado' }],
      ['DELETE', `/api/emergency-contacts/${aContact.id}`, undefined],
    ] as const;
    for (const actor of [A.users.coordinacion, A.users.superadmin]) {
      for (const [method, url, payload] of routes) {
        expectModuleDisabled(`${actor.role}: ${method} ${url}`, await ctx.call(actor, method, url, payload), KEY);
      }
    }
    // La lectura rechazada no deja registro de acceso: el guard corta antes de llegar al servicio.
    expect(await readsBy(A.users.coordinacion.id)).toBe(readsBefore);
  });

  it('el módulo es solo de contactos: el resto del directorio (núcleo) sigue disponible en A', async () => {
    const coord = A.users.coordinacion;
    for (const url of ['/api/learners', '/api/groups', '/api/programs']) {
      const res = await ctx.call(coord, 'GET', url);
      expect(res.statusCode, `${url}: ${res.body.slice(0, 120)}`).toBe(200);
    }
    const consent = await ctx.call(coord, 'POST', `/api/learners/${A.learnerId}/consents`, { policyVersion: 'aviso-privacidad-v1' });
    expect(consent.statusCode, consent.body).toBe(201);
  });

  it('sigue funcionando en B (el estado es por centro) y los datos de B no se tocan', async () => {
    const coordB = B.users.coordinacion;
    expect((await contactsOf(B)).map((contact) => contact.id)).toEqual([bContact.id]);
    const created = await ctx.call(coordB, 'POST', `/api/learners/${B.learnerId}/emergency-contacts`, {
      name: 'Otro contacto de B',
      relationship: 'Padre',
      phone: '3205559999',
    });
    expect(created.statusCode, created.body).toBe(201);
    const edited = await ctx.call(coordB, 'PATCH', `/api/emergency-contacts/${created.json().id}`, { name: 'Editado en B' });
    expect(edited.statusCode, edited.body).toBe(200);
    expect((await ctx.call(coordB, 'DELETE', `/api/emergency-contacts/${created.json().id}`)).statusCode).toBe(200);
    expect((await contactsOf(B)).map((contact) => contact.id)).toEqual([bContact.id]);
  });

  it('los datos de A se conservan mientras está apagado y lo rechazado no crea ni borra nada', async () => {
    const before = await rowsIn(A);
    expect(before).toBe(1);
    await ctx.call(A.users.coordinacion, 'POST', `/api/learners/${A.learnerId}/emergency-contacts`, {
      name: 'No debe crearse',
      relationship: 'Tío',
      phone: '3000000001',
    });
    await ctx.call(A.users.coordinacion, 'DELETE', `/api/emergency-contacts/${aContact.id}`);
    expect(await rowsIn(A)).toBe(before);
  });

  it('reactivarlo en A devuelve los mismos contactos, intactos, y permite operar de nuevo', async () => {
    await setModule(ctx, A.id, KEY, true);
    const contacts = await contactsOf(A);
    expect(contacts).toEqual([expect.objectContaining({ id: aContact.id, name: 'Contacto de A', phone: '3201112233' })]);
    const edited = await ctx.call(A.users.coordinacion, 'PATCH', `/api/emergency-contacts/${aContact.id}`, { name: 'Contacto de A (editado)' });
    expect(edited.statusCode, edited.body).toBe(200);
    expect((await contactsOf(A))[0].name).toBe('Contacto de A (editado)');
  });

  it('un rol sin permiso recibe el 403 de siempre SIN MODULE_DISABLED, con el módulo activo y con el módulo apagado', async () => {
    const unauthorized = ['auxiliar', 'instructor', 'aprendiz', 'vocero', 'cafeteria', 'porteria'] as const;
    const url = `/api/learners/${A.learnerId}/emergency-contacts`;
    for (const state of ['activo', 'apagado'] as const) {
      if (state === 'apagado') {
        await setModule(ctx, A.id, KEY, false);
      }
      for (const role of unauthorized) {
        expectForbiddenWithoutModuleState(`${role} con el módulo ${state}: GET`, await ctx.call(A.users[role], 'GET', url), KEY);
        expectForbiddenWithoutModuleState(
          `${role} con el módulo ${state}: DELETE`,
          await ctx.call(A.users[role], 'DELETE', `/api/emergency-contacts/${aContact.id}`),
          KEY,
        );
      }
      // Sin sesión: 401, nunca el estado del módulo.
      const anonymous = await ctx.call(null, 'GET', url);
      expect(anonymous.statusCode).toBe(401);
      expect(anonymous.body).not.toContain('MODULE_DISABLED');
    }
    await setModule(ctx, A.id, KEY, true);
  });
});
