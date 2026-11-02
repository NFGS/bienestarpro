import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTwoCenters,
  expectDenied,
  expectNoLeak,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

interface GroupDetail {
  status: string;
  learners: { id: string; fullName: string; status: string }[];
  instructors: { id: string }[];
  consents: { id: string; revokedAt: string | null }[];
}

/**
 * SEG-15 / L12: aislamiento del directorio maestro (M9) entre DOS centros. El coordinador de A no
 * ve, no modifica, no borra ni referencia programas, fichas, aprendices, instructores ni
 * consentimientos de B. `groups`, `learners`, etc. tienen RLS; `users` (instructores) no, y ahí el
 * aislamiento lo da el servicio: se prueban ambos.
 */
describe('Aislamiento entre centros: directorio M9', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let bConsentId: string;
  let needles: string[];

  const ids = (body: unknown): string[] => (body as { id: string }[]).map((row) => row.id);

  /** Estado de la ficha de B visto por el propio coordinador de B. */
  async function bGroupDetail(): Promise<GroupDetail> {
    const res = await ctx.call(B.users.coordinacion, 'GET', `/api/groups/${B.groupId}`);
    expect(res.statusCode).toBe(200);
    return res.json() as GroupDetail;
  }

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'iso-directory' });
    ({ A, B } = ctx);
    const consent = await ctx.call(
      B.users.coordinacion,
      'POST',
      `/api/learners/${B.learnerId}/consents`,
      { policyVersion: 'aviso-privacidad-v1' },
    );
    expect(consent.statusCode).toBe(201);
    bConsentId = consent.json().id as string;
    needles = [...B.needles, bConsentId];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('el coordinador de A solo lista lo de A: programas, fichas y aprendices (con y sin filtros de B)', async () => {
    const coord = A.users.coordinacion;
    const programs = await ctx.call(coord, 'GET', '/api/programs');
    expectNoLeak('programas', programs, needles);
    expect(ids(programs.json())).toEqual([A.programId]);

    const groups = await ctx.call(coord, 'GET', '/api/groups');
    expectNoLeak('fichas', groups, needles);
    expect(ids(groups.json())).toEqual([A.groupId]);

    const learners = await ctx.call(coord, 'GET', '/api/learners');
    expectNoLeak('aprendices', learners, needles);
    expect(ids(learners.json())).toEqual([A.learnerId]);

    // Filtrar por ids de B no los revela: lista vacía, nunca 200 con datos.
    for (const url of [
      `/api/groups?programId=${B.programId}`,
      `/api/learners?groupId=${B.groupId}`,
    ]) {
      const res = await ctx.call(coord, 'GET', url);
      expectNoLeak(url, res, needles);
      expect(res.json(), url).toEqual([]);
    }
  });

  it('y B tampoco ve lo de A (sentido inverso)', async () => {
    const coord = B.users.coordinacion;
    expect(ids((await ctx.call(coord, 'GET', '/api/programs')).json())).toEqual([B.programId]);
    expect(ids((await ctx.call(coord, 'GET', '/api/groups')).json())).toEqual([B.groupId]);
    expect(ids((await ctx.call(coord, 'GET', '/api/learners')).json())).toEqual([B.learnerId]);
    expectDenied(
      'B pide la ficha de A',
      await ctx.call(coord, 'GET', `/api/groups/${A.groupId}`),
      A.needles,
    );
    expect(
      (await ctx.call(coord, 'GET', `/api/learners?groupId=${A.groupId}`)).json(),
    ).toEqual([]);
  });

  it('la ficha de B por id es 404 para todos los roles que leen el directorio en A', async () => {
    for (const role of ['coordinacion', 'auxiliar', 'instructor', 'superadmin'] as const) {
      expectDenied(
        `${role} de A pide la ficha de B`,
        await ctx.call(A.users[role], 'GET', `/api/groups/${B.groupId}`),
        needles,
      );
    }
  });

  it('A no puede modificar programas, fichas ni aprendices de B (404) y B queda intacto', async () => {
    const coord = A.users.coordinacion;
    expectDenied(
      'PATCH programa de B',
      await ctx.call(coord, 'PATCH', `/api/programs/${B.programId}`, { name: 'Programa secuestrado' }),
      needles,
    );
    expectDenied(
      'PATCH ficha de B',
      await ctx.call(coord, 'PATCH', `/api/groups/${B.groupId}`, { status: 'inactiva' }),
      needles,
    );
    expectDenied(
      'PATCH aprendiz de B (nombre y retiro)',
      await ctx.call(coord, 'PATCH', `/api/learners/${B.learnerId}`, {
        fullName: 'Nombre secuestrado',
        status: 'retirado',
      }),
      needles,
    );

    const programs = await ctx.call(B.users.coordinacion, 'GET', '/api/programs');
    expect((programs.json() as { name: string }[])[0].name).toBe(B.programName);
    const detail = await bGroupDetail();
    expect(detail.status).toBe('activa');
    expect(detail.learners).toHaveLength(1);
    expect(detail.learners[0]).toMatchObject({
      id: B.learnerId,
      fullName: B.learnerName,
      status: 'activo',
    });
  });

  it('A no puede crear fichas ni aprendices que referencien un programa o una ficha de B (400) y no se crea nada', async () => {
    const coord = A.users.coordinacion;
    expectDenied(
      'ficha en el programa de B',
      await ctx.call(coord, 'POST', '/api/groups', {
        programId: B.programId,
        code: 'CRUZADA-1',
        journey: 'manana',
      }),
      needles,
      [400],
    );
    expectDenied(
      'aprendiz en la ficha de B',
      await ctx.call(coord, 'POST', '/api/learners', {
        groupId: B.groupId,
        document: ctx.document(),
        fullName: 'Aprendiz cruzado',
      }),
      needles,
      [400],
    );

    expect(ids((await ctx.call(coord, 'GET', '/api/groups')).json())).toEqual([A.groupId]);
    expect(ids((await ctx.call(coord, 'GET', '/api/learners')).json())).toEqual([A.learnerId]);
    expect((await bGroupDetail()).learners).toHaveLength(1);
  });

  it('instructores: A no asigna ni quita asignaciones en fichas de B, ni asigna a un instructor de B a una ficha de A', async () => {
    const coord = A.users.coordinacion;
    const before = await bGroupDetail();
    expect(before.instructors).toHaveLength(1);

    expectDenied(
      'asignar un instructor de A a la ficha de B',
      await ctx.call(coord, 'POST', `/api/groups/${B.groupId}/instructors`, {
        instructorId: A.users.instructor.id,
        roleInGroup: 'director',
      }),
      needles,
    );
    expectDenied(
      'asignar un instructor de B a la ficha de B',
      await ctx.call(coord, 'POST', `/api/groups/${B.groupId}/instructors`, {
        instructorId: B.users.instructor.id,
        roleInGroup: 'director',
      }),
      needles,
    );
    // `users` no tiene RLS: lo rechaza el servicio por centro del instructor.
    expectDenied(
      'asignar un instructor de B a la ficha de A',
      await ctx.call(coord, 'POST', `/api/groups/${A.groupId}/instructors`, {
        instructorId: B.users.instructor.id,
        roleInGroup: 'instructor',
      }),
      needles,
      [400],
    );
    expectDenied(
      'quitar la asignación de la ficha de B',
      await ctx.call(
        coord,
        'DELETE',
        `/api/groups/${B.groupId}/instructors/${B.instructorAssignmentId}`,
      ),
      needles,
    );
    expectDenied(
      'quitar la asignación de B usando la ficha de A',
      await ctx.call(
        coord,
        'DELETE',
        `/api/groups/${A.groupId}/instructors/${B.instructorAssignmentId}`,
      ),
      needles,
    );

    const after = await bGroupDetail();
    expect(after.instructors.map((row) => row.id)).toEqual([B.instructorAssignmentId]);
    // La ficha de A conserva exactamente su asignación original (nada de B se coló).
    const detailA = await ctx.call(A.users.coordinacion, 'GET', `/api/groups/${A.groupId}`);
    expect((detailA.json() as GroupDetail).instructors.map((row) => row.id)).toEqual([
      A.instructorAssignmentId,
    ]);
  });

  it('consentimientos: A no concede ni revoca consentimientos de aprendices de B', async () => {
    const coord = A.users.coordinacion;
    expectDenied(
      'conceder consentimiento al aprendiz de B',
      await ctx.call(coord, 'POST', `/api/learners/${B.learnerId}/consents`, {
        policyVersion: 'aviso-privacidad-v1',
      }),
      needles,
    );
    expectDenied(
      'revocar el consentimiento de B',
      await ctx.call(coord, 'PATCH', `/api/consents/${bConsentId}/revoke`),
      needles,
    );

    const detail = await bGroupDetail();
    expect(detail.consents).toHaveLength(1);
    expect(detail.consents[0]).toMatchObject({ id: bConsentId, revokedAt: null });
  });

  it('escalada: instructor, auxiliar y superadmin de A solo alcanzan lo de A', async () => {
    const instructor = A.users.instructor;
    const groups = await ctx.call(instructor, 'GET', '/api/groups');
    expectNoLeak('fichas del instructor de A', groups, needles);
    expect(ids(groups.json())).toContain(A.groupId);
    expect(ids((await ctx.call(instructor, 'GET', '/api/learners')).json())).toEqual([A.learnerId]);
    expect(
      (await ctx.call(instructor, 'GET', `/api/learners?groupId=${B.groupId}`)).json(),
    ).toEqual([]);

    for (const role of ['auxiliar', 'superadmin'] as const) {
      for (const path of ['/api/programs', '/api/groups', '/api/learners']) {
        expectNoLeak(`${role} de A en ${path}`, await ctx.call(A.users[role], 'GET', path), needles);
      }
    }
    // Roles sin permiso sobre el directorio: 403 antes de llegar a los datos.
    for (const role of ['aprendiz', 'vocero', 'cafeteria', 'porteria'] as const) {
      expect((await ctx.call(A.users[role], 'GET', '/api/groups')).statusCode, role).toBe(403);
    }
  });

  it('el superadmin regional (sin centro) no opera sobre los datos de un centro: 403', async () => {
    for (const path of ['/api/programs', '/api/groups', '/api/learners', `/api/groups/${B.groupId}`]) {
      const res = await ctx.call(ctx.regionalSuperadmin, 'GET', path);
      expectDenied(`superadmin regional en ${path}`, res, needles, [403]);
      expect(res.json().message).toBe('Tu usuario no tiene centro asignado');
    }
  });

  // Va al final a propósito: crea en A un homónimo (mismo código y documento que en B), y desde ahí
  // esas dos cadenas dejan de servir como rastro de B en los demás casos.
  it('la misma clave de negocio puede existir en los dos centros: no hay 409 que delate lo de B', async () => {
    const coord = A.users.coordinacion;
    const group = await ctx.call(coord, 'POST', '/api/groups', {
      programId: A.programId,
      code: B.groupCode,
      journey: 'tarde',
    });
    expect(group.statusCode, group.body).toBe(201);
    const learner = await ctx.call(coord, 'POST', '/api/learners', {
      groupId: group.json().id,
      document: B.learnerDocument,
      fullName: 'Homónimo en A',
    });
    expect(learner.statusCode, learner.body).toBe(201);
    // El homónimo de A no aparece en B.
    expect(ids((await ctx.call(B.users.coordinacion, 'GET', '/api/learners')).json())).toEqual([
      B.learnerId,
    ]);
  });
});
