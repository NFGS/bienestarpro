import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deferred, installApiMock } from '../test/api-mock';
import type { Reply } from '../test/api-mock';
import { myModules } from '../test/fixtures';
import { renderWithModules } from '../test/render';
import { useModules } from '../modules/useModules';
import GroupDetailPage from './GroupDetailPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const GROUP = {
  id: 'g1',
  programId: 'p1',
  code: '2847012',
  journey: 'manana',
  status: 'activa',
  startDate: null,
  endDate: null,
  programName: 'ADSO',
  learners: [
    {
      id: 'l1',
      groupId: 'g1',
      document: '1001',
      fullName: 'Ana Pérez',
      email: null,
      status: 'activo',
      retiredAt: null,
    },
  ],
  instructors: [],
  consents: [],
};

function ReloadModules() {
  const { reload } = useModules();
  return (
    <button type="button" onClick={reload}>
      Recargar módulos
    </button>
  );
}

function renderGroup(role: string) {
  return renderWithModules(
    <>
      <GroupDetailPage token="token" role={role} groupId="g1" onBack={vi.fn()} />
      <ReloadModules />
    </>,
  );
}

describe('GroupDetailPage: contactos de emergencia (módulo opcional M10)', () => {
  it('con el módulo activo, coordinación puede abrir los contactos de un aprendiz', async () => {
    installApiMock({
      'GET /api/me/modules': { json: myModules({ enabled: ['emergency_contacts'] }) },
      'GET /api/groups/g1': { json: GROUP },
      'GET /api/users': { json: [] },
    });
    renderGroup('coordinacion');

    expect(await screen.findByRole('button', { name: 'Contactos de emergencia' })).toBeTruthy();
  });

  it('con el módulo inactivo no se ofrece el acceso a los contactos', async () => {
    installApiMock({
      'GET /api/me/modules': { json: myModules({ enabled: [] }) },
      'GET /api/groups/g1': { json: GROUP },
      'GET /api/users': { json: [] },
    });
    renderGroup('coordinacion');

    expect(await screen.findByText('Ana Pérez')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /contactos/i })).toBeNull();
  });

  it('el rol sigue mandando: un instructor no los ve aunque el módulo esté activo', async () => {
    installApiMock({
      'GET /api/me/modules': { json: myModules({ enabled: ['emergency_contacts'] }) },
      'GET /api/groups/g1': { json: GROUP },
      'GET /api/users': { json: [] },
    });
    renderGroup('instructor');

    expect(await screen.findByText('Ana Pérez')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /contactos/i })).toBeNull();
  });

  it('si el módulo se desactiva con el panel abierto, el panel desaparece al recargar los módulos', async () => {
    const reloaded = deferred<Reply>();
    installApiMock({
      'GET /api/me/modules': [
        { json: myModules({ enabled: ['emergency_contacts'] }) },
        () => reloaded.promise,
      ],
      'GET /api/groups/g1': { json: GROUP },
      'GET /api/users': { json: [] },
      'GET /api/learners/l1/emergency-contacts': { json: [] },
    });
    renderGroup('coordinacion');
    fireEvent.click(await screen.findByRole('button', { name: 'Contactos de emergencia' }));
    expect(await screen.findByText(/Sin contactos registrados/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Recargar módulos' }));
    await act(async () => {
      reloaded.resolve({ json: myModules({ enabled: [] }) });
    });

    await waitFor(() => expect(screen.queryByText(/Sin contactos registrados/)).toBeNull());
    expect(screen.queryByRole('button', { name: /contactos/i })).toBeNull();
    expect(screen.queryByLabelText('Nombre del contacto')).toBeNull();
  });
});
