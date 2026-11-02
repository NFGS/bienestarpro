import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';

/**
 * Prueba de humo REAL de M11. No usa dobles: exige el sidecar en `AI_SIDECAR_URL` y Ollama con
 * `AI_MODEL` cargado. Se ejecuta solo con `AI_REAL=1` para no hacer lenta la suite normal:
 *
 *   AI_REAL=1 AI_SIDECAR_URL=http://127.0.0.1:3002 \
 *     pnpm --filter @bienestarpro/api exec vitest run src/local-ai/local-ai.real-rag.integration.spec.ts
 */
const enabled = process.env.AI_REAL === '1';
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

describe.runIf(enabled)('M11 RAG real (sidecar + Ollama + pgvector)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'm11-real', enableModules: ['local_ai'] });
    ({ A } = ctx);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('indexa un texto real, recupera el fragmento y responde citándolo', async () => {
    const content =
      'La Ley 1581 de 2012 tiene por objeto desarrollar el derecho constitucional que tienen ' +
      'todas las personas a conocer, actualizar y rectificar las informaciones que se hayan ' +
      'recogido sobre ellas en bases de datos o archivos. La ley protege los datos personales ' +
      'de los aprendices y exige consentimiento informado para su tratamiento.';

    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/ai/documents', {
      title: 'Ley 1581 de 2012 — extracto',
      sourceName: 'ley-1581.txt',
      sourceType: 'txt',
      content,
    });
    expect(created.statusCode, created.body).toBe(201);
    expect((created.json() as { chunks: number }).chunks).toBeGreaterThan(0);

    const answer = await ctx.call(A.users.aprendiz, 'POST', '/api/ai/query', {
      question: '¿Qué protege la Ley 1581 de 2012?',
    });
    expect(answer.statusCode, answer.body).toBe(200);
    const body = answer.json() as {
      answer: string;
      found: boolean;
      citations: { title: string; fragment: string }[];
    };
    expect(body.found, body.answer).toBe(true);
    expect(body.answer).not.toBe('NO ENCONTRADO');
    expect(body.citations.length).toBeGreaterThan(0);
    expect(body.citations[0]!.title).toContain('Ley 1581');
    expect(body.citations[0]!.fragment).toContain('datos personales');
  });
});
