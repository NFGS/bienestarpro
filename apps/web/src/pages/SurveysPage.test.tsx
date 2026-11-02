import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SurveysPage from './SurveysPage';
import { installApiMock } from '../test/api-mock';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mockFetch(routes: Record<string, unknown>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const path = new URL(url, 'http://localhost').pathname;
      const body = routes[path];
      if (body === undefined) {
        return Promise.resolve({
          ok: false,
          json: async () => ({ message: 'No encontrado' }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => body });
    }),
  );
}

describe('SurveysPage', () => {
  it('lista las encuestas con estado, anonimato y totales', async () => {
    mockFetch({
      '/api/surveys': [
        {
          id: 's1',
          title: 'Pulso de bienestar',
          description: 'Cuéntanos cómo te sientes.',
          anonymous: true,
          status: 'publicada',
          minResponses: 3,
          publishedAt: '2026-11-01T00:00:00Z',
          createdAt: '2026-11-01T00:00:00Z',
          questionCount: 2,
          totalResponses: 4,
          segments: [],
        },
      ],
      '/api/groups': [],
      '/api/programs': [],
    });

    render(<SurveysPage token="token" onBack={vi.fn()} />);

    expect(await screen.findByText('Pulso de bienestar')).toBeTruthy();
    expect(screen.getByText('Publicada')).toBeTruthy();
    expect(screen.getByText('Anónima')).toBeTruthy();
    expect(
      screen.getByText(/2 preguntas · 4\s+respuestas/),
    ).toBeTruthy();
  });

  it('muestra el estado vacío cuando no hay encuestas', async () => {
    mockFetch({ '/api/surveys': [], '/api/groups': [], '/api/programs': [] });

    render(<SurveysPage token="token" onBack={vi.fn()} />);

    expect(
      await screen.findByText('Aún no hay encuestas creadas.'),
    ).toBeTruthy();
  });
});

describe('SurveysPage: cierre y anonimato (SEG-06)', () => {
  const baseSurvey = {
    id: 's1',
    title: 'Pulso de bienestar',
    description: 'Cuéntanos cómo te sientes.',
    anonymous: true,
    minResponses: 5,
    publishedAt: '2026-11-01T00:00:00Z',
    createdAt: '2026-11-01T00:00:00Z',
    questionCount: 1,
    totalResponses: 5,
    segments: [],
  };

  function results(overrides: Record<string, unknown> = {}) {
    return {
      survey: {
        id: 's1',
        title: 'Pulso de bienestar',
        description: 'Cuéntanos cómo te sientes.',
        anonymous: true,
        status: 'cerrada',
        minResponses: 5,
        publishedAt: '2026-11-01T00:00:00Z',
      },
      totalResponses: 5,
      questions: [],
      segments: [],
      hiddenSegments: 0,
      available: true,
      reason: null,
      ...overrides,
    };
  }

  it('pide cerrar la encuesta antes de mostrar resultados anónimos', async () => {
    installApiMock({
      'GET /api/surveys': { json: [{ ...baseSurvey, status: 'publicada' }] },
      'GET /api/groups': { json: [] },
      'GET /api/programs': { json: [] },
      'GET /api/surveys/s1/results': {
        json: results({ available: false, reason: 'open', totalResponses: 0 }),
      },
    });

    render(<SurveysPage token="token" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Resultados' }));

    expect(
      await screen.findByText('Los resultados se mostrarán cuando cierres la encuesta.'),
    ).toBeTruthy();
  });

  it('muestra «Otros» para el segmento fusionado, nunca «Ficha null»', async () => {
    installApiMock({
      'GET /api/surveys': { json: [{ ...baseSurvey, status: 'cerrada' }] },
      'GET /api/groups': { json: [] },
      'GET /api/programs': { json: [] },
      'GET /api/surveys/s1/results': {
        json: results({
          hiddenSegments: 2,
          segments: [
            {
              groupId: null,
              groupCode: null,
              journey: null,
              responses: 5,
              questions: [],
            },
          ],
        }),
      },
    });

    render(<SurveysPage token="token" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Resultados' }));

    expect(await screen.findByText(/Otros \(fichas fusionadas\)/)).toBeTruthy();
    expect(screen.queryByText(/Ficha null/)).toBeNull();
    expect(screen.getByText(/2 ficha\(s\) agrupadas en «Otros»/)).toBeTruthy();
  });

  it('cierra la encuesta y refresca el estado de la lista', async () => {
    const mock = installApiMock({
      'GET /api/surveys': [
        { json: [{ ...baseSurvey, status: 'publicada' }] },
        { json: [{ ...baseSurvey, status: 'cerrada' }] },
      ],
      'GET /api/groups': { json: [] },
      'GET /api/programs': { json: [] },
      'POST /api/surveys/s1/close': { json: { id: 's1', status: 'cerrada' } },
    });

    render(<SurveysPage token="token" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar encuesta' }));

    expect(await screen.findByText('Cerrada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cerrar encuesta' })).toBeNull();
    expect(mock.callsTo('POST /api/surveys/s1/close')).toHaveLength(1);
  });
});
