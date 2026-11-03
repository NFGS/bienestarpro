import 'reflect-metadata';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { notifications, outbox, surveyAnswers, surveyResponses, surveys } from '../db/schema';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';
import {
  expectForbiddenWithoutModuleState,
  expectModuleDisabled,
  setModule,
} from '../test-utils/module-gate';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const KEY = 'surveys' as const;

interface SurveyView {
  id: string;
  title: string;
  status: string;
  questions: { id: string; options: { id: string }[] }[];
}

const QUESTIONS = [
  { text: '¿Participaste en la actividad?', type: 'unica', options: [{ label: 'Sí' }, { label: 'No' }] },
  { text: '¿Qué tan satisfecho quedaste?', type: 'escala', scaleMin: 1, scaleMax: 5 },
];

/**
 * ADR-0019 / regla de oro 6: encuestas (M7, `surveys`) con DOS centros. La compuerta cubre tanto la
 * administración como lo que ve y responde el aprendiz.
 */
describe('Compuerta de módulo: encuestas M7 (surveys)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let aDraft: SurveyView;
  let aPublished: SurveyView;
  let bPublished: SurveyView;

  async function createSurvey(center: TestCenter, title: string, publish: boolean): Promise<SurveyView> {
    const coord = center.users.coordinacion;
    const created = await ctx.call(coord, 'POST', '/api/surveys', {
      title,
      description: `Descripción de «${title}»`,
      anonymous: false,
      questions: QUESTIONS,
    });
    expect(created.statusCode, created.body).toBe(201);
    const survey = created.json() as SurveyView;
    if (publish) {
      const published = await ctx.call(coord, 'POST', `/api/surveys/${survey.id}/publish`);
      expect(published.statusCode, published.body).toBe(200);
    }
    return survey;
  }

  const answersFor = (survey: SurveyView) => [
    { questionId: survey.questions[0].id, optionIds: [survey.questions[0].options[0].id] },
    { questionId: survey.questions[1].id, scaleValue: 4 },
  ];

  const idsOf = async (center: TestCenter, role: 'coordinacion' | 'aprendiz', url: string): Promise<string[]> => {
    const res = await ctx.call(center.users[role], 'GET', url);
    expect(res.statusCode, `${center.key} ${role} ${url}: ${res.body.slice(0, 160)}`).toBe(200);
    return (res.json() as { id: string }[]).map((row) => row.id).sort();
  };

  const rowsIn = (
    center: TestCenter,
    table: typeof surveys | typeof surveyResponses | typeof surveyAnswers | typeof notifications | typeof outbox,
  ) => ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'mod-surveys', learnerConsent: true });
    ({ A, B } = ctx);
    aDraft = await createSurvey(A, 'Encuesta borrador de A', false);
    aPublished = await createSurvey(A, 'Encuesta publicada de A', true);
    bPublished = await createSurvey(B, 'Encuesta publicada de B', true);
    const answered = await ctx.call(A.users.aprendiz, 'POST', `/api/surveys/${aPublished.id}/responses`, {
      answers: answersFor(aPublished),
    });
    expect(answered.statusCode, answered.body).toBe(200);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('está activo por defecto: la gestión lista las suyas y el aprendiz, las publicadas de su ficha', async () => {
    expect(await idsOf(A, 'coordinacion', '/api/surveys')).toEqual([aDraft.id, aPublished.id].sort());
    expect(await idsOf(A, 'aprendiz', '/api/surveys/available')).toEqual([aPublished.id]);
    expect(await idsOf(B, 'aprendiz', '/api/surveys/available')).toEqual([bPublished.id]);
  });

  it('apagado en A: todas sus rutas responden 403 MODULE_DISABLED exacto, también las del aprendiz', async () => {
    await setModule(ctx, A.id, KEY, false);
    const coord = A.users.coordinacion;
    const managed = [
      ['GET', '/api/surveys', undefined],
      ['POST', '/api/surveys', { title: 'Nueva', description: 'x', anonymous: false, questions: QUESTIONS }],
      ['GET', `/api/surveys/${aPublished.id}`, undefined],
      ['PATCH', `/api/surveys/${aDraft.id}`, { title: 'Otro título' }],
      ['POST', `/api/surveys/${aDraft.id}/publish`, undefined],
      ['GET', `/api/surveys/${aPublished.id}/results`, undefined],
      ['GET', `/api/surveys/${aPublished.id}/results/export`, undefined],
    ] as const;
    for (const [method, url, payload] of managed) {
      expectModuleDisabled(`coordinación: ${method} ${url}`, await ctx.call(coord, method, url, payload), KEY);
    }
    const learner = A.users.aprendiz;
    expectModuleDisabled('aprendiz: GET /available', await ctx.call(learner, 'GET', '/api/surveys/available'), KEY);
    expectModuleDisabled(
      'aprendiz: POST responses',
      await ctx.call(learner, 'POST', `/api/surveys/${aPublished.id}/responses`, { answers: answersFor(aPublished) }),
      KEY,
    );
  });

  it('sigue funcionando en B (el estado es por centro): se responde y se ven resultados', async () => {
    expect(await idsOf(B, 'coordinacion', '/api/surveys')).toEqual([bPublished.id]);
    const answered = await ctx.call(B.users.aprendiz, 'POST', `/api/surveys/${bPublished.id}/responses`, {
      answers: answersFor(bPublished),
    });
    expect(answered.statusCode, answered.body).toBe(200);
    const results = await ctx.call(B.users.coordinacion, 'GET', `/api/surveys/${bPublished.id}/results`);
    expect(results.statusCode, results.body).toBe(200);
  });

  it('los datos de A se conservan mientras está apagado y lo rechazado no crea, responde ni difunde nada', async () => {
    const before = {
      surveys: await rowsIn(A, surveys),
      responses: await rowsIn(A, surveyResponses),
      answers: await rowsIn(A, surveyAnswers),
      notifications: await rowsIn(A, notifications),
      outbox: await rowsIn(A, outbox),
    };
    expect(before.surveys).toBe(2);
    expect(before.responses).toBe(1);
    await ctx.call(A.users.coordinacion, 'POST', '/api/surveys', { title: 'No debe crearse', description: 'x', anonymous: false, questions: QUESTIONS });
    await ctx.call(A.users.coordinacion, 'POST', `/api/surveys/${aDraft.id}/publish`);
    await ctx.call(A.users.aprendiz, 'POST', `/api/surveys/${aPublished.id}/responses`, { answers: answersFor(aPublished) });
    expect({
      surveys: await rowsIn(A, surveys),
      responses: await rowsIn(A, surveyResponses),
      answers: await rowsIn(A, surveyAnswers),
      notifications: await rowsIn(A, notifications),
      outbox: await rowsIn(A, outbox),
    }).toEqual(before);
    const states = await ctx.inTenant(A, (tx) => tx.select({ id: surveys.id, status: surveys.status }).from(surveys));
    expect(states.find((row) => row.id === aDraft.id)?.status).toBe('borrador');
  });

  it('reactivarlo en A devuelve las mismas encuestas y la respuesta, y permite publicar de nuevo', async () => {
    await setModule(ctx, A.id, KEY, true);
    expect(await idsOf(A, 'coordinacion', '/api/surveys')).toEqual([aDraft.id, aPublished.id].sort());
    expect(await idsOf(A, 'aprendiz', '/api/surveys/available')).toEqual([aPublished.id]);
    const detail = await ctx.call(A.users.coordinacion, 'GET', `/api/surveys/${aPublished.id}`);
    expect(detail.statusCode, detail.body).toBe(200);
    expect(detail.json()).toMatchObject({ id: aPublished.id, totalResponses: 1 });
    const published = await ctx.call(A.users.coordinacion, 'POST', `/api/surveys/${aDraft.id}/publish`);
    expect(published.statusCode, published.body).toBe(200);
  });

  it('un rol sin permiso recibe el 403 de siempre SIN MODULE_DISABLED, con el módulo activo y con el módulo apagado', async () => {
    for (const state of ['activo', 'apagado'] as const) {
      if (state === 'apagado') {
        await setModule(ctx, A.id, KEY, false);
      }
      for (const role of ['aprendiz', 'vocero', 'instructor', 'auxiliar', 'cafeteria', 'porteria'] as const) {
        for (const [method, url, payload] of [
          ['GET', '/api/surveys', undefined],
          ['POST', '/api/surveys', { title: 'No autorizada', description: 'x', anonymous: false, questions: QUESTIONS }],
          ['GET', `/api/surveys/${aPublished.id}`, undefined],
          ['PATCH', `/api/surveys/${aDraft.id}`, { title: 'No autorizada' }],
          ['POST', `/api/surveys/${aDraft.id}/publish`, undefined],
          ['GET', `/api/surveys/${aPublished.id}/results`, undefined],
          ['GET', `/api/surveys/${aPublished.id}/results/export`, undefined],
        ] as const) {
          expectForbiddenWithoutModuleState(
            `${role} con el módulo ${state}: ${method} ${url}`,
            await ctx.call(A.users[role], method, url, payload),
            KEY,
          );
        }
      }
      const anonymous = await ctx.call(null, 'GET', '/api/surveys/available');
      expect(anonymous.statusCode).toBe(401);
      expect(anonymous.body).not.toContain('MODULE_DISABLED');
    }
    await setModule(ctx, A.id, KEY, true);
  });
});
