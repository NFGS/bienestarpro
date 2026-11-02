import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LocalAiPage from './LocalAiPage';
import { installApiMock } from '../test/api-mock';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const DOC = {
  id: 'd1',
  title: 'Ley 1581 de 2012',
  sourceName: 'ley-1581.txt',
  sourceType: 'txt',
  sizeBytes: 100,
  createdAt: '2026-11-02T00:00:00.000Z',
  chunks: 3,
};

const ANSWER = {
  answer: 'La Ley 1581 protege los datos personales [1].',
  found: true,
  citations: [
    {
      number: 1,
      documentId: 'd1',
      title: 'Ley 1581 de 2012',
      fragment: 'La Ley 1581 protege los datos personales.',
      unit: 'fragmento 1',
    },
  ],
  model: 'qwen3.5:2b',
};

function routes(extra: Record<string, unknown> = {}) {
  return {
    'GET /api/ai/documents': { json: [DOC] },
    'POST /api/ai/query': { json: ANSWER },
    'POST /api/ai/classify': {
      json: { tema: 'permanencia', tono: 'urgente', valido: true },
    },
    ...extra,
  } as Parameters<typeof installApiMock>[0];
}

describe('LocalAiPage (M11)', () => {
  it('consulta la IA y muestra la respuesta con su fuente citada', async () => {
    installApiMock(routes());
    render(<LocalAiPage token="token" role="coordinacion" onBack={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Pregunta'), {
      target: { value: '¿Qué protege la Ley 1581?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Consultar IA Local' }));

    expect((await screen.findAllByText(/La Ley 1581 protege los datos personales/)).length).toBeGreaterThan(0);
    expect(screen.getByText('Fuentes citadas')).toBeTruthy();
    expect(screen.getByText(/Ley 1581 de 2012/)).toBeTruthy();
    expect(screen.getByText(/Modelo local: qwen3\.5:2b/)).toBeTruthy();
  });

  it('muestra el estado NO ENCONTRADO sin inventar una respuesta', async () => {
    installApiMock(routes({
      'POST /api/ai/query': {
        json: { answer: 'NO ENCONTRADO', found: false, citations: [], model: null },
      },
    }));
    render(<LocalAiPage token="token" role="coordinacion" onBack={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Pregunta'), {
      target: { value: '¿Cuál es el artículo 99?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Consultar IA Local' }));

    expect(await screen.findByText('NO ENCONTRADO')).toBeTruthy();
    expect(screen.queryByText('Fuentes citadas')).toBeNull();
  });

  it('lista e indexa documentos de la base local', async () => {
    const mock = installApiMock(routes({
      'POST /api/ai/documents': { json: { id: 'd2', title: 'Nuevo', sourceType: 'txt', chunks: 2 } },
    }));
    render(<LocalAiPage token="token" role="coordinacion" onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Base documental' }));

    expect(await screen.findByText('Ley 1581 de 2012')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Manual de convivencia' },
    });
    fireEvent.change(screen.getByLabelText('Contenido'), {
      target: { value: 'Texto suficiente para indexar el manual.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Indexar documento' }));

    await waitFor(() => expect(mock.callsTo('POST /api/ai/documents')).toHaveLength(1));
    expect(await screen.findByText(/indexado en 2 fragmento/)).toBeTruthy();
  });

  it('clasifica un mensaje en tema y tono', async () => {
    installApiMock(routes());
    render(<LocalAiPage token="token" role="coordinacion" onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clasificar mensaje' }));

    fireEvent.change(screen.getByLabelText('Mensaje'), {
      target: { value: 'Necesito ayuda urgente con mi ficha' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clasificar' }));

    expect(await screen.findByText(/Permanencia/)).toBeTruthy();
    expect(screen.getByText(/Urgente/)).toBeTruthy();
  });

  it('el aprendiz consulta pero no ve la administración documental', async () => {
    const mock = installApiMock(routes());
    render(<LocalAiPage token="token" role="aprendiz" onBack={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Base documental' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clasificar mensaje' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Consultar IA Local' })).toBeTruthy();
    expect(mock.callsTo('GET /api/ai/documents')).toHaveLength(0);
  });
});
