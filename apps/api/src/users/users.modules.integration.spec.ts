import 'reflect-metadata';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { users } from '../db/schema';
import { createTwoCenters, TEST_PASSWORD, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import { setModule } from '../test-utils/module-gate';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const SNACKS = 'Servicio de alimentación (refrigerios)';

/**
 * ADR-0019, regla 7: `cafeteria` solo se asigna en centros con `snacks` activo y `porteria` con
 * `snacks` o `equipment`. La regla se aplica al ASIGNAR (alta o cambio de rol); apagar el módulo
 * después no retira roles ya asignados. `equipment` aún no existe, así que aquí `porteria` se ejerce
 * con `snacks`; la combinación con `equipment` está en `users.service.spec.ts`.
 */
describe('Roles ligados a módulos: cafeteria (snacks) y porteria (snacks o equipment)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let counter = 0;

  const newUser = (role: string, extra: Record<string, unknown> = {}) => {
    counter += 1;
    return {
      document: ctx.document(),
      email: ctx.email(`rol-${counter}`),
      name: `Persona ${counter}`,
      password: TEST_PASSWORD,
      role,
      ...extra,
    };
  };

  const create = (actor: Parameters<TwoCenters['call']>[0], role: string, extra: Record<string, unknown> = {}) =>
    ctx.call(actor, 'POST', '/api/users', newUser(role, extra));

  const roleOf = async (id: string): Promise<string> => {
    const [row] = await ctx.db.select({ role: users.role }).from(users).where(eq(users.id, id));
    return row.role;
  };

  const usersWithEmail = (email: string) =>
    ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email));

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'mod-roles' });
    ({ A, B } = ctx);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('con snacks inactivo (el valor por defecto) NO se puede crear un usuario cafeteria: 409 claro y nada queda creado', async () => {
    const payload = newUser('cafeteria');
    const res = await ctx.call(A.users.coordinacion, 'POST', '/api/users', payload);
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json()).toStrictEqual({
      statusCode: 409,
      code: 'ROLE_REQUIRES_MODULE',
      role: 'cafeteria',
      modules: ['snacks'],
      message: `No se puede asignar el rol «cafeteria» porque el módulo «${SNACKS}» no está activo en este centro. Actívalo primero en «Centros».`,
    });
    expect(await usersWithEmail(payload.email)).toEqual([]);
  });

  it('con snacks inactivo tampoco se crea porteria (sin snacks ni equipment): el mensaje nombra los dos módulos', async () => {
    const res = await create(A.users.coordinacion, 'porteria');
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json()).toMatchObject({
      code: 'ROLE_REQUIRES_MODULE',
      role: 'porteria',
      modules: ['snacks', 'equipment'],
      message:
        `No se puede asignar el rol «porteria» porque ninguno de los módulos que lo usan está activo en este centro (` +
        `«${SNACKS}» o «Control de equipos portátiles (portería)»). Actívalo primero en «Centros».`,
    });
  });

  it('el superadmin tampoco puede saltarse la regla al crear en un centro con el módulo apagado', async () => {
    const res = await create(ctx.regionalSuperadmin, 'cafeteria', { centerId: B.id });
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().code).toBe('ROLE_REQUIRES_MODULE');
  });

  it('los demás roles no dependen de ningún módulo: se crean con todo apagado', async () => {
    for (const role of ['auxiliar', 'instructor', 'vocero', 'aprendiz'] as const) {
      const res = await create(A.users.coordinacion, role);
      expect(res.statusCode, `${role}: ${res.body}`).toBe(201);
    }
  });

  it('cambiar el rol de alguien a cafeteria o porteria con el módulo apagado: 409 y el rol no cambia', async () => {
    const target = (await create(A.users.coordinacion, 'auxiliar')).json() as { id: string };
    for (const role of ['cafeteria', 'porteria']) {
      const res = await ctx.call(A.users.coordinacion, 'PATCH', `/api/users/${target.id}`, { role });
      expect(res.statusCode, `${role}: ${res.body}`).toBe(409);
      expect(res.json()).toMatchObject({ code: 'ROLE_REQUIRES_MODULE', role });
      expect(await roleOf(target.id)).toBe('auxiliar');
    }
  });

  it('activar snacks SOLO en A habilita cafeteria y porteria en A (alta y cambio de rol); B sigue bloqueado', async () => {
    await setModule(ctx, A.id, 'snacks', true);

    const kitchen = await create(A.users.coordinacion, 'cafeteria');
    expect(kitchen.statusCode, kitchen.body).toBe(201);
    expect(kitchen.json().role).toBe('cafeteria');
    const gate = await create(A.users.coordinacion, 'porteria');
    expect(gate.statusCode, gate.body).toBe(201);

    const target = (await create(A.users.coordinacion, 'auxiliar')).json() as { id: string };
    const changed = await ctx.call(A.users.coordinacion, 'PATCH', `/api/users/${target.id}`, { role: 'porteria' });
    expect(changed.statusCode, changed.body).toBe(200);
    expect(await roleOf(target.id)).toBe('porteria');

    // B conserva el valor por defecto (snacks inactivo): el estado es por centro.
    const inB = await create(B.users.coordinacion, 'cafeteria');
    expect(inB.statusCode, inB.body).toBe(409);
    const inBBySuperadmin = await create(ctx.regionalSuperadmin, 'porteria', { centerId: B.id });
    expect(inBBySuperadmin.statusCode, inBBySuperadmin.body).toBe(409);
  });

  it('apagar snacks NO retira los roles ya asignados: la cuenta sigue entrando, se puede editar y conserva el rol', async () => {
    const kitchen = (await create(A.users.coordinacion, 'cafeteria')).json() as { id: string; email: string };
    await setModule(ctx, A.id, 'snacks', false);

    expect(await roleOf(kitchen.id)).toBe('cafeteria');
    const token = await ctx.signToken({ id: kitchen.id, role: 'cafeteria', centerId: A.id });
    const me = await ctx.call(token, 'GET', '/api/auth/me');
    expect(me.statusCode, me.body).toBe(200);
    expect(me.json().role).toBe('cafeteria');

    // Editar nombre o estado, o «cambiar» al rol que ya tiene, no es asignar un rol nuevo.
    const renamed = await ctx.call(A.users.coordinacion, 'PATCH', `/api/users/${kitchen.id}`, { name: 'Nombre nuevo' });
    expect(renamed.statusCode, renamed.body).toBe(200);
    const disabled = await ctx.call(A.users.coordinacion, 'PATCH', `/api/users/${kitchen.id}`, { status: 'inactivo' });
    expect(disabled.statusCode, disabled.body).toBe(200);
    const enabled = await ctx.call(A.users.coordinacion, 'PATCH', `/api/users/${kitchen.id}`, { status: 'activo', role: 'cafeteria' });
    expect(enabled.statusCode, enabled.body).toBe(200);
    expect(await roleOf(kitchen.id)).toBe('cafeteria');

    // Asignar OTRO rol dependiente sí es una asignación nueva y se bloquea; salir del rol, nunca.
    const toGate = await ctx.call(A.users.coordinacion, 'PATCH', `/api/users/${kitchen.id}`, { role: 'porteria' });
    expect(toGate.statusCode, toGate.body).toBe(409);
    const leaving = await ctx.call(A.users.coordinacion, 'PATCH', `/api/users/${kitchen.id}`, { role: 'auxiliar' });
    expect(leaving.statusCode, leaving.body).toBe(200);
    expect(await roleOf(kitchen.id)).toBe('auxiliar');
    // Y ya no se puede volver a cafeteria hasta reactivar el módulo.
    const back = await ctx.call(A.users.coordinacion, 'PATCH', `/api/users/${kitchen.id}`, { role: 'cafeteria' });
    expect(back.statusCode, back.body).toBe(409);
  });

  it('al reactivar snacks vuelve a poder asignarse', async () => {
    await setModule(ctx, A.id, 'snacks', true);
    const res = await create(A.users.coordinacion, 'cafeteria');
    expect(res.statusCode, res.body).toBe(201);
  });

  it('una cuenta sin centro (superadmin regional) no puede recibir un rol ligado a un módulo', async () => {
    const res = await ctx.call(A.users.superadmin, 'PATCH', `/api/users/${ctx.regionalSuperadmin.id}`, { role: 'cafeteria' });
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().message).toContain('la cuenta no pertenece a ningún centro');
    expect(await roleOf(ctx.regionalSuperadmin.id)).toBe('superadmin');
  });

  it('sin centro indicado el alta sigue fallando como antes (400), antes de mirar los módulos', async () => {
    const res = await create(ctx.regionalSuperadmin, 'cafeteria');
    expect(res.statusCode, res.body).toBe(400);
    expect(res.json().message).toBe('Indica el centro del usuario');
  });
});
