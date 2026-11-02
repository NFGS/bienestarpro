import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AiSidecarClient } from './ai-sidecar.client';
import {
  createTwoCenters,
  type TestCenter,
  type TwoCenters,
} from '../test-utils/two-centers';

const CONTENT =
  'La Ley 1581 de 2012 protege los datos personales de los aprendices. ' +
  'El Decreto 1377 de 2013 reglamenta el tratamiento y exige consentimiento. ' +
  'La coordinación debe custodiar la información y limitar su acceso.';

/** Sidecar determinista: vectores de 1024 dimensiones y respuestas con cita. */
class FakeSidecar extends AiSidecarClient {
  calls: string[] = [];

  override embeddings(texts: string[]): Promise<{ vectors: number[][] }> {
    this.calls.push('embeddings');
    return Promise.resolve({
      vectors: texts.map((_text, index) =>
        Array.from({ length: 1024 }, (_value, position) =>
          ((index + 1) * (position + 1)) % 7,
        ),
      ),
    });
  }

  override chunks(text: string): Promise<{ chunks: string[]; tokens: number[] }> {
    this.calls.push('chunks');
    return Promise.resolve({
      chunks: [text],
      tokens: [Math.max(1, Math.floor(text.length / 4))],
    });
  }

  override generate(): Promise<{
    answer: string;
    citations: number[];
    found: boolean;
  }> {
    this.calls.push('generate');
    return Promise.resolve({
      answer: 'La Ley 1581 protege los datos personales [1].',
      citations: [1],
      found: true,
    });
  }

  override classify(): Promise<{
    tema: string | null;
    tono: string | null;
    valido: boolean;
  }> {
    this.calls.push('classify');
    return Promise.resolve({ tema: 'permanencia', tono: 'neutro', valido: true });
  }

  override extract(): Promise<{ text: string; source_type: string }> {
    this.calls.push('extract');
    return Promise.resolve({ text: CONTENT, source_type: 'html' });
  }
}

describe('M11 IA Local: documentos, RAG, aislamiento y compuerta', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  const fake = new FakeSidecar();

  beforeAll(async () => {
    ctx = await createTwoCenters({
      tag: 'm11',
      enableModules: ['local_ai'],
      configure: (builder) =>
        builder.overrideProvider(AiSidecarClient).useValue(fake),
    });
    ({ A, B } = ctx);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('sin documentos responde NO ENCONTRADO sin llamar al modelo', async () => {
    const res = await ctx.call(A.users.coordinacion, 'POST', '/api/ai/query', {
      question: '¿Qué dice la Ley 1581?',
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ answer: 'NO ENCONTRADO', found: false, citations: [] });
    expect(fake.calls).not.toContain('generate');
  });

  it('indexa un documento, lista la base y responde con cita del fragmento', async () => {
    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/ai/documents', {
      title: 'Ley 1581 de 2012',
      sourceType: 'txt',
      content: CONTENT,
    });
    expect(created.statusCode, created.body).toBe(201);
    const document = created.json() as { id: string; chunks: number };
    expect(document.chunks).toBe(1);

    const list = await ctx.call(A.users.coordinacion, 'GET', '/api/ai/documents');
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json()).toMatchObject([
      { id: document.id, title: 'Ley 1581 de 2012', chunks: 1 },
    ]);

    const answer = await ctx.call(A.users.aprendiz, 'POST', '/api/ai/query', {
      question: '¿Qué protege la Ley 1581?',
    });
    expect(answer.statusCode, answer.body).toBe(200);
    expect(answer.json()).toMatchObject({
      found: true,
      answer: expect.stringContaining('[1]'),
      citations: [
        expect.objectContaining({
          number: 1,
          documentId: document.id,
          title: 'Ley 1581 de 2012',
        }),
      ],
    });
  });

  it('un documento duplicado en el centro responde 409', async () => {
    const again = await ctx.call(A.users.coordinacion, 'POST', '/api/ai/documents', {
      title: 'Copia de la Ley',
      sourceType: 'txt',
      content: CONTENT,
    });
    expect(again.statusCode).toBe(409);
    expect(again.json().message).toContain('ya está indexado');
  });

  it('el aprendiz puede consultar pero no administrar la base documental', async () => {
    const docs = await ctx.call(A.users.aprendiz, 'GET', '/api/ai/documents');
    expect(docs.statusCode).toBe(403);

    const classified = await ctx.call(A.users.aprendiz, 'POST', '/api/ai/classify', {
      text: 'Necesito ayuda con mi ficha',
    });
    expect(classified.statusCode).toBe(403);
  });

  it('clasifica y audita sin devolver el texto', async () => {
    const res = await ctx.call(A.users.coordinacion, 'POST', '/api/ai/classify', {
      text: 'Necesito ayuda urgente con mi ficha',
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ tema: 'permanencia', tono: 'neutro', valido: true });
    expect(JSON.stringify(res.json())).not.toContain('Necesito ayuda');
  });

  it('el documento no se filtra al otro centro (RLS) y su eliminación es local', async () => {
    const listB = await ctx.call(B.users.coordinacion, 'GET', '/api/ai/documents');
    expect(listB.json()).toEqual([]);

    const queryB = await ctx.call(B.users.aprendiz, 'POST', '/api/ai/query', {
      question: '¿Qué protege la Ley 1581?',
    });
    expect(queryB.json()).toMatchObject({ found: false, answer: 'NO ENCONTRADO' });

    const doc = (await ctx.call(A.users.coordinacion, 'GET', '/api/ai/documents')).json()[0];
    const removedByB = await ctx.call(B.users.coordinacion, 'DELETE', `/api/ai/documents/${doc.id}`);
    expect(removedByB.statusCode).toBe(404);

    const removed = await ctx.call(A.users.coordinacion, 'DELETE', `/api/ai/documents/${doc.id}`);
    expect(removed.statusCode, removed.body).toBe(200);
    expect((await ctx.call(A.users.coordinacion, 'GET', '/api/ai/documents')).json()).toEqual([]);
  });

  it('con el módulo apagado responde MODULE_DISABLED incluso al rol permitido', async () => {
    const off = await ctx.call(ctx.regionalSuperadmin, 'PUT', `/api/centers/${A.id}/modules/local_ai`, {
      enabled: false,
    });
    expect(off.statusCode, off.body).toBe(200);
    const res = await ctx.call(A.users.coordinacion, 'POST', '/api/ai/query', {
      question: '¿Qué dice la Ley?',
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: 'MODULE_DISABLED', module: 'local_ai' });
  });
});

describe('M11 IA Local: privacidad de la base documental', () => {
  it('rechaza un documento con correo o teléfono evidente', async () => {
    const ctx = await createTwoCenters({ tag: 'm11-pii', enableModules: ['local_ai'] });
    const { A } = ctx;
    try {
      const withEmail = await ctx.call(
        A.users.coordinacion,
        'POST',
        '/api/ai/documents',
        {
          title: 'Listado con datos',
          sourceType: 'txt',
          content: 'Contacto: aprendice@example.com y teléfono 3001234567. Texto suficiente.',
        },
      );
      expect(withEmail.statusCode).toBe(400);
      expect(withEmail.json().message).toContain('datos personales');
      const withDocument = await ctx.call(A.users.coordinacion, 'POST', '/api/ai/documents', {
        title: 'Listado con documento',
        sourceType: 'txt',
        content: 'Documento de identificación: 1234567890. Texto suficiente para indexar.',
      });
      expect(withDocument.statusCode).toBe(400);
      expect(withDocument.json().message).toContain('datos personales');
    } finally {
      await ctx.cleanup();
    }
  });
});
