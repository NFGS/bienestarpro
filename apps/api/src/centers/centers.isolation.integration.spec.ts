import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { and, eq, inArray, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditLog, centers, users } from '../db/schema';
import {
  bearer,
  createTwoCenters,
  expectDenied,
  expectNoLeak,
  findLeaks,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

/** Roles de un centro que no administran centros (ni los de otros ni el propio). */
const NON_ADMIN_ROLES = ['auxiliar', 'instructor', 'vocero', 'aprendiz', 'cafeteria', 'porteria'] as const;

/**
 * SEG-15 / L12: centros (RF-03) entre DOS centros. `centers` NO tiene RLS: quién lista, crea o
 * edita centros lo deciden `CentersService` y los roles del controlador. Solo el superadmin
 * (regional por diseño, ADR-0019) administra centros; la coordinación solo ve el suyo.
 *
 * `centers` también tiene el código corto único `code` (ADR-0019 §2.3, migración 0023): la
 * coordinación solo ve el suyo, ningún rol que no sea superadmin lo cambia, un código repetido
 * responde 409 sin tocar nada, el formato se valida en la API y en la base, y cambiar el código
 * de B tampoco afecta a A.
 */
describe('Aislamiento entre centros: centros M4', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  /** Cadenas de B (ids, nombre, cuentas) que no deben aparecer en respuestas dirigidas a A. */
  let needles: string[];
  let needlesOfA: string[];

  const ids = (res: { json(): unknown }): string[] => (res.json() as { id: string }[]).map((row) => row.id);
  const rowsIn = (centerIds: string[]) =>
    ctx.db.select().from(centers).where(inArray(centers.id, centerIds));
  const listAs = (actor: Parameters<TwoCenters['call']>[0]) => ctx.call(actor, 'GET', '/api/centers');

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'iso-centers' });
    ({ A, B } = ctx);
    needles = [...B.needles, ...Object.values(B.users).map((user) => user.name)];
    needlesOfA = [...A.needles, ...Object.values(A.users).map((user) => user.name)];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('cada coordinación lista solo su propio centro; el superadmin, todos (control)', async () => {
    const own = await listAs(A.users.coordinacion);
    expectNoLeak('centros vistos por A', own, needles);
    expect(own.json()).toEqual([expect.objectContaining({ id: A.id, name: A.name })]);

    const other = await listAs(B.users.coordinacion);
    expectNoLeak('centros vistos por B', other, needlesOfA);
    expect(other.json()).toEqual([expect.objectContaining({ id: B.id, name: B.name })]);

    // Control: con alcance regional el centro de B SÍ aparece, así que las agujas detectan fugas.
    for (const admin of [ctx.regionalSuperadmin, A.users.superadmin]) {
      const all = await listAs(admin);
      expect(all.statusCode, all.body).toBe(200);
      expect(ids(all)).toEqual(expect.arrayContaining([A.id, B.id]));
      expect(findLeaks(all.body, [B.id, B.name])).toEqual([B.id, B.name]);
    }
  });

  it('forzar otro centro por consulta o cabecera no amplía el listado de la coordinación', async () => {
    const coord = A.users.coordinacion;
    for (const query of [
      `id=${B.id}`,
      `centerId=${B.id}`,
      `center_id=${B.id}`,
      `name=${encodeURIComponent(B.name)}`,
      `search=${encodeURIComponent('Aislamiento')}`,
      `region=${encodeURIComponent('Quindío')}`,
    ]) {
      const res = await ctx.call(coord, 'GET', `/api/centers?${query}`);
      expectNoLeak(`GET /api/centers?${query}`, res, needles);
      // Hoy el listado ignora los parámetros; si se agrega un filtro, lo devuelto sigue siendo solo A.
      expect(ids(res).filter((id) => id !== A.id), query).toEqual([]);
    }
    for (const header of ['x-center-id', 'x-centro-id', 'x-tenant-id']) {
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/api/centers',
        headers: { ...bearer(coord.token), [header]: B.id },
      });
      expectNoLeak(`cabecera ${header}`, res, needles);
      expect(ids(res), header).toEqual([A.id]);
    }
  });

  it('los roles de A que no administran listan 403 en lugar de centros', async () => {
    for (const role of NON_ADMIN_ROLES) {
      expectDenied(`${role} de A lista centros`, await listAs(A.users[role]), needles, [403]);
    }
  });

  it('un no-superadmin sin centro asignado no recibe ningún centro (lista vacía, no la de todos)', async () => {
    // Cuenta mal configurada: `users` no exige centro. El correo lleva la etiqueta para que la limpieza la encuentre.
    const [orphan] = await ctx.db
      .insert(users)
      .values({
        centerId: null,
        document: ctx.document(),
        email: ctx.email('sin-centro'),
        name: 'Coordinación sin centro [iso-centers]',
        passwordHash: 'sin-clave-valida',
        role: 'coordinacion',
      })
      .returning();
    const res = await listAs(await ctx.signToken(orphan));
    // A diferencia de usuarios y auditoría (403), aquí el servicio responde vacío: tampoco filtra nada.
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual([]);
    expect(findLeaks(res.body, [...needles, ...needlesOfA])).toEqual([]);
  });

  it('solo el superadmin crea centros: la coordinación de A recibe 403 y no se crea nada; el superadmin sí puede (control)', async () => {
    // El nombre sigue el patrón de la limpieza: si la API dejara crearlo, no quedaría en la base.
    const intruder = 'Aislamiento [iso-centers] intruso';
    for (const role of ['coordinacion', ...NON_ADMIN_ROLES] as const) {
      expectDenied(
        `${role} de A crea un centro`,
        await ctx.call(A.users[role], 'POST', '/api/centers', { name: intruder, region: 'Otra región', code: 'HACK1' }),
        needles,
        [403],
      );
    }
    expect(await ctx.db.select().from(centers).where(like(centers.name, `${intruder}%`))).toEqual([]);

    const created = await ctx.call(ctx.regionalSuperadmin, 'POST', '/api/centers', {
      name: 'Aislamiento [iso-centers] C legítimo',
    });
    expect(created.statusCode, created.body).toBe(201);
    const newId = created.json().id as string;
    expect(ids(await listAs(ctx.regionalSuperadmin))).toContain(newId);
    // El centro nuevo no aparece para A ni para B: cada coordinación sigue viendo solo el suyo.
    for (const center of [A, B]) {
      const list = await listAs(center.users.coordinacion);
      expect(ids(list)).toEqual([center.id]);
      expect(findLeaks(list.body, [newId, 'C legítimo'])).toEqual([]);
    }
  });

  it('solo el superadmin edita centros: ningún rol de A, coordinación incluida, toca el centro de B ni el suyo', async () => {
    const before = await rowsIn([A.id, B.id]);
    expect(before).toHaveLength(2);
    const attack = { name: 'Centro secuestrado', region: 'Otra región', code: 'HACK2' };

    for (const role of ['coordinacion', ...NON_ADMIN_ROLES] as const) {
      for (const target of [B, A]) {
        expectDenied(
          `${role} de A edita el centro ${target.key}`,
          await ctx.call(A.users[role], 'PATCH', `/api/centers/${target.id}`, attack),
          needles,
          [403],
        );
      }
    }
    expect((await ctx.call(null, 'PATCH', `/api/centers/${B.id}`, attack)).statusCode).toBe(401);

    expect(await rowsIn([A.id, B.id])).toEqual(before);
    const seenByB = await listAs(B.users.coordinacion);
    expect(seenByB.json()).toEqual([expect.objectContaining({ id: B.id, name: B.name })]);
  });

  it('no hay lectura, reemplazo ni borrado de un centro de B por id para quien no es superadmin', async () => {
    // Una ruta inexistente responde 404 repitiendo la URL pedida, o sea el id que el cliente envió.
    const withoutEcho = needles.filter((needle) => needle !== B.id);
    for (const role of ['coordinacion', ...NON_ADMIN_ROLES] as const) {
      for (const [method, payload] of [
        ['GET', undefined],
        ['PUT', { name: 'Reemplazo' }],
        ['DELETE', undefined],
      ] as const) {
        expectDenied(
          `${role} de A: ${method} /api/centers/<B>`,
          await ctx.call(A.users[role], method, `/api/centers/${B.id}`, payload),
          withoutEcho,
          [403, 404],
        );
      }
    }
    expect(await rowsIn([B.id])).toEqual([expect.objectContaining({ id: B.id, name: B.name })]);
  });

  describe('código corto (code, ADR-0019)', () => {
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    const codeA = `ISOA${suffix}`;
    const codeB = `ISOB${suffix}`;
    const editAs = (actor: Parameters<TwoCenters['call']>[0], centerId: string, payload: unknown) =>
      ctx.call(actor, 'PATCH', `/api/centers/${centerId}`, payload);
    const codeOf = async (centerId: string): Promise<string | null> => (await rowsIn([centerId]))[0]?.code ?? null;
    const centersNamed = (name: string) => ctx.db.select().from(centers).where(like(centers.name, `${name}%`));

    it('el superadmin asigna un código a cada centro; cada coordinación ve solo el suyo', async () => {
      const a = await editAs(ctx.regionalSuperadmin, A.id, { code: codeA });
      const b = await editAs(ctx.regionalSuperadmin, B.id, { code: codeB });
      expect(a.statusCode, a.body).toBe(200);
      expect(b.statusCode, b.body).toBe(200);
      expect(a.json()).toMatchObject({ id: A.id, code: codeA });
      expect(b.json()).toMatchObject({ id: B.id, code: codeB });

      const seenByA = await listAs(A.users.coordinacion);
      expectNoLeak('centros vistos por A', seenByA, [codeB, ...needles]);
      expect(seenByA.json()).toEqual([expect.objectContaining({ id: A.id, code: codeA })]);
      const seenByB = await listAs(B.users.coordinacion);
      expectNoLeak('centros vistos por B', seenByB, [codeA, ...needlesOfA]);
      expect(seenByB.json()).toEqual([expect.objectContaining({ id: B.id, code: codeB })]);

      // Control: con alcance regional los dos códigos aparecen, así que la aguja detecta fugas.
      const all = await listAs(ctx.regionalSuperadmin);
      expect(findLeaks(all.body, [codeA, codeB])).toEqual([codeA, codeB]);
      expect(await codeOf(A.id)).toBe(codeA);
      expect(await codeOf(B.id)).toBe(codeB);
    });

    it('un código repetido responde 409 al editar o al crear, y no cambia ni crea nada', async () => {
      const edit = await editAs(ctx.regionalSuperadmin, B.id, { code: codeA });
      expect(edit.statusCode, edit.body).toBe(409);
      expect(edit.json().message).toContain(codeA);
      expect(findLeaks(edit.body, [...needles.filter((needle) => needle !== codeA), codeB])).toEqual([]);
      expect(await codeOf(B.id)).toBe(codeB);
      expect(await codeOf(A.id)).toBe(codeA);

      const name = 'Aislamiento [iso-centers] duplicado';
      const create = await ctx.call(ctx.regionalSuperadmin, 'POST', '/api/centers', { name, code: codeA });
      expect(create.statusCode, create.body).toBe(409);
      expect(await centersNamed(name)).toEqual([]);

      // El mismo código en el mismo centro no es un duplicado.
      const same = await editAs(ctx.regionalSuperadmin, A.id, { code: codeA, region: 'Quindío' });
      expect(same.statusCode, same.body).toBe(200);
    });

    it('el código se normaliza (espacios y minúsculas) antes de comparar: no se puede esquivar la unicidad', async () => {
      const spaced = await editAs(ctx.regionalSuperadmin, B.id, { code: `  ${codeA.toLowerCase()}  ` });
      expect(spaced.statusCode, spaced.body).toBe(409);
      expect(await codeOf(B.id)).toBe(codeB);

      const name = 'Aislamiento [iso-centers] C con código';
      const lowerCode = `iso${suffix.toLowerCase()}c`;
      const created = await ctx.call(ctx.regionalSuperadmin, 'POST', '/api/centers', { name, code: ` ${lowerCode} ` });
      expect(created.statusCode, created.body).toBe(201);
      expect(created.json()).toMatchObject({ name, code: lowerCode.toUpperCase() });
      // El centro nuevo y su código no aparecen para A ni para B.
      for (const center of [A, B]) {
        expect(findLeaks((await listAs(center.users.coordinacion)).body, [created.json().id, lowerCode.toUpperCase()])).toEqual([]);
      }
    });

    it.each([
      ['demasiado corto', 'A'],
      ['demasiado largo', 'ABCDEFGHIJKLM'],
      ['con guion', 'AB-CD'],
      ['con espacio interno', 'AB CD'],
      ['con guion bajo', 'AB_CD'],
      ['con letra fuera de A-Z', 'ÑANDU'],
      ['con punto', 'AB.CD'],
      ['vacío', ''],
      ['solo espacios', '   '],
      ['número', 1234],
      ['booleano', true],
      ['lista', ['AB']],
      ['objeto', { a: 1 }],
    ])('rechaza un código %s con 400 y no cambia nada', async (_caso, code) => {
      const edit = await editAs(ctx.regionalSuperadmin, B.id, { code });
      expect(edit.statusCode, edit.body).toBe(400);
      expect(await codeOf(B.id)).toBe(codeB);

      const name = 'Aislamiento [iso-centers] código inválido';
      const create = await ctx.call(ctx.regionalSuperadmin, 'POST', '/api/centers', { name, code });
      expect(create.statusCode, create.body).toBe(400);
      expect(await centersNamed(name)).toEqual([]);
    });

    it('null quita el código; omitirlo lo conserva; el otro centro no se entera', async () => {
      const kept = await editAs(ctx.regionalSuperadmin, B.id, { region: 'Quindío' });
      expect(kept.statusCode, kept.body).toBe(200);
      expect(kept.json().code).toBe(codeB);

      const cleared = await editAs(ctx.regionalSuperadmin, B.id, { code: null });
      expect(cleared.statusCode, cleared.body).toBe(200);
      expect(cleared.json().code).toBeNull();
      expect(await codeOf(B.id)).toBeNull();
      expect(await codeOf(A.id)).toBe(codeA);

      // Quitar el código libera el valor, y dos centros sin código conviven (NULL no es único).
      const reused = await editAs(ctx.regionalSuperadmin, A.id, { code: null });
      expect(reused.statusCode).toBe(200);
      expect(await editAs(ctx.regionalSuperadmin, B.id, { code: codeA })).toMatchObject({ statusCode: 200 });
      expect(await editAs(ctx.regionalSuperadmin, A.id, { code: codeB })).toMatchObject({ statusCode: 200 });
      // Se dejan A y B con sus códigos de siempre.
      expect(await editAs(ctx.regionalSuperadmin, B.id, { code: null })).toMatchObject({ statusCode: 200 });
      expect(await editAs(ctx.regionalSuperadmin, A.id, { code: codeA })).toMatchObject({ statusCode: 200 });
      expect(await editAs(ctx.regionalSuperadmin, B.id, { code: codeB })).toMatchObject({ statusCode: 200 });
    });

    it('la coordinación y los demás roles de A no cambian ni quitan el código de B ni el suyo (403)', async () => {
      for (const role of ['coordinacion', ...NON_ADMIN_ROLES] as const) {
        for (const target of [B, A]) {
          for (const code of ['HACK3', null]) {
            expectDenied(
              `${role} de A cambia el código del centro ${target.key}`,
              await editAs(A.users[role], target.id, { code }),
              needles,
              [403],
            );
          }
        }
      }
      expect(await codeOf(A.id)).toBe(codeA);
      expect(await codeOf(B.id)).toBe(codeB);
    });

    it('la base también protege el formato y la unicidad (aunque algo salte la API)', async () => {
      const failure = async (statement: Promise<unknown>) => {
        try {
          await statement;
        } catch (error) {
          return (error as { code?: string; constraint_name?: string });
        }
        return undefined;
      };
      const badFormat = await failure(ctx.sql`update centers set code = 'minusculas' where id = ${A.id}`);
      expect(badFormat).toMatchObject({ code: '23514', constraint_name: 'centers_code_format' });
      const tooLong = await failure(ctx.sql`update centers set code = 'ABCDEFGHIJKLM' where id = ${A.id}`);
      expect(tooLong).toMatchObject({ code: '23514' });
      const duplicate = await failure(ctx.sql`update centers set code = ${codeB} where id = ${A.id}`);
      expect(duplicate).toMatchObject({ code: '23505', constraint_name: 'centers_code_unique' });
      expect(await codeOf(A.id)).toBe(codeA);
    });
  });

  // Va al final a propósito: renombra a B, y desde ahí `B.name` deja de ser una aguja válida.
  it('el superadmin cambia nombre y región de B y A no se entera: el centro se resuelve por id, no por nombre', async () => {
    const [aBefore] = await rowsIn([A.id]);
    const coordA = A.users.coordinacion;
    const coordB = B.users.coordinacion;
    const newName = 'Aislamiento [iso-centers] B renombrado';
    // La bitácora de A ya tiene los cambios de código de los casos anteriores: lo que se comprueba
    // es que lo que se haga sobre B no agregue nada a la de A.
    const trailOfA = () => ctx.call(coordA, 'GET', '/api/audit?action=center.updated&limit=100');
    const auditRowsOfA = () =>
      ctx.db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.action, 'center.updated'), eq(auditLog.centerId, A.id)));
    const trailOfABefore = (await trailOfA()).json();
    const auditRowsOfABefore = await auditRowsOfA();
    expect(auditRowsOfABefore.length).toBeGreaterThan(0);

    try {
      // Homónimo de A: los nombres no son únicos y aun así cada coordinación sigue viendo solo su centro.
      const homonym = await ctx.call(ctx.regionalSuperadmin, 'PATCH', `/api/centers/${B.id}`, { name: A.name });
      expect(homonym.statusCode, homonym.body).toBe(200);
      expect(ids(await listAs(coordA))).toEqual([A.id]);
      expect(ids(await listAs(coordB))).toEqual([B.id]);

      const newCode = `ISOZ${randomBytes(3).toString('hex').toUpperCase()}`;
      const edit = await ctx.call(ctx.regionalSuperadmin, 'PATCH', `/api/centers/${B.id}`, {
        name: newName,
        region: 'Caldas',
        code: newCode,
      });
      expect(edit.statusCode, edit.body).toBe(200);
      expect(edit.json()).toMatchObject({ id: B.id, name: newName, region: 'Caldas', code: newCode });

      // A: ni el nombre ni la región ni el código ni la fila cambiaron, y su respuesta no menciona lo nuevo de B.
      const viewA = await listAs(coordA);
      expectNoLeak('centros vistos por A tras renombrar B', viewA, [B.id, newName, 'Caldas', newCode]);
      expect(viewA.json()).toEqual([
        expect.objectContaining({ id: A.id, name: A.name, region: aBefore.region, code: aBefore.code }),
      ]);
      expect(await rowsIn([A.id])).toEqual([aBefore]);
      // Los datos de cada centro siguen ligados a su id.
      const groupsA = await ctx.call(coordA, 'GET', '/api/groups');
      const groupsB = await ctx.call(coordB, 'GET', '/api/groups');
      expect(ids(groupsA)).toEqual([A.groupId]);
      expect(ids(groupsB)).toEqual([B.groupId]);

      // B sí ve el cambio.
      expect((await listAs(coordB)).json()).toEqual([
        expect.objectContaining({ id: B.id, name: newName, region: 'Caldas', code: newCode }),
      ]);

      // Los cambios quedan en la bitácora de B (aunque los hizo alguien ajeno a B) y no en la de A.
      const trailB = await ctx.call(coordB, 'GET', '/api/audit?action=center.updated&limit=100');
      const entries = (trailB.json() as { items: { entityId: string; centerId: string }[] }).items;
      expect(entries.length).toBeGreaterThanOrEqual(2);
      expect(entries.every((entry) => entry.entityId === B.id && entry.centerId === B.id)).toBe(true);
      expect((await trailOfA()).json()).toEqual(trailOfABefore);
      expect(await auditRowsOfA()).toEqual(auditRowsOfABefore);
    } finally {
      // Deja a B como estaba; la limpieza lo encuentra por id aunque esto fallara.
      await ctx.call(ctx.regionalSuperadmin, 'PATCH', `/api/centers/${B.id}`, {
        name: B.name,
        region: 'Quindío',
        code: null,
      });
    }
  });
});
