import 'reflect-metadata';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditLog, users } from '../db/schema';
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

const YEAR_MS = 365 * 86_400_000;

interface AuditItem {
  id: string;
  centerId: string | null;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
}

interface AuditPage {
  items: AuditItem[];
  total: number;
}

/**
 * SEG-15 / L12: bitácora (RF-04) entre DOS centros. `audit_log` NO tiene RLS: lo que ve cada
 * consulta lo decide `AuditService.list` con el centro del actor, nunca con lo que mande el
 * cliente. Los eventos se generan con acciones reales de la API (altas, ingresos, edición del
 * centro) y cada caso se contrasta con las filas de la base.
 *
 * El superadmin es regional por diseño (ADR-0019): ve la bitácora de todos los centros. Aparece
 * como CONTROL de que las «agujas» de un centro se detectan cuando hay alcance regional.
 */
describe('Aislamiento entre centros: bitácora de auditoría M4', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  /** Ids de los programas creados por la gestión de cada centro (cada uno generó `program.created`). */
  let aPrograms: string[];
  let bPrograms: string[];
  let bNewUserId: string;
  /** Cadenas de cada centro que no deben aparecer en respuestas dirigidas al otro. */
  let marks: Record<'A' | 'B', string[]>;

  const auditAs = (actor: Parameters<TwoCenters['call']>[0], query = '') =>
    ctx.call(actor, 'GET', `/api/audit${query}`);
  const pageOf = (res: { json(): unknown }): AuditPage => res.json() as AuditPage;
  const idsOf = (items: AuditItem[]): string[] => items.map((item) => item.id);
  const rowsOf = (center: TestCenter) =>
    ctx.db.select().from(auditLog).where(eq(auditLog.centerId, center.id));
  const otherOf = (center: TestCenter): TestCenter => (center.key === 'A' ? B : A);

  async function createProgram(center: TestCenter, name: string): Promise<string> {
    const res = await ctx.call(center.users.coordinacion, 'POST', '/api/programs', { name });
    expect(res.statusCode, res.body).toBe(201);
    return res.json().id as string;
  }

  async function signIn(email: string, password: string): Promise<number> {
    const res = await ctx.call(null, 'POST', '/api/auth/login', { identifier: email, password });
    return res.statusCode;
  }

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'iso-audit' });
    ({ A, B } = ctx);

    // Acciones reales: cada una deja su fila en la bitácora con el centro del recurso.
    aPrograms = [
      await createProgram(A, 'Programa auditado A1 [iso-audit]'),
      await createProgram(A, 'Programa auditado A2 [iso-audit]'),
    ];
    bPrograms = [
      await createProgram(B, 'Programa auditado B1 [iso-audit]'),
      await createProgram(B, 'Programa auditado B2 [iso-audit]'),
      await createProgram(B, 'Programa auditado B3 [iso-audit]'),
    ];
    const newUser = await ctx.call(B.users.coordinacion, 'POST', '/api/users', {
      document: ctx.document(),
      email: ctx.email('nuevo-en-b'),
      name: 'Cuenta nueva de B [iso-audit]',
      password: TEST_PASSWORD,
      role: 'auxiliar',
    });
    expect(newUser.statusCode, newUser.body).toBe(201);
    bNewUserId = newUser.json().id as string;

    // Ingresos reales (un acierto en cada centro y un fallo en B) y una edición del centro B que
    // hace alguien AJENO a B (el superadmin regional, sin centro): se registra con el centro B.
    expect(await signIn(A.users.aprendiz.email, TEST_PASSWORD)).toBe(200);
    expect(await signIn(B.users.aprendiz.email, TEST_PASSWORD)).toBe(200);
    expect(await signIn(B.users.aprendiz.email, 'clave-equivocada-1')).toBe(401);
    const edit = await ctx.call(ctx.regionalSuperadmin, 'PATCH', `/api/centers/${B.id}`, {
      region: 'Quindío',
    });
    expect(edit.statusCode, edit.body).toBe(200);

    marks = {
      A: [...A.needles, ...aPrograms, 'Programa auditado A1', 'Programa auditado A2'],
      B: [
        ...B.needles,
        ...bPrograms,
        bNewUserId,
        'Programa auditado B1',
        'Programa auditado B2',
        'Programa auditado B3',
        'Cuenta nueva de B',
        ctx.email('nuevo-en-b'),
      ],
    };
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('cada coordinador ve solo la bitácora de su centro: el total y los ids coinciden con las filas de la base', async () => {
    for (const own of [A, B]) {
      const res = await auditAs(own.users.coordinacion, '?limit=100');
      expectNoLeak(`bitácora vista por ${own.key}`, res, marks[otherOf(own).key]);

      const page = pageOf(res);
      const dbRows = await rowsOf(own);
      expect(dbRows.length, 'la base debe caber en una página para comparar completa').toBeLessThan(100);
      expect(page.total).toBe(dbRows.length);
      expect(idsOf(page.items).sort()).toEqual(dbRows.map((row) => row.id).sort());
      expect(page.items.every((item) => item.centerId === own.id)).toBe(true);
    }

    // Control: la prueba no es vacía y refleja lo que cada centro hizo de verdad.
    const actionsA = pageOf(await auditAs(A.users.coordinacion, '?limit=100')).items.map((item) => item.action);
    expect(actionsA).toEqual(expect.arrayContaining(['program.created', 'login.success']));
    expect(actionsA.filter((action) => action === 'program.created')).toHaveLength(aPrograms.length);
    const actionsB = pageOf(await auditAs(B.users.coordinacion, '?limit=100')).items.map((item) => item.action);
    expect(actionsB).toEqual(
      expect.arrayContaining(['program.created', 'user.created', 'login.success', 'login.failed', 'center.updated']),
    );
    expect(actionsB.filter((action) => action === 'program.created')).toHaveLength(bPrograms.length);
  });

  it('paginar no cruza centros: recorrer páginas de a 2 reúne exactamente los eventos del centro y las páginas lejanas salen vacías', async () => {
    for (const own of [A, B]) {
      const expected = (await rowsOf(own)).map((row) => row.id).sort();
      expect(expected.length).toBeGreaterThan(2);
      const seen: string[] = [];
      for (let page = 1; page <= 20; page++) {
        const res = await auditAs(own.users.coordinacion, `?limit=2&page=${page}`);
        expectNoLeak(`página ${page} de ${own.key}`, res, marks[otherOf(own).key]);
        const body = pageOf(res);
        // El total es el del centro en TODAS las páginas: no revela cuánto hay en el otro.
        expect(body.total, `total en la página ${page} de ${own.key}`).toBe(expected.length);
        if (body.items.length === 0) {
          break;
        }
        expect(body.items.length).toBeLessThanOrEqual(2);
        seen.push(...idsOf(body.items));
      }
      expect(seen.sort()).toEqual(expected);

      const far = await auditAs(own.users.coordinacion, '?limit=100&page=1000');
      expect(pageOf(far)).toEqual({ items: [], total: expected.length });
    }
  });

  it('los filtros por acción, actor y fechas se suman al alcance del centro, nunca lo reemplazan', async () => {
    const coord = A.users.coordinacion;
    const total = pageOf(await auditAs(coord, '?limit=100')).total;

    const programs = pageOf(await auditAs(coord, '?action=program.created&limit=100'));
    expect(programs.items.map((item) => item.entityId).sort()).toEqual([...aPrograms].sort());

    const logins = pageOf(await auditAs(coord, '?action=login.success&limit=100'));
    expect(logins.items.map((item) => item.actorId)).toEqual([A.users.aprendiz.id]);

    // Actores y acciones que solo existen en B (o fuera de A): en A no hay nada de eso.
    for (const query of [
      `?actorId=${B.users.coordinacion.id}`,
      `?actorId=${B.users.aprendiz.id}`,
      `?actorId=${B.users.coordinacion.id}&action=program.created`,
      `?actorId=${ctx.regionalSuperadmin.id}`,
      '?action=center.updated',
      '?action=user.created',
      '?action=login.failed',
    ]) {
      const res = await auditAs(coord, `${query}&limit=100`);
      expectNoLeak(`GET /api/audit${query}`, res, marks.B);
      expect(pageOf(res), query).toEqual({ items: [], total: 0 });
    }

    // Un rango amplio de fechas (relativo a hoy, sin fechas fijas) no amplía el alcance.
    const from = encodeURIComponent(new Date(Date.now() - 10 * YEAR_MS).toISOString());
    const to = encodeURIComponent(new Date(Date.now() + 10 * YEAR_MS).toISOString());
    const wide = await auditAs(coord, `?from=${from}&to=${to}&limit=100`);
    expectNoLeak('rango amplio de fechas', wide, marks.B);
    expect(pageOf(wide).total).toBe(total);
  });

  it('forzar el centro, la entidad o el actor en la consulta o en cabeceras no cambia lo que se ve', async () => {
    const coord = A.users.coordinacion;
    const plain = pageOf(await auditAs(coord, '?limit=100'));
    expect(plain.items.length).toBeGreaterThan(0);

    // La consulta solo reconoce action, actorId, from, to, page y limit y descarta lo demás. Si algún
    // día se agrega otro filtro, la propiedad que se exige es que lo devuelto sea siempre un
    // subconjunto de la bitácora de A (los filtros restan, nunca suman).
    const plainIds = new Set(idsOf(plain.items));
    for (const query of [
      `centerId=${B.id}`,
      `center_id=${B.id}`,
      `center=${B.id}`,
      `entityId=${bPrograms[0]}`,
      `entity=program&entityId=${bPrograms[0]}`,
      `actorEmail=${encodeURIComponent(B.users.coordinacion.email)}`,
    ]) {
      const res = await auditAs(coord, `?${query}&limit=100`);
      expectNoLeak(`GET /api/audit?${query}`, res, marks.B);
      const page = pageOf(res);
      expect(idsOf(page.items).filter((id) => !plainIds.has(id)), query).toEqual([]);
      expect(page.total, query).toBeLessThanOrEqual(plain.total);
    }

    // Combinado con un filtro válido: el centro forzado se descarta y el filtro se aplica dentro de A.
    const byOwnActor = pageOf(await auditAs(coord, `?actorId=${A.users.coordinacion.id}&limit=100`));
    expect(byOwnActor.total).toBeGreaterThan(0);
    const forced = await auditAs(coord, `?centerId=${B.id}&actorId=${A.users.coordinacion.id}&limit=100`);
    expectNoLeak('centerId forzado con actorId propio', forced, marks.B);
    expect(pageOf(forced)).toEqual(byOwnActor);

    // No hay suplantación de centro por cabecera (ADR-0019): el centro sale de la sesión.
    for (const header of ['x-center-id', 'x-centro-id', 'x-tenant-id']) {
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/api/audit?limit=100',
        headers: { ...bearer(coord.token), [header]: B.id },
      });
      expectNoLeak(`cabecera ${header}`, res, marks.B);
      expect(pageOf(res), header).toEqual(plain);
    }

    // Repetir un filtro (arreglo en la consulta) se rechaza con 400 antes de llegar a los datos.
    const repeated = await auditAs(
      coord,
      `?actorId=${A.users.coordinacion.id}&actorId=${B.users.coordinacion.id}&limit=100`,
    );
    expectDenied('actorId repetido', repeated, marks.B, [400]);
  });

  it('una acción en B queda registrada con el centro B y su actor, y no aparece ni se cuenta en A', async () => {
    const totalA = pageOf(await auditAs(A.users.coordinacion)).total;
    const totalB = pageOf(await auditAs(B.users.coordinacion)).total;

    const name = 'Programa nuevo de B [iso-audit]';
    const programId = await createProgram(B, name);

    // En la base: una sola fila, con el centro B y como actor la coordinación de B.
    const rows = await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, programId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'program.created',
      entity: 'program',
      centerId: B.id,
      actorId: B.users.coordinacion.id,
    });

    // B la ve y su total sube; A ni la ve ni la cuenta.
    const seenByB = await auditAs(B.users.coordinacion, '?action=program.created&limit=100');
    expect(pageOf(seenByB).items.map((item) => item.entityId)).toContain(programId);
    expect(pageOf(await auditAs(B.users.coordinacion)).total).toBe(totalB + 1);

    const seenByA = await auditAs(A.users.coordinacion, '?limit=100');
    expectNoLeak('bitácora de A tras la acción en B', seenByA, [programId, name, ...marks.B]);
    expect(pageOf(seenByA).total).toBe(totalA);
  });

  it('lo que hace alguien ajeno al centro se registra en el centro afectado: la edición de B por el superadmin regional', async () => {
    const [row] = await ctx.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.actorId, ctx.regionalSuperadmin.id));
    expect(row).toMatchObject({
      action: 'center.updated',
      entityId: B.id,
      centerId: B.id,
      actorEmail: ctx.regionalSuperadmin.email,
    });

    // B la ve (es su centro); en A no existe.
    const seenByB = pageOf(await auditAs(B.users.coordinacion, '?action=center.updated&limit=100'));
    expect(seenByB.items.map((item) => item.entityId)).toEqual([B.id]);
    const seenByA = await auditAs(A.users.coordinacion, '?action=center.updated&limit=100');
    expectNoLeak('center.updated visto desde A', seenByA, marks.B);
    expect(pageOf(seenByA)).toEqual({ items: [], total: 0 });
  });

  it('el superadmin, regional por diseño, sí ve la bitácora de ambos centros (control de las agujas)', async () => {
    for (const admin of [ctx.regionalSuperadmin, A.users.superadmin]) {
      const fromB = await auditAs(admin, `?actorId=${B.users.coordinacion.id}&limit=100`);
      expect(fromB.statusCode, fromB.body).toBe(200);
      const itemsB = pageOf(fromB).items;
      expect(itemsB.filter((item) => item.action === 'program.created').map((item) => item.entityId).sort()).toEqual(
        expect.arrayContaining([...bPrograms].sort()),
      );
      expect(itemsB.every((item) => item.centerId === B.id)).toBe(true);
      expect(findLeaks(fromB.body, marks.B).length).toBeGreaterThan(0);

      const fromA = await auditAs(admin, `?actorId=${A.users.coordinacion.id}&limit=100`);
      const itemsA = pageOf(fromA).items;
      expect(itemsA.map((item) => item.entityId)).toEqual(expect.arrayContaining(aPrograms));
      expect(itemsA.every((item) => item.centerId === A.id)).toBe(true);
    }

    const regionalEdit = pageOf(
      await auditAs(ctx.regionalSuperadmin, `?action=center.updated&actorId=${ctx.regionalSuperadmin.id}`),
    );
    expect(regionalEdit.items).toHaveLength(1);
    expect(regionalEdit.items[0]).toMatchObject({ entityId: B.id, centerId: B.id });
  });

  it('un no-superadmin sin centro recibe 403 en lugar de toda la bitácora', async () => {
    // Cuenta mal configurada: `users` no exige centro. El correo lleva la etiqueta para que la limpieza la encuentre.
    const [orphan] = await ctx.db
      .insert(users)
      .values({
        centerId: null,
        document: ctx.document(),
        email: ctx.email('sin-centro'),
        name: 'Coordinación sin centro [iso-audit]',
        passwordHash: 'sin-clave-valida',
        role: 'coordinacion',
      })
      .returning();
    const token = await ctx.signToken(orphan);

    const res = await auditAs(token, '?limit=100');
    expectDenied('coordinación sin centro', res, [...marks.A, ...marks.B], [403]);
    expect(res.json().message).toBe('Tu usuario no tiene centro asignado');
    expect(res.body).not.toContain('items');
  });

  it('escalada: los roles de A sin permiso de auditoría reciben 403, también con los filtros de B', async () => {
    for (const role of ['auxiliar', 'instructor', 'vocero', 'aprendiz', 'cafeteria', 'porteria'] as const) {
      const actor = A.users[role];
      for (const query of ['', `?actorId=${B.users.coordinacion.id}`, `?centerId=${B.id}&limit=100`]) {
        expectDenied(`${role} de A consulta la bitácora${query}`, await auditAs(actor, query), marks.B, [403]);
      }
    }
  });
});
