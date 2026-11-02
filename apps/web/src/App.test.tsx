import { cleanup, fireEvent, screen, waitFor, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { resetSessionCircuit } from './lib/api';
import { setAccessToken } from './auth/token-store';
import { deferred, installApiMock } from './test/api-mock';
import type { Reply } from './test/api-mock';
import {
  AGRO,
  CCYT,
  myModules,
  sessionResponse,
  sessionUser,
} from './test/fixtures';

afterEach(() => {
  cleanup();
  setAccessToken(null);
  resetSessionCircuit();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NOTICE_TITLE = 'Este módulo no está activo';

function disabledBody(moduleKey: string, name: string) {
  return {
    statusCode: 403,
    code: 'MODULE_DISABLED',
    module: moduleKey,
    message: `El módulo «${name}» no está activo para tu centro.`,
  };
}

/** Persona que ya tenía sesión: la app la recupera con la cookie de renovación. */
function startSession(role: string, centerId: string | null = 'c1') {
  return sessionUser(role, centerId);
}

describe('App: módulos del centro', () => {
  it('con una sesión guardada muestra la carga y luego el inicio con solo los accesos activos', async () => {
    const user = startSession('coordinacion');
    const pending = deferred<Reply>();
    installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'GET /api/me/modules': () => pending.promise,
    });
    render(<App />);

    expect(await screen.findByText('Cargando las opciones de tu centro…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reuniones' })).toBeNull();

    pending.resolve({ json: myModules({ enabled: ['meetings'] }) });

    expect(await screen.findByRole('button', { name: 'Reuniones' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Encuestas' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Noticias' })).toBeNull();
  });

  it('una página que recibe MODULE_DISABLED cae al aviso, se recarga la lista y «Volver al inicio» deja el inicio sin ese acceso', async () => {
    const user = startSession('coordinacion');
    const mock = installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'GET /api/me/modules': [
        { json: myModules({ enabled: ['surveys', 'meetings'] }) },
        { json: myModules({ enabled: ['meetings'] }) },
      ],
      'GET /api/surveys': { status: 403, json: disabledBody('surveys', 'Encuestas') },
      'GET /api/groups': { json: [] },
      'GET /api/programs': { json: [] },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Encuestas' }));

    // La página no queda rota: se reemplaza por el aviso, con el nombre del módulo.
    expect(
      await screen.findByText('El módulo «Encuestas» no está activo para tu centro.'),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: NOTICE_TITLE })).toBeTruthy();
    expect(screen.queryByText('Aún no hay encuestas creadas.')).toBeNull();
    // Y se vuelve a pedir la lista de módulos.
    await waitFor(() => expect(mock.callsTo('GET /api/me/modules')).toHaveLength(2));
    // Con la lista nueva el aviso sigue ahí: el módulo figura inactivo.
    expect(screen.getByText('El módulo «Encuestas» no está activo para tu centro.')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Volver al inicio' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Hola, Usuario coordinacion' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Encuestas' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reuniones' })).toBeTruthy();
    expect(screen.queryByText(NOTICE_TITLE)).toBeNull();
  });

  it('si la recarga de módulos falla, el aviso se mantiene con el nombre del módulo y al volver solo queda el núcleo con «Reintentar»', async () => {
    const user = startSession('coordinacion');
    const mock = installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'GET /api/me/modules': [
        { json: myModules({ enabled: ['surveys', 'meetings'] }) },
        { networkError: true },
      ],
      'GET /api/surveys': { status: 403, json: disabledBody('surveys', 'Encuestas') },
      'GET /api/groups': { json: [] },
      'GET /api/programs': { json: [] },
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Encuestas' }));

    await waitFor(() => expect(mock.callsTo('GET /api/me/modules')).toHaveLength(2));
    // La lista ya no está, pero el nombre sale del mensaje del servidor.
    expect(
      await screen.findByText('El módulo «Encuestas» no está activo para tu centro.'),
    ).toBeTruthy();
    await screen.findByText(/No pudimos cargar los módulos de tu centro/);

    fireEvent.click(screen.getByRole('button', { name: 'Volver al inicio' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Hola, Usuario coordinacion' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reuniones' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Fichas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  it('el MODULE_DISABLED de un submódulo (contactos de emergencia) no reemplaza la ficha: solo desaparece el acceso', async () => {
    const user = startSession('coordinacion');
    const group = {
      id: 'g1',
      programId: 'p1',
      code: '2847012',
      journey: 'manana',
      status: 'activa',
      startDate: null,
      endDate: null,
      programName: 'ADSO',
    };
    const mock = installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'GET /api/me/modules': [
        { json: myModules({ enabled: ['emergency_contacts'] }) },
        { json: myModules({ enabled: [] }) },
      ],
      'GET /api/programs': { json: [{ id: 'p1', name: 'ADSO', status: 'activo' }] },
      'GET /api/groups': { json: [group] },
      'GET /api/groups/g1': {
        json: {
          ...group,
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
        },
      },
      'GET /api/users': { json: [] },
      'GET /api/learners/l1/emergency-contacts': {
        status: 403,
        json: disabledBody('emergency_contacts', 'Contactos de emergencia'),
      },
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fichas' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Contactos de emergencia' }));

    await waitFor(() => expect(mock.callsTo('GET /api/me/modules')).toHaveLength(2));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Contactos de emergencia' })).toBeNull(),
    );
    // La ficha sigue en pantalla: no hay aviso de pantalla completa.
    expect(screen.getByRole('heading', { level: 1, name: 'Ficha 2847012' })).toBeTruthy();
    expect(screen.queryByText(NOTICE_TITLE)).toBeNull();
    expect(screen.getByText('Ana Pérez')).toBeTruthy();
  });

  it('el superadmin entra a «Centros» desde el inicio', async () => {
    const user = startSession('superadmin', null);
    installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'GET /api/me/modules': { json: myModules({ enabled: [], centerId: null }) },
      'GET /api/centers': { json: [CCYT, AGRO] },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Centros' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Centros' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Nuevo centro' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Módulos de Centro de Comercio y Turismo' }),
    ).toBeTruthy();
  });

  it('al cerrar sesión se vuelve al inicio de sesión y se borra la sesión guardada', async () => {
    const user = startSession('instructor');
    const mock = installApiMock({
      'POST /api/auth/refresh': { json: sessionResponse(user) },
      'POST /api/auth/logout': { status: 204 },
      'GET /api/me/modules': { json: myModules({ enabled: ['surveys'] }) },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));

    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeTruthy();
    expect(sessionStorage.getItem('bienestarpro.session')).toBeNull();
    expect(mock.callsTo('POST /api/auth/logout')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Encuestas' })).toBeNull();
  });
});

