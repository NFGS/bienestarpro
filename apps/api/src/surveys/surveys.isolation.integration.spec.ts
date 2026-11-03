import 'reflect-metadata';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { surveyAnswers, surveyResponses } from '../db/schema';
import {
  createTwoCenters,
  expectDenied,
  expectNoLeak,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

interface SurveyView {
  id: string;
  title: string;
  status: string;
  totalResponses: number;
  segments: { segmentType: string; segmentValue: string }[];
  questions: { id: string; options: { id: string }[] }[];
}

/**
 * SEG-15 / L12: encuestas (M7: definición, respuestas y resultados) entre DOS centros. No se
 * edita el servicio de encuestas (lo toca el paquete D2): aquí solo se demuestra el aislamiento.
 */
describe('Aislamiento entre centros: encuestas M7', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let bPublished: SurveyView;
  let bDraft: SurveyView;
  let aPublished: SurveyView;
  let aDraft: SurveyView;
  let needles: string[];

  const QUESTIONS = [
    { text: '¿Participaste en la actividad?', type: 'unica', options: [{ label: 'Sí' }, { label: 'No' }] },
    { text: '¿Qué tan satisfecho quedaste?', type: 'escala', scaleMin: 1, scaleMax: 5 },
  ];

  async function createSurvey(
    center: TestCenter,
    title: string,
    options: { anonymous: boolean; publish: boolean },
  ): Promise<SurveyView> {
    const coord = center.users.coordinacion;
    const created = await ctx.call(coord, 'POST', '/api/surveys', {
      title,
      description: `Descripción de «${title}»`,
      anonymous: options.anonymous,
      questions: QUESTIONS,
    });
    expect(created.statusCode, created.body).toBe(201);
    const survey = created.json() as SurveyView;
    if (options.publish) {
      const published = await ctx.call(coord, 'POST', `/api/surveys/${survey.id}/publish`);
      expect(published.statusCode, published.body).toBe(200);
    }
    return survey;
  }

  /** Respuesta válida a las preguntas de `survey`. */
  const answersFor = (survey: SurveyView) => [
    { questionId: survey.questions[0].id, optionIds: [survey.questions[0].options[0].id] },
    { questionId: survey.questions[1].id, scaleValue: 4 },
  ];

  const viewOf = async (center: TestCenter, id: string): Promise<SurveyView> => {
    const res = await ctx.call(center.users.coordinacion, 'GET', `/api/surveys/${id}`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as SurveyView;
  };

  const countIn = (center: TestCenter, table: typeof surveyResponses | typeof surveyAnswers) =>
    ctx.inTenant(center, async (tx) => (await tx.select({ n: count() }).from(table))[0].n);

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'iso-surveys', learnerConsent: true });
    ({ A, B } = ctx);
    bPublished = await createSurvey(B, 'Encuesta publicada de B', { anonymous: true, publish: true });
    bDraft = await createSurvey(B, 'Encuesta borrador de B', { anonymous: false, publish: false });
    aPublished = await createSurvey(A, 'Encuesta publicada de A', { anonymous: false, publish: true });
    aDraft = await createSurvey(A, 'Encuesta borrador de A', { anonymous: false, publish: false });

    // Una respuesta real de B (anónima): el resultado de B vale 1 respuesta.
    const answered = await ctx.call(
      B.users.aprendiz,
      'POST',
      `/api/surveys/${bPublished.id}/responses`,
      { answers: answersFor(bPublished) },
    );
    expect(answered.statusCode, answered.body).toBe(200);

    needles = [
      ...B.needles,
      bPublished.id,
      bDraft.id,
      'publicada de B',
      'borrador de B',
      ...bPublished.questions.flatMap((question) => [question.id, ...question.options.map((o) => o.id)]),
      ...bDraft.questions.flatMap((question) => [question.id, ...question.options.map((o) => o.id)]),
    ];
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('cada centro lista solo sus encuestas; las disponibles del aprendiz son las de su centro', async () => {
    const own = await ctx.call(A.users.coordinacion, 'GET', '/api/surveys');
    expectNoLeak('encuestas de A', own, needles);
    expect((own.json() as SurveyView[]).map((survey) => survey.id).sort()).toEqual(
      [aPublished.id, aDraft.id].sort(),
    );

    for (const [center, expected] of [
      [A, aPublished],
      [B, bPublished],
    ] as const) {
      const available = await ctx.call(center.users.aprendiz, 'GET', '/api/surveys/available');
      expect(available.statusCode).toBe(200);
      expect((available.json() as { id: string }[]).map((survey) => survey.id)).toEqual([expected.id]);
    }
    expectNoLeak(
      'encuestas disponibles para el aprendiz de A',
      await ctx.call(A.users.aprendiz, 'GET', '/api/surveys/available'),
      needles,
    );
  });

  it('A no lee la definición, los resultados ni el CSV de una encuesta de B (404)', async () => {
    for (const actor of [A.users.coordinacion, A.users.superadmin]) {
      for (const suffix of ['', '/results', '/results/export']) {
        expectDenied(
          `${actor.role} de A: GET /surveys/<B>${suffix}`,
          await ctx.call(actor, 'GET', `/api/surveys/${bPublished.id}${suffix}`),
          needles,
        );
      }
    }
    // Control: B sí lee su propio resultado (200), aunque la encuesta anónima siga abierta y por
    // tanto el agregado esté suprimido (SEG-06); el 404 de A no es vacuidad.
    const results = await ctx.call(B.users.coordinacion, 'GET', `/api/surveys/${bPublished.id}/results`);
    expect(results.statusCode).toBe(200);
    expect(results.json()).toMatchObject({
      totalResponses: 0,
      available: false,
      reason: 'open',
    });
  });

  it('A no edita ni publica el borrador de B, y no puede congelarlo ni alterarlo', async () => {
    const coord = A.users.coordinacion;
    const before = await viewOf(B, bDraft.id);
    expectDenied(
      'PATCH de la encuesta de B',
      await ctx.call(coord, 'PATCH', `/api/surveys/${bDraft.id}`, {
        title: 'Título secuestrado',
        questions: [{ text: 'Pregunta inyectada', type: 'escala' }],
      }),
      needles,
    );
    expectDenied(
      'publicar el borrador de B',
      await ctx.call(coord, 'POST', `/api/surveys/${bDraft.id}/publish`),
      needles,
    );
    expectDenied(
      'PATCH de la publicada de B',
      await ctx.call(coord, 'PATCH', `/api/surveys/${bPublished.id}`, { title: 'Título secuestrado' }),
      needles,
    );
    const after = await viewOf(B, bDraft.id);
    expect(after).toEqual(before);
    expect(after.status).toBe('borrador');
  });

  it('A no responde una encuesta de B y no agrega respuestas ni respuestas parciales en B', async () => {
    const responsesBefore = await countIn(B, surveyResponses);
    const answersBefore = await countIn(B, surveyAnswers);
    for (const actor of [A.users.aprendiz, A.users.coordinacion, A.users.vocero]) {
      expectDenied(
        `${actor.role} de A responde la encuesta de B`,
        await ctx.call(actor, 'POST', `/api/surveys/${bPublished.id}/responses`, {
          answers: answersFor(bPublished),
        }),
        needles,
      );
    }
    expect(await countIn(B, surveyResponses)).toBe(responsesBefore);
    expect(await countIn(B, surveyAnswers)).toBe(answersBefore);
    expect((await viewOf(B, bPublished.id)).totalResponses).toBe(1);
  });

  it('en una encuesta de A no se aceptan preguntas ni opciones que son de B (400)', async () => {
    const aprendiz = A.users.aprendiz;
    const foreignQuestion = await ctx.call(aprendiz, 'POST', `/api/surveys/${aPublished.id}/responses`, {
      answers: [
        ...answersFor(aPublished),
        { questionId: bPublished.questions[0].id, optionIds: [bPublished.questions[0].options[0].id] },
      ],
    });
    expectDenied('pregunta de B dentro de una encuesta de A', foreignQuestion, needles, [400]);

    const foreignOption = await ctx.call(aprendiz, 'POST', `/api/surveys/${aPublished.id}/responses`, {
      answers: [
        { questionId: aPublished.questions[0].id, optionIds: [bPublished.questions[0].options[0].id] },
        { questionId: aPublished.questions[1].id, scaleValue: 3 },
      ],
    });
    expectDenied('opción de B en una pregunta de A', foreignOption, needles, [400]);
    expect((await viewOf(A, aPublished.id)).totalResponses).toBe(0);

    // Control: la respuesta correcta de A se acepta.
    const ok = await ctx.call(aprendiz, 'POST', `/api/surveys/${aPublished.id}/responses`, {
      answers: answersFor(aPublished),
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect((await viewOf(A, aPublished.id)).totalResponses).toBe(1);
    expect((await viewOf(B, bPublished.id)).totalResponses).toBe(1);
  });

  it('A no puede dirigir una encuesta a una ficha ni a un programa de B (400): ni al crear ni al editar', async () => {
    const coord = A.users.coordinacion;
    const surveysBefore = ((await ctx.call(coord, 'GET', '/api/surveys')).json() as SurveyView[]).length;
    for (const segment of [
      { segmentType: 'ficha', segmentValue: B.groupId },
      { segmentType: 'programa', segmentValue: B.programId },
    ]) {
      expectDenied(
        `crear con segmento ${segment.segmentType} de B`,
        await ctx.call(coord, 'POST', '/api/surveys', {
          title: 'Encuesta cruzada',
          description: 'Dirigida a otro centro',
          anonymous: false,
          questions: QUESTIONS,
          segments: [segment],
        }),
        needles,
        [400],
      );
      expectDenied(
        `editar con segmento ${segment.segmentType} de B`,
        await ctx.call(coord, 'PATCH', `/api/surveys/${aDraft.id}`, { segments: [segment] }),
        needles,
        [400],
      );
    }
    expect(((await ctx.call(coord, 'GET', '/api/surveys')).json() as SurveyView[]).length).toBe(surveysBefore);
    expect((await viewOf(A, aDraft.id)).segments).toEqual([]);
  });

  it('sentido inverso: B no alcanza las encuestas de A', async () => {
    const coord = B.users.coordinacion;
    for (const suffix of ['', '/results', '/results/export']) {
      expectDenied(
        `B: GET /surveys/<A>${suffix}`,
        await ctx.call(coord, 'GET', `/api/surveys/${aPublished.id}${suffix}`),
        A.needles,
      );
    }
    expectDenied(
      'B publica el borrador de A',
      await ctx.call(coord, 'POST', `/api/surveys/${aDraft.id}/publish`),
      A.needles,
    );
    expect((await viewOf(A, aDraft.id)).status).toBe('borrador');
  });

  it('escalada: quien en A no gestiona recibe 403 en definición, resultados y CSV de la encuesta de B', async () => {
    for (const role of ['auxiliar', 'instructor', 'aprendiz', 'vocero', 'cafeteria', 'porteria'] as const) {
      const actor = A.users[role];
      for (const suffix of ['', '/results', '/results/export']) {
        expectDenied(
          `${role} de A: GET /surveys/<B>${suffix}`,
          await ctx.call(actor, 'GET', `/api/surveys/${bPublished.id}${suffix}`),
          needles,
          [403],
        );
      }
    }
    // Quien no es aprendiz (sin ficha vinculada por correo) no recibe encuestas disponibles.
    for (const role of ['auxiliar', 'instructor', 'vocero', 'cafeteria', 'porteria'] as const) {
      const available = await ctx.call(A.users[role], 'GET', '/api/surveys/available');
      expectNoLeak(`disponibles para ${role} de A`, available, needles);
      expect(available.json(), role).toEqual([]);
    }
  });
});
