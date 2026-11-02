import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EquipmentPage from './EquipmentPage';
import { installApiMock } from '../test/api-mock';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ITEM = {
  id: 'e1',
  code: 'PC-01',
  name: 'Portátil de préstamo',
  description: '',
  status: 'disponible',
  createdAt: '2026-11-02T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
  loan: null,
};

const LOAN = {
  id: 'l1',
  equipmentId: 'e1',
  equipmentCode: 'PC-01',
  equipmentName: 'Portátil de préstamo',
  borrowerName: 'Ana Pérez',
  borrowerDocument: '1001',
  borrowerType: 'aprendiz',
  loanedAt: '2026-11-02T00:00:00.000Z',
  dueAt: null,
  returnedAt: null,
  status: 'activo',
  notes: null,
  overdue: false,
};

describe('EquipmentPage (M3)', () => {
  it('lista inventario e historial y registra un préstamo', async () => {
    const mock = installApiMock({
      'GET /api/equipment': { json: [ITEM] },
      'GET /api/equipment/loans': { json: [LOAN] },
      'POST /api/equipment/e1/loans': { json: LOAN },
    });
    render(<EquipmentPage token="token" role="porteria" onBack={vi.fn()} />);

    expect((await screen.findAllByText(/PC-01 · Portátil de préstamo/)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Prestar' }));
    fireEvent.change(screen.getByLabelText('Nombre del prestatario'), {
      target: { value: 'Ana Pérez' },
    });
    fireEvent.change(screen.getByLabelText('Documento del prestatario'), {
      target: { value: '1001' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar préstamo' }));

    await waitFor(() => expect(mock.callsTo('POST /api/equipment/e1/loans')).toHaveLength(1));
    expect(await screen.findByText(/Préstamo registrado para Ana Pérez/)).toBeTruthy();
  });


  it('registra un ingreso desde la UI de kiosco con la sesión autenticada', async () => {
    const mock = installApiMock({
      'GET /api/equipment': { json: [ITEM] },
      'GET /api/equipment/loans': { json: [] },
      'GET /api/equipment/kiosk/inside': { json: [] },
      'GET /api/equipment/visitors': { json: [] },
      'GET /api/equipment/history': { json: [] },
      'POST /api/equipment/kiosk/entry': {
        json: { visit: { id: 'v-ui' }, idempotent: false },
      },
    });
    render(<EquipmentPage token="token-ui" role="coordinacion" onBack={vi.fn()} />);

    const heading = await screen.findByRole('heading', { name: 'Kiosco de portería' });
    const kiosk = within(heading.closest('section') as HTMLElement);
    fireEvent.change(kiosk.getByLabelText('Serial del equipo'), { target: { value: 'SN-UI' } });
    fireEvent.change(kiosk.getByLabelText('Nombre del propietario'), {
      target: { value: 'Ana UI' },
    });
    fireEvent.change(kiosk.getByLabelText('Documento'), { target: { value: '9001' } });
    fireEvent.click(kiosk.getByRole('button', { name: 'Registrar ingreso' }));

    await waitFor(() =>
      expect(mock.callsTo('POST /api/equipment/kiosk/entry')).toHaveLength(1),
    );
    expect(await screen.findByText('Ingreso registrado.')).toBeTruthy();
  });
});