describe('App: sesión vencida y contraseña temporal', () => {
  it('si vuelve a entrar la misma persona, conserva la vista que estaba abierta', async () => {
    const user = startSession('coordinacion');
    const mock = installApiMock({
      'POST /api/auth/refresh': [
        { json: sessionResponse(user) },
        { status: 401, json: { code: 'session_expired', message: 'Tu sesión venció.' } },
      ],
      'GET /api/me/modules': { json: myModules({ enabled: [] }) },
      'GET /api/audit': { status: 401, json: { message: 'Token vencido' } },
      'POST /api/auth/login': { json: sessionResponse(user, { accessToken: 'tok-nuevo' }) },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Auditoría' }));
    await screen.findByRole('heading', { name: 'Tu sesión venció' });

    fireEvent.change(screen.getByLabelText('Documento o correo'), {
      target: { value: 'coordinacion@bienestarpro.local' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'Clave1234*' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Tu sesión venció' })).toBeNull(),
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Auditoría' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1, name: /Hola,/ })).toBeNull();
    expect(mock.callsTo('POST /api/auth/login')).toHaveLength(1);
  });

  it('si entra otra persona, remonta la vista y descarta lo de la sesión anterior', async () => {
    const other = sessionUser('instructor');
    const mock = installApiMock({
      'POST /api/auth/refresh': [
        { json: sessionResponse(startSession('coordinacion')) },
        { status: 401, json: { code: 'session_expired', message: 'Tu sesión venció.' } },
      ],
      'GET /api/me/modules': { json: myModules({ enabled: [] }) },
      'GET /api/audit': { status: 401, json: { message: 'Token vencido' } },
      'POST /api/auth/login': { json: sessionResponse(other, { accessToken: 'tok-otro' }) },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Auditoría' }));
    await screen.findByRole('heading', { name: 'Tu sesión venció' });

    fireEvent.change(screen.getByLabelText('Documento o correo'), {
      target: { value: 'instructor@bienestarpro.local' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'Clave1234*' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hola, Usuario instructor' }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1, name: 'Auditoría' })).toBeNull();
    expect(mock.callsTo('POST /api/auth/login')).toHaveLength(1);
  });

  it('con contraseña temporal pide cambiarla antes de cargar los módulos', async () => {
    const user = startSession('coordinacion');
    const mock = installApiMock({
      'POST /api/auth/refresh': {
        json: sessionResponse(user, { mustChangePassword: true }),
      },
      'GET /api/me/modules': { json: myModules({ enabled: [] }) },
      'POST /api/auth/change-password': {
        json: sessionResponse(user, { accessToken: 'tok-definitivo' }),
      },
    });
    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cambia tu contraseña' }),
    ).toBeTruthy();
    expect(mock.callsTo('GET /api/me/modules')).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Contraseña actual'), {
      target: { value: 'Temporal2026*' },
    });
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'FrasePropia2026*' },
    });
    fireEvent.change(screen.getByLabelText('Confirma la nueva contraseña'), {
      target: { value: 'FrasePropia2026*' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hola, Usuario coordinacion' }),
    ).toBeTruthy();
    expect(mock.callsTo('POST /api/auth/change-password')).toHaveLength(1);
    expect(mock.callsTo('POST /api/auth/change-password')[0]!.body).toEqual({
      currentPassword: 'Temporal2026*',
      newPassword: 'FrasePropia2026*',
    });
    expect(mock.callsTo('GET /api/me/modules')).toHaveLength(1);
  });
});
