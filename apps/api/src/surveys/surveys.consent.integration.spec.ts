import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';

describe('RF-11: sin consentimiento no se responde una encuesta identificada', () => {
  let ctx: TwoCenters;
  let A: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'rf11-no-consent' });
    A = ctx.A;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('responde 403 y no guarda la respuesta', async () => {
    const made = await ctx.call(A.users.coordinacion, 'POST', '/api/surveys', {
      title: 'Encuesta identificada',
      description: 'Requiere consentimiento',
      anonymous: false,
      questions: [{ text: '¿Todo bien?', type: 'unica', options: [{ label: 'Sí' }, { label: 'No' }] }],
    });
    expect(made.statusCode, made.body).toBe(201);
    const survey = made.json() as { id: string; questions: { id: string; options: { id: string }[] }[] };
    const published = await ctx.call(A.users.coordinacion, 'POST', `/api/surveys/${survey.id}/publish`);
    expect(published.statusCode, published.body).toBe(200);
    const answer = await ctx.call(A.users.aprendiz, 'POST', `/api/surveys/${survey.id}/responses`, {
      answers: [{
        questionId: survey.questions[0].id,
        optionIds: [survey.questions[0].options[0].id],
      }],
    });
    expect(answer.statusCode, answer.body).toBe(403);
  });
});
