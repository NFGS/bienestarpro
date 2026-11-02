import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ReportsPage from './ReportsPage';
import { installApiMock } from '../test/api-mock';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SUMMARY = {
  generatedAt: '2026-11-02T12:00:00.000Z',
  centerId: 'c1',
  learners: { total: 25, active: 23 },
  groups: { total: 3, active: 3 },
  programs: { total: 2, active: 2 },
  users: { total: 10, active: 9 },
  consents: { total: 20, active: 18 },
  publications: { total: 4, published: 3 },
  surveys: { total: 2, published: 1, responses: 12 },
  meetings: { total: 5, scheduled: 2, completed: 3, upcoming: 1 },
  notifications: { total: 40, sent: 36, failed: 4 },
  ai: { documents: 2, chunks: 14 },
};

describe('ReportsPage (M5)', () => {
  it('muestra el consolidado del centro', async () => {
    installApiMock({ 'GET /api/reports/summary': { json: SUMMARY } });
    render(<ReportsPage token="token" onBack={vi.fn()} />);

    expect(await screen.findByText('25')).toBeTruthy();
    expect(screen.getByText('23 activos')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('36 enviadas · 4 fallidas')).toBeTruthy();
    expect(screen.getAllByText('2').length).toBeGreaterThan(0);
    expect(screen.getByText('14')).toBeTruthy();
  });

  it('informa el error si no puede cargar el tablero', async () => {
    installApiMock({
      'GET /api/reports/summary': {
        status: 500,
        json: { message: 'Internal server error' },
      },
    });
    render(<ReportsPage token="token" onBack={vi.fn()} />);

    expect(
      await screen.findByText('No se pudo cargar el tablero de informes.'),
    ).toBeTruthy();
  });
});
