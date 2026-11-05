import 'reflect-metadata';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { users } from '../db/schema';
import {
  bearer,
  createTwoCenters,
  expectDenied,
  expectNoLeak,
  findLeaks,
  TEST_PASSWORD,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

/** Lo que una cuenta debe conservar mientras otro centro intenta tocarla. */
interface AccountState {
  email: string;
  document: string;
  name: string;
  role: string;
  status: string;
  centerId: string | null;
}

/**
 * SEG-15 / L12: usuarios (M4) entre DOS centros. `users` NO tiene RLS: que el coordinador de A
 * no liste, lea, modifique, desactive ni cree cuentas de B lo decide solo `UsersService`, así que
 * cada caso se contrasta con la fila real de la base y no solo con la respuesta HTTP.
 *
 * El superadmin es regional por diseño (ADR-0019): puede listar y administrar cuentas de
 * cualquier centro. Aquí aparece solo como CONTROL (prueba que las «agujas» de B se detectan) y
 * nunca como atacante.
 */
describe('Aislamiento entre centros: usuarios M4', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  /** Cadenas que no deben aparecer jamás en una respuesta dirigida a A (ids, correos, documentos, nombres de B). */
  let needles: string[];
  /** Lo mismo, de A, para las respuestas dirigidas a B. */
  let needlesOfA: string[];

  const ids = (body: unknown): string[] => (body as { id: string }[]).map((row) => row.id);
  const idsOf = (center: TestCenter): string[] => Object.values(center.users).map((user) => user.id);
  const namesOf = (center: TestCenter): string[] => Object.values(center.users).map((user) => user.name);

  /** Estado real de las cuentas de un centro en la base (`users` tiene RLS: se lee con el rol de aplicación y contexto de centro). */
  async function accountsOf(center: TestCenter): Promise<Record<string, AccountState>> {
    const rows = await ctx.db.select().from(users).where(inArray(users.id, idsOf(center)));
    return Object.fromEntries(
      rows.map((row) => [
        row.id,
        {
          email: row.email,
          document: row.document,
          name: row.name,
          role: row.role,
          status: row.status,
          centerId: row.centerId,
        },
      ]),
    );
  }

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'iso-users' });
    ({ A, B } = ctx);
    // Los nombres de las cuentas no vienen en `needles`: aquí sí importan.
    needles = [...B.needles, ...namesOf(B)];
    needlesOfA = [...A.needles, ...namesOf(A)];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  // Va primero a propósito: compara contra el conjunto EXACTO de cuentas, y los casos siguientes
  // crean cuentas nuevas en A.
  it('cada coordinador lista solo las cuentas de su centro; el superadmin regional lista todas (control)', async () => {
    const own = await ctx.call(A.users.coordinacion, 'GET', '/api/users');
    expectNoLeak('usuarios de A', own, needles);
    expect(ids(own.json()).sort()).toEqual(idsOf(A).sort());
    expect((own.json() as { centerId: string }[]).every((row) => row.centerId === A.id)).toBe(true);

    const other = await ctx.call(B.users.coordinacion, 'GET', '/api/users');
    expectNoLeak('usuarios de B', other, needlesOfA);
    expect(ids(other.json()).sort()).toEqual(idsOf(B).sort());

    // Control: con el alcance regional las cuentas de B SÍ se ven, así que las agujas detectan fugas.
    for (const admin of [ctx.regionalSuperadmin, A.users.superadmin]) {
      const all = await ctx.call(admin, 'GET', '/api/users');
      expect(all.statusCode, all.body).toBe(200);
      expect(ids(all.json())).toEqual(expect.arrayContaining([...idsOf(A), ...idsOf(B)]));
      expect(findLeaks(all.body, needles).length).toBeGreaterThan(0);
      // Ni siquiera con alcance regional salen la clave ni el secreto del segundo factor.
      expect(all.body).not.toContain('$argon2');
      expect(all.body).not.toMatch(/passwordHash|totpSecret/);
    }
  });

  it('buscar por documento o correo, o forzar el centro (consulta o cabecera), no hace aparecer cuentas de B', async () => {
    const coord = A.users.coordinacion;
    const target = B.users.aprendiz;
    const plain = ids((await ctx.call(coord, 'GET', '/api/users')).json()).sort();

    // Hoy el listado no define filtros y los ignora. Si algún día se agrega una búsqueda, la
    // propiedad que se exige es que lo devuelto sea siempre un subconjunto de las cuentas de A.
    for (const query of [
      `document=${target.document}`,
      `email=${encodeURIComponent(target.email)}`,
      `search=${encodeURIComponent(target.email)}`,
      `q=${target.document}`,
      `name=${encodeURIComponent(target.name)}`,
      `centerId=${B.id}`,
      `center_id=${B.id}`,
      `role=aprendiz&centerId=${B.id}`,
    ]) {
      const res = await ctx.call(coord, 'GET', `/api/users?${query}`);
      expectNoLeak(`GET /api/users?${query}`, res, needles);
      expect(ids(res.json()).filter((id) => !plain.includes(id)), query).toEqual([]);
    }

    // No hay suplantación de centro por cabecera (ADR-0019): el centro sale de la sesión.
    for (const header of ['x-center-id', 'x-centro-id', 'x-tenant-id']) {
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/api/users',
        headers: { ...bearer(coord.token), [header]: B.id },
      });
      expectNoLeak(`cabecera ${header}`, res, needles);
      expect(ids(res.json()).sort(), header).toEqual(plain);
    }
  });

  it('no hay forma de leer una cuenta de B por id: 404 (la ruta no existe) o 403, sin datos', async () => {
    // El 404 de una ruta inexistente repite la URL pedida, o sea el id que el propio cliente envió.
    const withoutEcho = (id: string): string[] => needles.filter((needle) => needle !== id);
    for (const target of Object.values(B.users)) {
      expectDenied(
        `coordinación de A lee la cuenta ${target.role} de B`,
        await ctx.call(A.users.coordinacion, 'GET', `/api/users/${target.id}`),
        withoutEcho(target.id),
        [403, 404],
      );
    }
    const target = B.users.coordinacion;
    for (const role of ['auxiliar', 'instructor', 'vocero', 'aprendiz', 'cafeteria', 'porteria'] as const) {
      expectDenied(
        `${role} de A lee la cuenta coordinacion de B`,
        await ctx.call(A.users[role], 'GET', `/api/users/${target.id}`),
        withoutEcho(target.id),
        [403, 404],
      );
    }
  });

  it('A no modifica, desactiva ni cambia el rol de las cuentas de B (403); todas siguen intactas y operativas', async () => {
    const coord = A.users.coordinacion;
    const before = await accountsOf(B);
    const attempts: [string, Record<string, unknown>][] = [
      ['desactivar', { status: 'inactivo' }],
      ['degradar', { role: 'aprendiz' }],
      ['ascender', { role: 'coordinacion' }],
      ['ascender a superadmin', { role: 'superadmin' }],
      ['renombrar', { name: 'Nombre secuestrado' }],
      ['adoptar (con el centerId de A en el cuerpo)', { centerId: A.id, name: 'Adoptada por A' }],
      ['todo a la vez', { name: 'Nombre secuestrado', role: 'vocero', status: 'inactivo' }],
    ];
    for (const target of Object.values(B.users)) {
      for (const [label, payload] of attempts) {
        expectDenied(
          `${label} a la cuenta ${target.role} de B`,
          await ctx.call(coord, 'PATCH', `/api/users/${target.id}`, payload),
          needles,
          [403],
        );
      }
    }

    expect(await accountsOf(B)).toEqual(before);
    // Una cuenta desactivada recibiría 401 en su siguiente petición: la sesión de todas sigue viva.
    for (const user of Object.values(B.users)) {
      const me = await ctx.call(user, 'GET', '/api/auth/me');
      expect(me.statusCode, `${user.role} de B`).toBe(200);
      expect(me.json()).toMatchObject({ id: user.id, role: user.role, centerId: B.id });
    }
  });

  it('A no da de alta cuentas en B: el centerId del cuerpo se ignora y la cuenta queda en A', async () => {
    const coord = A.users.coordinacion;
    const email = ctx.email('alta-cruzada');
    const document = ctx.document();
    const created = await ctx.call(coord, 'POST', '/api/users', {
      document,
      email,
      name: 'Alta con centro ajeno',
      password: TEST_PASSWORD,
      role: 'auxiliar',
      centerId: B.id,
    });
    expect(created.statusCode, created.body).toBe(201);
    expect(created.json()).toMatchObject({ email, document, centerId: A.id });
    const newId = created.json().id as string;
    const [row] = await ctx.db.select().from(users).where(eq(users.email, email));
    expect(row.centerId).toBe(A.id);

    // Para B la cuenta no existe: ni en su listado ni en sus filas.
    const listB = await ctx.call(B.users.coordinacion, 'GET', '/api/users');
    expect(findLeaks(listB.body, [newId, email, document])).toEqual([]);
    expect(ids(listB.json()).sort()).toEqual(idsOf(B).sort());
    expect(await ctx.db.select().from(users).where(eq(users.centerId, B.id))).toHaveLength(
      idsOf(B).length,
    );

    // Pedir además el rol superadmin para el centro de B: 403 y no se crea nada.
    const superEmail = ctx.email('alta-superadmin');
    const escalated = await ctx.call(coord, 'POST', '/api/users', {
      document: ctx.document(),
      email: superEmail,
      name: 'Superadmin cruzado',
      password: TEST_PASSWORD,
      role: 'superadmin',
      centerId: B.id,
    });
    expectDenied('alta de un superadmin en B', escalated, needles, [403]);
    expect(await ctx.db.select().from(users).where(eq(users.email, superEmail))).toEqual([]);
  });

  it('A no mueve cuentas a B editándolas: el centerId del cuerpo se descarta', async () => {
    const coord = A.users.coordinacion;
    const target = A.users.vocero;

    // `centerId` no es un campo editable: sin otro cambio no hay nada que aplicar.
    const only = await ctx.call(coord, 'PATCH', `/api/users/${target.id}`, { centerId: B.id });
    expect(only.statusCode, only.body).toBe(400);

    const renamed = await ctx.call(coord, 'PATCH', `/api/users/${target.id}`, {
      name: 'Vocero renombrado en A',
      centerId: B.id,
    });
    expect(renamed.statusCode, renamed.body).toBe(200);
    expect(renamed.json()).toMatchObject({ id: target.id, name: 'Vocero renombrado en A', centerId: A.id });
    const [row] = await ctx.db.select().from(users).where(eq(users.id, target.id));
    expect(row.centerId).toBe(A.id);
    const listB = await ctx.call(B.users.coordinacion, 'GET', '/api/users');
    expect(findLeaks(listB.body, [target.id, target.email, 'Vocero renombrado en A'])).toEqual([]);
  });

  it('un documento o correo que ya existe en B responde igual que uno repetido en A: 409 genérico, sin datos de B', async () => {
    const coord = A.users.coordinacion;
    const inB = B.users.aprendiz;
    const inA = A.users.aprendiz;
    const before = await accountsOf(B);
    const freshDocuments: string[] = [];
    const freshEmails: string[] = [];
    const attempt = async (email: string, document: string) => {
      const attemptNumber = freshDocuments.length + 1;
      freshEmails.push(email.toLowerCase());
      freshDocuments.push(document);
      return ctx.call(coord, 'POST', '/api/users', {
        document,
        email,
        name: `Duplicado ${attemptNumber}`,
        password: TEST_PASSWORD,
        role: 'aprendiz',
      });
    };

    // Referencia: el duplicado dentro del propio centro, que A puede verificar en su listado.
    const reference = await attempt(inA.email, ctx.document());
    expect(reference.statusCode, reference.body).toBe(409);
    expect(reference.json()).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: 'Ya existe un usuario con ese documento o correo',
    });

    const cases: [string, string, string][] = [
      ['correo de B', inB.email, ctx.document()],
      ['correo de B en mayúsculas', inB.email.toUpperCase(), ctx.document()],
      ['documento de B', ctx.email('dup-documento'), inB.document],
      ['correo y documento de B', inB.email, inB.document],
      ['correo de B y documento de A', inB.email, inA.document],
      ['correo de A y documento de B', inA.email, inB.document],
      ['documento de A (propio centro)', ctx.email('dup-propio'), inA.document],
    ];
    for (const [label, email, document] of cases) {
      const res = await attempt(email, document);
      // Mismo código, mismo mensaje y mismo cuerpo que el duplicado propio: no delata dónde está ni de quién es.
      expect(res.statusCode, label).toBe(409);
      expect(res.json(), label).toEqual(reference.json());
      expect(findLeaks(res.body, needles), `${label}: el cuerpo trae datos de B`).toEqual([]);
    }

    // Nada se creó y la cuenta de B no se tocó (el INSERT fallido no pisa la fila existente).
    expect(await accountsOf(B)).toEqual(before);
    const created = await ctx.db
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.document, freshDocuments));
    expect(created.filter((row) => !idsOf(A).includes(row.id) && !idsOf(B).includes(row.id))).toEqual([]);
    const byEmail = await ctx.db.select({ id: users.id }).from(users).where(inArray(users.email, freshEmails));
    expect(byEmail.map((row) => row.id).sort()).toEqual([inA.id, inB.id].sort());
  });

  it('escalada: auxiliar, instructor, vocero, aprendiz, cafetería y portería de A no listan, crean ni modifican cuentas', async () => {
    const beforeB = await accountsOf(B);
    const beforeA = await accountsOf(A);
    for (const role of ['auxiliar', 'instructor', 'vocero', 'aprendiz', 'cafeteria', 'porteria'] as const) {
      const actor = A.users[role];
      expectDenied(`${role} de A lista cuentas`, await ctx.call(actor, 'GET', '/api/users'), needles, [403]);
      expectDenied(
        `${role} de A crea una cuenta en B`,
        await ctx.call(actor, 'POST', '/api/users', {
          document: ctx.document(),
          email: ctx.email(`escalada-${role}`),
          name: 'Escalada',
          password: TEST_PASSWORD,
          role: 'aprendiz',
          centerId: B.id,
        }),
        needles,
        [403],
      );
      expectDenied(
        `${role} de A desactiva a la coordinación de B`,
        await ctx.call(actor, 'PATCH', `/api/users/${B.users.coordinacion.id}`, { status: 'inactivo' }),
        needles,
        [403],
      );
      expectDenied(
        `${role} de A se da el rol superadmin`,
        await ctx.call(actor, 'PATCH', `/api/users/${actor.id}`, { role: 'superadmin' }),
        needles,
        [403],
      );
    }
    expect(await accountsOf(B)).toEqual(beforeB);
    expect(await accountsOf(A)).toEqual(beforeA);
  });

  it('sentido inverso: la coordinación de B no alcanza las cuentas de A', async () => {
    const coord = B.users.coordinacion;
    const before = await accountsOf(A);
    for (const target of Object.values(A.users)) {
      expectDenied(
        `B desactiva la cuenta ${target.role} de A`,
        await ctx.call(coord, 'PATCH', `/api/users/${target.id}`, { status: 'inactivo' }),
        needlesOfA,
        [403],
      );
    }
    const list = await ctx.call(coord, 'GET', '/api/users');
    expectNoLeak('usuarios de B', list, needlesOfA);
    expect(ids(list.json()).sort()).toEqual(idsOf(B).sort());
    expect(await accountsOf(A)).toEqual(before);
  });
});
