import 'reflect-metadata';

// La web real envía esta cabecera; SameOriginGuard la exige en ingreso (ADR-0021).
const SAME_ORIGIN = { 'sec-fetch-site': 'same-origin' } as const;
import { ValidationPipe } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'argon2';
import { inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { generateOtpCode } from '../auth/otp';
import { centers, users } from '../db/schema';

const PASSWORD = 'ClaveSegura123*';
const EMAILS = {
  coordinacion: 'm6.coordinacion@bienestarpro.local',
  aprendiz: 'm6.aprendiz@bienestarpro.local',
  instructor: 'm6.instructor@bienestarpro.local',
  // Cuentas de aprendices enlazadas por correo con su ficha (SEG-16): lectorFicha1 es el
  // aprendiz 1 de la ficha 1 (noche) y lectorFicha2 el aprendiz 3 de la ficha 2 (mañana).
  lectorFicha1: 'aprendiz.m6.1@bienestarpro.local',
  lectorFicha2: 'aprendiz.m6.3@bienestarpro.local',
};

describe('Noticias y campañas M6 (RF-30 a RF-32)', () => {
  let app: NestFastifyApplication;
  const sql = postgres(process.env.DATABASE_URL as string, { max: 2 });
  const db = drizzle(sql);
  let centerId: string;
  let coordToken: string;
  let aprendizToken: string;
  let instructorToken: string;
  let lectorFicha1Token: string;
  let lectorFicha2Token: string;
  let groupId: string;
  let group2Id: string;
  let program2Id: string;
  let publicationId: string;

  async function withContext<T>(
    fn: (tx: postgres.TransactionSql<Record<string, unknown>>) => Promise<T>,
  ): Promise<T> {
    return sql.begin(async (tx) => {
      await tx`select set_config('app.centro_id', ${centerId}, true)`;
      return fn(tx);
    }) as Promise<T>;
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

    centerId = (
      await db
        .insert(centers)
        .values({ name: 'Centro M6 Prueba' })
        .returning()
    )[0].id;
    await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
    const passwordHash = await hash(PASSWORD);
    await db.insert(users).values([
      {
        centerId,
        document: '220000001',
        email: EMAILS.coordinacion,
        name: 'Coordinación M6',
        passwordHash,
        role: 'coordinacion',
      },
      {
        centerId,
        document: '220000002',
        email: EMAILS.aprendiz,
        name: 'Aprendiz M6',
        passwordHash,
        role: 'aprendiz',
      },
      {
        centerId,
        document: '220000003',
        email: EMAILS.instructor,
        name: 'Instructor M6',
        passwordHash,
        role: 'instructor',
      },
      {
        centerId,
        document: '220000004',
        email: EMAILS.lectorFicha1,
        name: 'Aprendiz 1 M6',
        passwordHash,
        role: 'aprendiz',
      },
      {
        centerId,
        document: '220000005',
        email: EMAILS.lectorFicha2,
        name: 'Aprendiz 3 M6',
        passwordHash,
        role: 'aprendiz',
      },
    ]);

    const first = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: SAME_ORIGIN,
      payload: { identifier: EMAILS.coordinacion, password: PASSWORD },
    });
    const body = first.json() as {
      accessToken: string;
      totpEnrollmentRequired: boolean;
    };
    let coord = body.accessToken;
    if (body.totpEnrollmentRequired) {
      const enroll = await app.inject({
        method: 'POST',
        url: '/api/auth/totp/enroll',
        headers: { authorization: `Bearer ${coord}` },
      });
      const secret = (enroll.json() as { secret: string }).secret;
      await app.inject({
        method: 'POST',
        url: '/api/auth/totp/activate',
        headers: { authorization: `Bearer ${coord}` },
        payload: { code: generateOtpCode(secret) },
      });
      const second = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: SAME_ORIGIN,
        payload: {
          identifier: EMAILS.coordinacion,
          password: PASSWORD,
          totpCode: generateOtpCode(secret),
        },
      });
      coord = second.json().accessToken as string;
    }
    coordToken = coord;

    const aprendizLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: SAME_ORIGIN,
      payload: { identifier: EMAILS.aprendiz, password: PASSWORD },
    });
    aprendizToken = aprendizLogin.json().accessToken as string;
    const plainLogin = async (identifier: string): Promise<string> => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: SAME_ORIGIN,
        payload: { identifier, password: PASSWORD },
      });
      return res.json().accessToken as string;
    };
    instructorToken = await plainLogin(EMAILS.instructor);
    lectorFicha1Token = await plainLogin(EMAILS.lectorFicha1);
    lectorFicha2Token = await plainLogin(EMAILS.lectorFicha2);

    const program = await app.inject({
      method: 'POST',
      url: '/api/programs',
      headers: { authorization: `Bearer ${coordToken}` },
      payload: { name: 'Programa M6' },
    });
    const group = await app.inject({
      method: 'POST',
      url: '/api/groups',
      headers: { authorization: `Bearer ${coordToken}` },
      payload: {
        programId: program.json().id,
        code: 'M6-2847',
        journey: 'noche',
      },
    });
    groupId = group.json().id as string;
    for (const index of [1, 2]) {
      const learner = await app.inject({
        method: 'POST',
        url: '/api/learners',
        headers: { authorization: `Bearer ${coordToken}` },
        payload: {
          groupId,
          document: `45000000${index}`,
          fullName: `Aprendiz M6 ${index}`,
          email: `aprendiz.m6.${index}@bienestarpro.local`,
        },
      });
      // Sin consentimiento vigente no se le avisa (D1b, RF-11).
      const consent = await app.inject({
        method: 'POST',
        url: `/api/learners/${learner.json().id}/consents`,
        headers: { authorization: `Bearer ${coordToken}` },
        payload: { policyVersion: 'aviso-privacidad-v1' },
      });
      expect(consent.statusCode).toBe(201);
    }

    // Segunda ficha, de otro programa y de otra jornada, con el aprendiz 3 (SEG-16).
    const program2 = await app.inject({
      method: 'POST',
      url: '/api/programs',
      headers: { authorization: `Bearer ${coordToken}` },
      payload: { name: 'Programa M6 B' },
    });
    program2Id = program2.json().id as string;
    const group2 = await app.inject({
      method: 'POST',
      url: '/api/groups',
      headers: { authorization: `Bearer ${coordToken}` },
      payload: { programId: program2Id, code: 'M6-3999', journey: 'manana' },
    });
    group2Id = group2.json().id as string;
    await app.inject({
      method: 'POST',
      url: '/api/learners',
      headers: { authorization: `Bearer ${coordToken}` },
      payload: {
        groupId: group2Id,
        document: '450000003',
        fullName: 'Aprendiz M6 3',
        email: 'aprendiz.m6.3@bienestarpro.local',
      },
    });
  }, 60_000);

  afterAll(async () => {
    await withContext(async (tx) => {
      await tx`delete from notifications where center_id = ${centerId}`;
      await tx`delete from outbox where center_id = ${centerId}`;
      await tx`delete from publication_metrics where center_id = ${centerId}`;
      await tx`delete from publication_segments where center_id = ${centerId}`;
      await tx`delete from publications where center_id = ${centerId}`;
      await tx`delete from consents where center_id = ${centerId}`;
      await tx`delete from learners where center_id = ${centerId}`;
      await tx`delete from groups where center_id = ${centerId}`;
      await tx`delete from programs where center_id = ${centerId}`;
    });
    await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
    await db.delete(centers).where(inArray(centers.id, [centerId]));
    await app.close();
    await sql.end();
  });

  it('crea, publica y difunde la noticia al segmento (ficha) por el hub', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/publications',
      headers: { authorization: `Bearer ${coordToken}` },
      payload: {
        type: 'noticia',
        title: 'Nueva jornada de salud',
        content: 'La jornada de salud será el viernes en el auditorio.',
        segments: [{ segmentType: 'ficha', segmentValue: groupId }],
      },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().status).toBe('borrador');
    publicationId = created.json().id as string;

    const published = await app.inject({
      method: 'POST',
      url: `/api/publications/${publicationId}/publish`,
      headers: { authorization: `Bearer ${coordToken}` },
    });
    expect(published.statusCode).toBe(200);
    expect(published.json().status).toBe('publicada');
    expect(published.json().recipients).toBe(2);
    expect(published.json().notificationsQueued).toBe(2);

    const republish = await app.inject({
      method: 'POST',
      url: `/api/publications/${publicationId}/publish`,
      headers: { authorization: `Bearer ${coordToken}` },
    });
    expect(republish.statusCode).toBe(409);

    const editPublished = await app.inject({
      method: 'PATCH',
      url: `/api/publications/${publicationId}`,
      headers: { authorization: `Bearer ${coordToken}` },
      payload: { title: 'Cambio tardío' },
    });
    expect(editPublished.statusCode).toBe(409);
  });

  it('valida segmentos (jornada y ficha)', async () => {
    const badJourney = await app.inject({
      method: 'POST',
      url: '/api/publications',
      headers: { authorization: `Bearer ${coordToken}` },
      payload: {
        type: 'noticia',
        title: 'Título válido',
        content: 'Contenido suficientemente largo.',
        segments: [{ segmentType: 'jornada', segmentValue: 'madrugada' }],
      },
    });
    expect(badJourney.statusCode).toBe(400);

    const badGroup = await app.inject({
      method: 'POST',
      url: '/api/publications',
      headers: { authorization: `Bearer ${coordToken}` },
      payload: {
        type: 'noticia',
        title: 'Título válido',
        content: 'Contenido suficientemente largo.',
        segments: [
          {
            segmentType: 'ficha',
            segmentValue: '00000000-0000-4000-8000-000000000000',
          },
        ],
      },
    });
    expect(badGroup.statusCode).toBe(400);
  });

  it('analítica agregada por día (vistas, lecturas y clics sin identidad)', async () => {
    for (const event of ['view', 'view', 'read'] as const) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/publications/${publicationId}/metrics`,
        headers: { authorization: `Bearer ${coordToken}` },
        payload: { event },
      });
      expect(res.statusCode).toBe(200);
    }

    const metrics = await app.inject({
      method: 'GET',
      url: `/api/publications/${publicationId}/metrics`,
      headers: { authorization: `Bearer ${coordToken}` },
    });
    expect(metrics.statusCode).toBe(200);
    const rows = metrics.json() as {
      views: number;
      reads: number;
      clicks: number;
      day: string;
    }[];
    expect(rows).toHaveLength(1);
    expect(rows[0].views).toBe(2);
    expect(rows[0].reads).toBe(1);
    expect(rows[0].clicks).toBe(0);

    const list = await app.inject({
      method: 'GET',
      url: '/api/publications',
      headers: { authorization: `Bearer ${coordToken}` },
    });
    const items = list.json() as { totals: { views: number } }[];
    expect(items[0].totals.views).toBe(2);
  });

  it('cualquier rol autenticado lee, solo coordinación gestiona', async () => {
    const list = await app.inject({
      method: 'GET',
      url: '/api/publications',
      headers: { authorization: `Bearer ${aprendizToken}` },
    });
    expect(list.statusCode).toBe(200);

    const forbidden = await app.inject({
      method: 'POST',
      url: '/api/publications',
      headers: { authorization: `Bearer ${aprendizToken}` },
      payload: {
        type: 'noticia',
        title: 'No permitida',
        content: 'Contenido suficientemente largo.',
      },
    });
    expect(forbidden.statusCode).toBe(403);

    const withoutContext = await sql`select count(*)::int as n from publications`;
    expect(withoutContext[0].n).toBe(0);
  });

  describe('SEG-16 / L8: cada rol recibe solo lo que puede leer', () => {
    const published: Record<string, string> = {};

    const listAs = (token: string) =>
      app.inject({
        method: 'GET',
        url: '/api/publications',
        headers: { authorization: `Bearer ${token}` },
      });
    const titlesOf = (response: { json: () => unknown }): string[] =>
      (response.json() as { title: string }[]).map((item) => item.title).sort();
    const metricAs = (token: string, id: string, event: 'view' | 'read' | 'click' = 'view') =>
      app.inject({
        method: 'POST',
        url: `/api/publications/${id}/metrics`,
        headers: { authorization: `Bearer ${token}` },
        payload: { event },
      });
    const seriesAs = (token: string, id: string) =>
      app.inject({
        method: 'GET',
        url: `/api/publications/${id}/metrics`,
        headers: { authorization: `Bearer ${token}` },
      });

    async function createPublication(
      title: string,
      segments: { segmentType: string; segmentValue: string }[],
      publish: boolean,
    ): Promise<string> {
      const created = await app.inject({
        method: 'POST',
        url: '/api/publications',
        headers: { authorization: `Bearer ${coordToken}` },
        payload: {
          type: 'noticia',
          title,
          content: `Contenido de «${title}» para la prueba.`,
          segments,
        },
      });
      expect(created.statusCode).toBe(201);
      const id = created.json().id as string;
      if (publish) {
        const res = await app.inject({
          method: 'POST',
          url: `/api/publications/${id}/publish`,
          headers: { authorization: `Bearer ${coordToken}` },
        });
        expect(res.statusCode).toBe(200);
      }
      return id;
    }

    it('prepara borrador, publicación general y publicaciones por ficha, jornada y programa', async () => {
      published.borrador = await createPublication('Borrador sin publicar', [], false);
      published.todos = await createPublication('Para todo el centro', [], true);
      published.ficha2 = await createPublication(
        'Solo la ficha 2',
        [{ segmentType: 'ficha', segmentValue: group2Id }],
        true,
      );
      published.noche = await createPublication(
        'Solo jornada noche',
        [{ segmentType: 'jornada', segmentValue: 'noche' }],
        true,
      );
      published.programaB = await createPublication(
        'Solo el programa B',
        [{ segmentType: 'programa', segmentValue: program2Id }],
        true,
      );
      published.ficha1 = publicationId;
    });

    it('gestión ve todo, también el borrador, con segmentos y totales', async () => {
      const res = await listAs(coordToken);
      expect(res.statusCode).toBe(200);
      expect(titlesOf(res)).toEqual(
        expect.arrayContaining([
          'Borrador sin publicar',
          'Nueva jornada de salud',
          'Para todo el centro',
          'Solo jornada noche',
          'Solo el programa B',
          'Solo la ficha 2',
        ]),
      );
      const items = res.json() as {
        title: string;
        status: string;
        totals?: unknown;
        segments: unknown[];
      }[];
      const draft = items.find((item) => item.title === 'Borrador sin publicar');
      expect(draft?.status).toBe('borrador');
      expect(items.every((item) => item.totals !== undefined)).toBe(true);
      expect(items.find((item) => item.title === 'Solo la ficha 2')?.segments).toEqual([
        { segmentType: 'ficha', segmentValue: group2Id },
      ]);
    });

    it('un aprendiz de la ficha 1 (noche) recibe solo lo publicado para él', async () => {
      const res = await listAs(lectorFicha1Token);
      expect(res.statusCode).toBe(200);
      expect(titlesOf(res)).toEqual([
        'Nueva jornada de salud',
        'Para todo el centro',
        'Solo jornada noche',
      ]);
    });

    it('un aprendiz de la ficha 2 (mañana, programa B) recibe lo suyo y no lo de la ficha 1', async () => {
      const res = await listAs(lectorFicha2Token);
      expect(titlesOf(res)).toEqual([
        'Para todo el centro',
        'Solo el programa B',
        'Solo la ficha 2',
      ]);
    });

    it('quien no es aprendiz del centro (instructor, cuenta sin ficha) solo recibe lo dirigido a todos', async () => {
      expect(titlesOf(await listAs(instructorToken))).toEqual(['Para todo el centro']);
      expect(titlesOf(await listAs(aprendizToken))).toEqual(['Para todo el centro']);
    });

    it('quien no gestiona no recibe borradores, totales ni datos internos', async () => {
      for (const token of [lectorFicha1Token, lectorFicha2Token, instructorToken, aprendizToken]) {
        const items = (await listAs(token)).json() as Record<string, unknown>[];
        expect(items.length).toBeGreaterThan(0);
        for (const item of items) {
          expect(item.status).toBe('publicada');
          expect(item).not.toHaveProperty('totals');
          expect(item).not.toHaveProperty('authorId');
          expect(item).not.toHaveProperty('centerId');
        }
      }
    });

    it('el incremento de métricas solo se acepta para quien puede leer esa publicación', async () => {
      // Aprendiz de la ficha 1: su publicación sí; la de la ficha 2, el borrador y la del programa B, no.
      expect((await metricAs(lectorFicha1Token, published.ficha1)).statusCode).toBe(200);
      expect((await metricAs(lectorFicha1Token, published.noche, 'read')).statusCode).toBe(200);
      expect((await metricAs(lectorFicha1Token, published.ficha2)).statusCode).toBe(404);
      expect((await metricAs(lectorFicha1Token, published.programaB)).statusCode).toBe(404);
      expect((await metricAs(lectorFicha1Token, published.borrador)).statusCode).toBe(404);

      // Cuenta sin ficha: solo lo dirigido a todo el centro.
      expect((await metricAs(aprendizToken, published.todos, 'click')).statusCode).toBe(200);
      expect((await metricAs(aprendizToken, published.ficha1)).statusCode).toBe(404);
      expect((await metricAs(instructorToken, published.noche)).statusCode).toBe(404);

      // Gestión conserva su comportamiento: borrador -> 409; publicada -> 200.
      expect((await metricAs(coordToken, published.borrador)).statusCode).toBe(409);
      expect((await metricAs(coordToken, published.ficha2)).statusCode).toBe(200);
    });

    it('los incrementos rechazados no inflan los contadores y la serie diaria es solo de gestión', async () => {
      const totalsOf = async (title: string) =>
        (
          (await listAs(coordToken)).json() as {
            title: string;
            totals: { views: number; reads: number; clicks: number };
          }[]
        ).find((item) => item.title === title)?.totals;

      expect(await totalsOf('Nueva jornada de salud')).toMatchObject({ views: 3, reads: 1, clicks: 0 });
      expect(await totalsOf('Solo jornada noche')).toMatchObject({ views: 0, reads: 1, clicks: 0 });
      expect(await totalsOf('Para todo el centro')).toMatchObject({ views: 0, reads: 0, clicks: 1 });
      // La ficha 2 solo recibió el incremento de gestión: los intentos rechazados no contaron.
      expect(await totalsOf('Solo la ficha 2')).toMatchObject({ views: 1, reads: 0, clicks: 0 });
      expect(await totalsOf('Solo el programa B')).toMatchObject({ views: 0, reads: 0, clicks: 0 });

      for (const token of [lectorFicha1Token, lectorFicha2Token, instructorToken, aprendizToken]) {
        expect((await seriesAs(token, published.ficha1)).statusCode).toBe(403);
      }
      const series = await seriesAs(coordToken, published.ficha1);
      expect(series.statusCode).toBe(200);
      expect((series.json() as { views: number }[]).reduce((sum, row) => sum + row.views, 0)).toBe(3);
    });

    it('SEG-15 (d): un segmento (ficha o programa) de otro centro se rechaza al crear la publicación', async () => {
      const otherCenterId = (
        await db.insert(centers).values({ name: 'Centro M6 ajeno' }).returning()
      )[0].id;
      const inOtherCenter = <T>(
        fn: (tx: postgres.TransactionSql<Record<string, unknown>>) => Promise<T>,
      ): Promise<T> =>
        sql.begin(async (tx) => {
          await tx`select set_config('app.centro_id', ${otherCenterId}, true)`;
          return fn(tx);
        }) as Promise<T>;
      try {
        const foreign = await inOtherCenter(async (tx) => {
          const [program] = await tx`
            insert into programs (center_id, name) values (${otherCenterId}, 'Programa ajeno') returning id`;
          const [group] = await tx`
            insert into groups (center_id, program_id, code, journey)
            values (${otherCenterId}, ${program.id}, 'M6-AJENA', 'tarde') returning id`;
          return { programId: program.id as string, groupId: group.id as string };
        });
        for (const segment of [
          { segmentType: 'ficha', segmentValue: foreign.groupId },
          { segmentType: 'programa', segmentValue: foreign.programId },
        ]) {
          const res = await app.inject({
            method: 'POST',
            url: '/api/publications',
            headers: { authorization: `Bearer ${coordToken}` },
            payload: {
              type: 'noticia',
              title: 'Segmento de otro centro',
              content: 'No debe crearse porque el segmento no existe en este centro.',
              segments: [segment],
            },
          });
          expect(res.statusCode).toBe(400);
        }
        expect(titlesOf(await listAs(coordToken))).not.toContain('Segmento de otro centro');
      } finally {
        await inOtherCenter(async (tx) => {
          await tx`delete from groups where center_id = ${otherCenterId}`;
          await tx`delete from programs where center_id = ${otherCenterId}`;
        });
        await db.delete(centers).where(inArray(centers.id, [otherCenterId]));
      }
    });
  });
});
