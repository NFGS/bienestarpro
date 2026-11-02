import 'reflect-metadata';

// La web real envía esta cabecera; SameOriginGuard la exige en ingreso (ADR-0021).
const SAME_ORIGIN = { 'sec-fetch-site': 'same-origin' } as const;
import { randomUUID } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'argon2';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module';
import { generateOtpCode } from './auth/otp';
import { centers, users } from './db/schema';

const PASSWORD = 'ClaveSegura123*';
const EMAILS = {
  admin: 'admin.prueba@bienestarpro.local',
  aprendiz: 'aprendiz.prueba@bienestarpro.local',
  superadmin: 'super.prueba@bienestarpro.local',
  target: 'objetivo.prueba@bienestarpro.local',
  // SEG-15: segundo centro, cuentas sin centro y objetivos de las pruebas de alcance.
  coordOtro: 'admin.otro.prueba@bienestarpro.local',
  auxiliarOtro: 'auxiliar.otro.prueba@bienestarpro.local',
  coordSinCentro: 'admin.sincentro.prueba@bienestarpro.local',
  superadminRegional: 'super.regional.prueba@bienestarpro.local',
  creadoEnOtroCentro: 'creado.otro.prueba@bienestarpro.local',
  creadoPorRegional: 'creado.regional.prueba@bienestarpro.local',
  intentoConCentroAjeno: 'intento.centro.ajeno.prueba@bienestarpro.local',
};

describe('Administración (usuarios, centros y auditoría)', () => {
  let app: NestFastifyApplication;
  const sql = postgres(process.env.DATABASE_URL as string, { max: 2 });
  const db = drizzle(sql);
  let centerId: string;
  let centerOtroId: string;
  let adminToken: string;
  let aprendizToken: string;
  let superadminToken: string;
  let coordOtroToken: string;
  let coordSinCentroToken: string;
  let superadminRegionalToken: string;
  const ids: Record<string, string> = {};

  async function login(identifier: string): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: SAME_ORIGIN,
      payload: { identifier, password: PASSWORD },
    });
    expect(res.statusCode).toBe(200);
    return res.json().accessToken as string;
  }

  /** RF-05: los roles administrativos deben enrolar TOTP antes de operar. */
  async function loginWithTotp(identifier: string): Promise<string> {
    const first = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: SAME_ORIGIN,
      payload: { identifier, password: PASSWORD },
    });
    expect(first.statusCode).toBe(200);
    const body = first.json() as {
      accessToken: string;
      totpEnrollmentRequired: boolean;
    };
    if (!body.totpEnrollmentRequired) {
      return body.accessToken;
    }
    const enroll = await app.inject({
      method: 'POST',
      url: '/api/auth/totp/enroll',
      headers: { authorization: `Bearer ${body.accessToken}` },
    });
    expect(enroll.statusCode).toBe(200);
    const secret = (enroll.json() as { secret: string }).secret;
    const activate = await app.inject({
      method: 'POST',
      url: '/api/auth/totp/activate',
      headers: { authorization: `Bearer ${body.accessToken}` },
      payload: { code: generateOtpCode(secret) },
    });
    expect(activate.statusCode).toBe(200);
    const second = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: SAME_ORIGIN,
      payload: {
        identifier,
        password: PASSWORD,
        totpCode: generateOtpCode(secret),
      },
    });
    expect(second.statusCode).toBe(200);
    return second.json().accessToken as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    // Centro propio de esta corrida: reutilizar "el primer centro" de la base
    // causó aliasing entre specs en CI (los usuarios de este spec quedaron en
    // el centro de otro spec y su teardown fallaba por FK).
    centerId = (
      await db
        .insert(centers)
        .values({ name: 'Centro admin prueba' })
        .returning()
    )[0].id;
    centerOtroId = (
      await db
        .insert(centers)
        .values({ name: 'Centro admin prueba B' })
        .returning()
    )[0].id;

    await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
    const passwordHash = await hash(PASSWORD);
    const inserted = await db
      .insert(users)
      .values([
        {
          centerId,
          document: '880000001',
          email: EMAILS.admin,
          name: 'Admin Prueba',
          passwordHash,
          role: 'coordinacion',
        },
        {
          centerId,
          document: '880000002',
          email: EMAILS.aprendiz,
          name: 'Aprendiz Prueba',
          passwordHash,
          role: 'aprendiz',
        },
        {
          centerId,
          document: '880000003',
          email: EMAILS.superadmin,
          name: 'Super Prueba',
          passwordHash,
          role: 'superadmin',
        },
        {
          centerId: centerOtroId,
          document: '880000004',
          email: EMAILS.coordOtro,
          name: 'Admin Otro Centro',
          passwordHash,
          role: 'coordinacion',
        },
        {
          centerId: centerOtroId,
          document: '880000005',
          email: EMAILS.auxiliarOtro,
          name: 'Auxiliar Otro Centro',
          passwordHash,
          role: 'auxiliar',
        },
        // Cuenta mal configurada: coordinación sin centro (antes veía todo y editaba superadmins).
        {
          centerId: null,
          document: '880000006',
          email: EMAILS.coordSinCentro,
          name: 'Admin Sin Centro',
          passwordHash,
          role: 'coordinacion',
        },
        // Superadmin regional: sin centro asignado.
        {
          centerId: null,
          document: '880000007',
          email: EMAILS.superadminRegional,
          name: 'Super Regional',
          passwordHash,
          role: 'superadmin',
        },
      ])
      .returning();
    for (const row of inserted) {
      ids[row.email] = row.id;
    }

    adminToken = await loginWithTotp(EMAILS.admin);
    aprendizToken = await login(EMAILS.aprendiz);
    superadminToken = await loginWithTotp(EMAILS.superadmin);
    coordOtroToken = await loginWithTotp(EMAILS.coordOtro);
    coordSinCentroToken = await loginWithTotp(EMAILS.coordSinCentro);
    superadminRegionalToken = await loginWithTotp(EMAILS.superadminRegional);
  }, 60_000);

  afterAll(async () => {
    await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
    await db.delete(centers).where(eq(centers.name, 'Centro Nuevo Prueba'));
    await db
      .delete(centers)
      .where(inArray(centers.id, [centerId, centerOtroId]));
    await app.close();
    await sql.end();
  });

  it('un aprendiz no puede administrar usuarios ni ver la auditoría (403)', async () => {
    const list = await app.inject({
      method: 'GET',
      url: '/api/users',
      headers: { authorization: `Bearer ${aprendizToken}` },
    });
    expect(list.statusCode).toBe(403);

    const create = await app.inject({
      method: 'POST',
      url: '/api/users',
      headers: { authorization: `Bearer ${aprendizToken}` },
      payload: {
        document: '990000009',
        email: EMAILS.target,
        name: 'Objetivo',
        password: PASSWORD,
        role: 'aprendiz',
      },
    });
    expect(create.statusCode).toBe(403);

    const audit = await app.inject({
      method: 'GET',
      url: '/api/audit',
      headers: { authorization: `Bearer ${aprendizToken}` },
    });
    expect(audit.statusCode).toBe(403);
  });

  it('coordinación crea usuarios, evita duplicados y no escala a superadmin', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/api/users',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        document: '990000010',
        email: EMAILS.target,
        name: 'Usuario Objetivo',
        password: PASSWORD,
        role: 'aprendiz',
      },
    });
    expect(create.statusCode).toBe(201);
    const created = create.json();
    expect(created.email).toBe(EMAILS.target);
    expect(created.passwordHash).toBeUndefined();
    expect(created.centerId).toBe(centerId);

    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/users',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        document: '990000010',
        email: 'otro@bienestarpro.local',
        name: 'Duplicado',
        password: PASSWORD,
        role: 'aprendiz',
      },
    });
    expect(duplicate.statusCode).toBe(409);

    const escalate = await app.inject({
      method: 'POST',
      url: '/api/users',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        document: '990000011',
        email: 'super.intento@bienestarpro.local',
        name: 'Intento Super',
        password: PASSWORD,
        role: 'superadmin',
      },
    });
    expect(escalate.statusCode).toBe(403);
  });

  it('coordinación actualiza roles, no puede modificarse a sí mismo y queda auditado', async () => {
    const [target] = await db
      .select()
      .from(users)
      .where(eq(users.email, EMAILS.target))
      .limit(1);
    expect(target).toBeTruthy();

    const update = await app.inject({
      method: 'PATCH',
      url: `/api/users/${target.id}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { role: 'auxiliar' },
    });
    expect(update.statusCode).toBe(200);
    expect(update.json().role).toBe('auxiliar');

    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.email, EMAILS.admin))
      .limit(1);
    const self = await app.inject({
      method: 'PATCH',
      url: `/api/users/${admin.id}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { status: 'inactivo' },
    });
    expect(self.statusCode).toBe(400);

    const audit = await app.inject({
      method: 'GET',
      url: '/api/audit?action=user.updated',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(audit.statusCode).toBe(200);
    const body = audit.json() as {
      items: { entityId: string }[];
      total: number;
    };
    expect(body.items.some((item) => item.entityId === target.id)).toBe(true);
  });

  it('la auditoría registra accesos y solo el superadmin administra centros', async () => {
    const audit = await app.inject({
      method: 'GET',
      url: '/api/audit?action=login.success',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(audit.statusCode).toBe(200);
    expect((audit.json() as { total: number }).total).toBeGreaterThan(0);

    const forbidden = await app.inject({
      method: 'POST',
      url: '/api/centers',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'Centro No Permitido' },
    });
    expect(forbidden.statusCode).toBe(403);

    const created = await app.inject({
      method: 'POST',
      url: '/api/centers',
      headers: { authorization: `Bearer ${superadminToken}` },
      payload: { name: 'Centro Nuevo Prueba', region: 'Quindío' },
    });
    expect(created.statusCode).toBe(201);

    const centersList = await app.inject({
      method: 'GET',
      url: '/api/centers',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(centersList.statusCode).toBe(200);
    const list = centersList.json() as { id: string }[];
    expect(list.some((c) => c.id === centerId)).toBe(true);
  });

  describe('SEG-15: alcance por centro de usuarios y auditoría (users, centers y audit_log no tienen RLS)', () => {
    const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
    const patchUser = (token: string, id: string, payload: Record<string, unknown>) =>
      app.inject({
        method: 'PATCH',
        url: `/api/users/${id}`,
        headers: bearer(token),
        payload,
      });
    const createUser = (token: string, payload: Record<string, unknown>) =>
      app.inject({
        method: 'POST',
        url: '/api/users',
        headers: bearer(token),
        payload,
      });
    const userRow = async (email: string) =>
      (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];

    it('coordinación no puede modificar, desactivar ni degradar a un superadmin (del mismo centro ni regional)', async () => {
      for (const email of [EMAILS.superadmin, EMAILS.superadminRegional]) {
        for (const payload of [
          { role: 'auxiliar' },
          { status: 'inactivo' },
          { name: 'Nombre cambiado' },
        ]) {
          const res = await patchUser(adminToken, ids[email], payload);
          expect(res.statusCode, `${email} ${JSON.stringify(payload)}`).toBe(403);
        }
        const after = await userRow(email);
        expect(after.role).toBe('superadmin');
        expect(after.status).toBe('activo');
        expect(after.name).not.toBe('Nombre cambiado');
      }
    });

    it('coordinación no puede asignar el rol superadmin cambiándole el rol a otro usuario', async () => {
      const res = await patchUser(adminToken, ids[EMAILS.aprendiz], { role: 'superadmin' });
      expect(res.statusCode).toBe(403);
      expect((await userRow(EMAILS.aprendiz)).role).toBe('aprendiz');
    });

    it('coordinación solo lista y administra su centro; el centro que mande en el cuerpo se ignora', async () => {
      const list = await app.inject({ method: 'GET', url: '/api/users', headers: bearer(adminToken) });
      expect(list.statusCode).toBe(200);
      const rows = list.json() as { email: string; centerId: string | null }[];
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.centerId === centerId)).toBe(true);
      const emails = rows.map((row) => row.email);
      expect(emails).toContain(EMAILS.admin);
      for (const foreign of [EMAILS.coordOtro, EMAILS.auxiliarOtro, EMAILS.coordSinCentro, EMAILS.superadminRegional]) {
        expect(emails).not.toContain(foreign);
      }

      // Un usuario de otro centro no se puede desactivar.
      const foreignPatch = await patchUser(adminToken, ids[EMAILS.auxiliarOtro], { status: 'inactivo' });
      expect(foreignPatch.statusCode).toBe(403);
      expect((await userRow(EMAILS.auxiliarOtro)).status).toBe('activo');

      // Pedir otro centro en el alta no sirve: el usuario queda en el de quien lo crea.
      const created = await createUser(adminToken, {
        document: '990000020',
        email: EMAILS.intentoConCentroAjeno,
        name: 'Intento con centro ajeno',
        password: PASSWORD,
        role: 'auxiliar',
        centerId: centerOtroId,
      });
      expect(created.statusCode).toBe(201);
      expect(created.json().centerId).toBe(centerId);
    }, 20_000);

    it('sin centro asignado, coordinación no puede listar, crear ni modificar usuarios (403)', async () => {
      const list = await app.inject({ method: 'GET', url: '/api/users', headers: bearer(coordSinCentroToken) });
      expect(list.statusCode).toBe(403);
      expect(list.json().message).toBe('Tu usuario no tiene centro asignado');

      const created = await createUser(coordSinCentroToken, {
        document: '990000021',
        email: 'no.debe.existir.prueba@bienestarpro.local',
        name: 'No debe existir',
        password: PASSWORD,
        role: 'auxiliar',
      });
      expect(created.statusCode).toBe(403);
      expect(await userRow('no.debe.existir.prueba@bienestarpro.local')).toBeUndefined();

      const patched = await patchUser(coordSinCentroToken, ids[EMAILS.aprendiz], { status: 'inactivo' });
      expect(patched.statusCode).toBe(403);
      expect((await userRow(EMAILS.aprendiz)).status).toBe('activo');

      const superPatched = await patchUser(coordSinCentroToken, ids[EMAILS.superadmin], { status: 'inactivo' });
      expect(superPatched.statusCode).toBe(403);
      expect((await userRow(EMAILS.superadmin)).status).toBe('activo');

      // El hueco original: dos cuentas sin centro (null === null) se consideraban "del mismo centro".
      const regionalPatched = await patchUser(coordSinCentroToken, ids[EMAILS.superadminRegional], {
        status: 'inactivo',
      });
      expect(regionalPatched.statusCode).toBe(403);
      expect((await userRow(EMAILS.superadminRegional)).status).toBe('activo');
    });

    it('el superadmin conserva el alcance regional: lista todos los centros, administra a otro superadmin y da de alta en cualquier centro', async () => {
      const list = await app.inject({ method: 'GET', url: '/api/users', headers: bearer(superadminRegionalToken) });
      expect(list.statusCode).toBe(200);
      const emails = (list.json() as { email: string }[]).map((row) => row.email);
      expect(emails).toEqual(
        expect.arrayContaining([EMAILS.admin, EMAILS.coordOtro, EMAILS.coordSinCentro, EMAILS.superadminRegional]),
      );

      const rename = await patchUser(superadminRegionalToken, ids[EMAILS.superadmin], {
        name: 'Super Prueba (editado)',
      });
      expect(rename.statusCode).toBe(200);
      expect(rename.json().name).toBe('Super Prueba (editado)');

      const inOtherCenter = await createUser(superadminRegionalToken, {
        document: '990000022',
        email: EMAILS.creadoEnOtroCentro,
        name: 'Creado en otro centro',
        password: PASSWORD,
        role: 'auxiliar',
        centerId: centerOtroId,
      });
      expect(inOtherCenter.statusCode).toBe(201);
      expect(inOtherCenter.json().centerId).toBe(centerOtroId);

      // Sin centro, un rol de centro no es válido; un centro inexistente tampoco.
      const withoutCenter = await createUser(superadminRegionalToken, {
        document: '990000023',
        email: 'sin.centro.prueba@bienestarpro.local',
        name: 'Sin centro',
        password: PASSWORD,
        role: 'auxiliar',
      });
      expect(withoutCenter.statusCode).toBe(400);
      expect(withoutCenter.json().message).toBe('Indica el centro del usuario');
      const unknownCenter = await createUser(superadminRegionalToken, {
        document: '990000024',
        email: 'centro.inexistente.prueba@bienestarpro.local',
        name: 'Centro inexistente',
        password: PASSWORD,
        role: 'auxiliar',
        centerId: '00000000-0000-4000-8000-000000000000',
      });
      expect(unknownCenter.statusCode).toBe(400);
      expect(unknownCenter.json().message).toBe('El centro indicado no existe');

      // Un superadmin regional sí puede no tener centro.
      const regional = await createUser(superadminRegionalToken, {
        document: '990000025',
        email: EMAILS.creadoPorRegional,
        name: 'Superadmin creado',
        password: PASSWORD,
        role: 'superadmin',
      });
      expect(regional.statusCode).toBe(201);
      expect(regional.json().centerId).toBeNull();
    }, 20_000);

    describe('auditoría (RF-04)', () => {
      type AuditItem = { centerId: string | null; actorId: string | null; action: string };
      const auditAs = (token: string, query = '') =>
        app.inject({ method: 'GET', url: `/api/audit${query}`, headers: bearer(token) });
      const noCenterAction = `s2b1.admin.sin_centro.${randomUUID()}`;
      const ownerUrl = process.env.MIGRATIONS_DATABASE_URL;

      afterAll(async () => {
        // El rol de aplicación ya no puede borrar de audit_log: el mantenimiento es del propietario.
        if (ownerUrl) {
          const owner = postgres(ownerUrl, { max: 1, onnotice: () => undefined });
          await owner`delete from audit_log where action = ${noCenterAction}`;
          await owner.end();
        }
      });

      it('coordinación solo ve la auditoría de su centro', async () => {
        const res = await auditAs(adminToken, '?limit=100');
        expect(res.statusCode).toBe(200);
        const body = res.json() as { items: AuditItem[]; total: number };
        expect(body.items.length).toBeGreaterThan(0);
        expect(body.items.every((item) => item.centerId === centerId)).toBe(true);
        const [{ n }] = await sql`select count(*)::int as n from audit_log where center_id = ${centerId}`;
        expect(body.total).toBe(n);
      });

      it('no ve lo de otro centro aunque el cliente pida ese centro o ese actor, ni lo registrado sin centro', async () => {
        const own = await auditAs(coordOtroToken, '?limit=100');
        const ownBody = own.json() as { items: AuditItem[]; total: number };
        expect(ownBody.total).toBeGreaterThan(0);
        expect(ownBody.items.every((item) => item.centerId === centerOtroId)).toBe(true);

        // El centro A pide al actor del centro B y el centro B de forma explícita: nada.
        const probe = await auditAs(
          adminToken,
          `?actorId=${ids[EMAILS.coordOtro]}&centerId=${centerOtroId}&limit=100`,
        );
        expect(probe.statusCode).toBe(200);
        expect(probe.json()).toMatchObject({ items: [], total: 0 });
        const reverse = await auditAs(
          coordOtroToken,
          `?actorId=${ids[EMAILS.admin]}&centerId=${centerId}&limit=100`,
        );
        expect(reverse.json()).toMatchObject({ items: [], total: 0 });

        // Un registro sin centro (eventos de sistema) no lo ve coordinación; el superadmin sí.
        await sql`insert into audit_log (action, center_id) values (${noCenterAction}, null)`;
        const hidden = await auditAs(adminToken, `?action=${noCenterAction}`);
        expect(hidden.json()).toMatchObject({ items: [], total: 0 });
        const visible = await auditAs(superadminRegionalToken, `?action=${noCenterAction}`);
        expect((visible.json() as { total: number }).total).toBe(1);
      });

      it('sin centro asignado, la consulta se rechaza (403) en lugar de devolver toda la bitácora', async () => {
        const res = await auditAs(coordSinCentroToken);
        expect(res.statusCode).toBe(403);
        expect(res.json().message).toBe('Tu usuario no tiene centro asignado');
      });

      it('el superadmin ve la auditoría de todos los centros', async () => {
        const first = await auditAs(superadminRegionalToken, `?actorId=${ids[EMAILS.admin]}&limit=100`);
        const firstItems = (first.json() as { items: AuditItem[] }).items;
        expect(firstItems.length).toBeGreaterThan(0);
        expect(firstItems.every((item) => item.centerId === centerId)).toBe(true);

        const second = await auditAs(superadminRegionalToken, `?actorId=${ids[EMAILS.coordOtro]}&limit=100`);
        const secondItems = (second.json() as { items: AuditItem[] }).items;
        expect(secondItems.length).toBeGreaterThan(0);
        expect(secondItems.every((item) => item.centerId === centerOtroId)).toBe(true);
      });
    });
  });
});
