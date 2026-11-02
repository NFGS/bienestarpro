import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listSurveys } from '../lib/api';
import { deferred, installApiMock } from '../test/api-mock';
import type { Reply } from '../test/api-mock';
import { myModules } from '../test/fixtures';
import ModulesProvider from './ModulesProvider';
import { useModules } from './useModules';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LOADING_TEXT = 'Cargando las opciones de tu centro…';

const DISABLED_BODY = {
  statusCode: 403,
  code: 'MODULE_DISABLED',
  module: 'surveys',
  message: 'El módulo «Encuestas» no está activo para tu centro.',
};

/** Muestra lo que expone el hook, para comprobarlo desde la pantalla. */
function Probe() {
  const {
    centerId,
    ready,
    loading,
    modules,
    error,
    isEnabled,
    disabledModule,
    dismissDisabledModule,
    reload,
  } = useModules();
  return (
    <div>
      <p>{`ready=${ready} loading=${loading} modules=${modules.length} center=${centerId ?? 'ninguno'}`}</p>
      <p>{isEnabled('surveys') ? 'surveys:on' : 'surveys:off'}</p>
      <p>{isEnabled('meetings') ? 'meetings:on' : 'meetings:off'}</p>
      <p>{isEnabled('directory') ? 'directory:on' : 'directory:off'}</p>
      <p>{`disabled=${disabledModule?.key ?? 'ninguno'}`}</p>
      {error ? <p>{`error=${error}`}</p> : null}
      <label>
        Borrador
        <input />
      </label>
      <button type="button" onClick={reload}>
        Recargar
      </button>
      <button type="button" onClick={dismissDisabledModule}>
        Descartar
      </button>
      <button type="button" onClick={() => void listSurveys('t').catch(() => undefined)}>
        Pedir encuestas
      </button>
    </div>
  );
}

function app(token: string | null) {
  return (
    <ModulesProvider token={token}>
      <Probe />
    </ModulesProvider>
  );
}

describe('ModulesProvider: carga', () => {
  it('muestra la pantalla de carga y luego el contenido con los módulos del centro', async () => {
    const pending = deferred<Reply>();
    installApiMock({ 'GET /api/me/modules': () => pending.promise });
    render(app('tok'));

    expect(screen.getByRole('status').textContent).toBe(LOADING_TEXT);
    expect(screen.queryByText('surveys:on')).toBeNull();

    pending.resolve({ json: myModules({ enabled: ['surveys'] }) });

    expect(await screen.findByText('surveys:on')).toBeTruthy();
    expect(screen.getByText('ready=true loading=false modules=11 center=c1')).toBeTruthy();
    expect(screen.queryByText(LOADING_TEXT)).toBeNull();
  });

  it('solo están activos los módulos que marca el servidor; el núcleo siempre', async () => {
    installApiMock({
      'GET /api/me/modules': { json: myModules({ enabled: ['meetings'], centerId: null }) },
    });
    render(app('tok'));

    expect(await screen.findByText('meetings:on')).toBeTruthy();
    expect(screen.getByText('surveys:off')).toBeTruthy();
    expect(screen.getByText('directory:on')).toBeTruthy();
    // El superadmin regional no pertenece a un centro.
    expect(screen.getByText(/center=ninguno/)).toBeTruthy();
  });

  it('envía el token de la sesión', async () => {
    const mock = installApiMock({ 'GET /api/me/modules': { json: myModules() } });
    render(app('mi-token'));

    await screen.findByText('ready=true loading=false modules=11 center=c1');
    const init = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer mi-token');
    expect(mock.callsTo('GET /api/me/modules')).toHaveLength(1);
  });
});

describe('ModulesProvider: error de carga', () => {
  it.each([
    ['la red falla', { networkError: true }],
    ['el servidor responde 500 con un texto en inglés', { status: 500, json: { message: 'Internal server error' } }],
  ] as const)(
    'si %s: avisa en español, deja solo el núcleo y «Reintentar» vuelve a cargar',
    async (_caso, failure) => {
      const mock = installApiMock({
        'GET /api/me/modules': [failure, { json: myModules({ enabled: ['surveys'] }) }],
      });
      render(app('tok'));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('No pudimos cargar los módulos de tu centro.');
      expect(alert.textContent).toContain('Por ahora solo ves las opciones básicas.');
      expect(alert.textContent).not.toMatch(/Failed to fetch|Internal server error/);
      // La aplicación sigue usable con el núcleo.
      expect(screen.getByText('surveys:off')).toBeTruthy();
      expect(screen.getByText('directory:on')).toBeTruthy();
      expect(screen.getByText(/ready=false loading=false modules=0/)).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('surveys:on')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(mock.callsTo('GET /api/me/modules')).toHaveLength(2);
    },
  );

  it('reintentar no desmonta la pantalla abierta ni la reemplaza por la carga', async () => {
    const retry = deferred<Reply>();
    installApiMock({
      'GET /api/me/modules': [{ networkError: true }, () => retry.promise],
    });
    render(app('tok'));
    await screen.findByRole('alert');
    const draft = screen.getByLabelText('Borrador') as HTMLInputElement;
    fireEvent.change(draft, { target: { value: 'texto sin guardar' } });

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    const retrying = screen.getByRole('button', { name: 'Reintentando…' });
    expect(retrying.getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByText(LOADING_TEXT)).toBeNull();
    expect(screen.getByLabelText('Borrador')).toBe(draft);
    expect(draft.value).toBe('texto sin guardar');

    await act(async () => {
      retry.resolve({ json: myModules({ enabled: ['surveys'] }) });
    });
    expect(await screen.findByText('surveys:on')).toBeTruthy();
    expect(screen.getByLabelText('Borrador')).toBe(draft);
  });
});

describe('ModulesProvider: sesión', () => {
  it('se vacía al cerrar sesión y no arrastra datos al siguiente usuario', async () => {
    const next = deferred<Reply>();
    installApiMock({
      'GET /api/me/modules': [
        { json: myModules({ enabled: ['surveys'] }) },
        () => next.promise,
      ],
    });
    const view = render(app('a'));
    expect(await screen.findByText('surveys:on')).toBeTruthy();

    view.rerender(app(null));

    expect(screen.getByText('ready=false loading=false modules=0 center=ninguno')).toBeTruthy();
    expect(screen.getByText('surveys:off')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(LOADING_TEXT)).toBeNull();

    // Otro usuario inicia sesión: espera su propia lista, sin mostrar la del anterior.
    view.rerender(app('b'));
    expect(screen.getByRole('status').textContent).toBe(LOADING_TEXT);
    expect(screen.queryByText('surveys:on')).toBeNull();

    await act(async () => {
      next.resolve({ json: myModules({ enabled: ['meetings'] }) });
    });
    expect(await screen.findByText('meetings:on')).toBeTruthy();
    expect(screen.getByText('surveys:off')).toBeTruthy();
  });

  it('ignora la respuesta tardía de una sesión que ya se cerró', async () => {
    const first = deferred<Reply>();
    const second = deferred<Reply>();
    installApiMock({
      'GET /api/me/modules': [() => first.promise, () => second.promise],
    });
    const view = render(app('a'));
    view.rerender(app(null));
    view.rerender(app('b'));

    await act(async () => {
      first.resolve({ json: myModules({ enabled: ['surveys'] }) });
    });
    // La lista del usuario anterior no se aplica: sigue la espera de la nueva.
    expect(screen.getByRole('status').textContent).toBe(LOADING_TEXT);
    expect(screen.queryByText('surveys:on')).toBeNull();

    await act(async () => {
      second.resolve({ json: myModules({ enabled: ['meetings'] }) });
    });
    expect(await screen.findByText('meetings:on')).toBeTruthy();
    expect(screen.getByText('surveys:off')).toBeTruthy();
  });

  it('una renovación del token del mismo usuario no vacía la pantalla ni muestra la carga', async () => {
    const refreshed = deferred<Reply>();
    installApiMock({
      'GET /api/me/modules': [
        { json: myModules({ enabled: ['surveys'] }) },
        () => refreshed.promise,
      ],
    });
    const view = render(app('a'));
    await screen.findByText('surveys:on');

    view.rerender(app('b'));

    expect(screen.getByText(/ready=true loading=true/)).toBeTruthy();
    expect(screen.queryByText(LOADING_TEXT)).toBeNull();
    expect(screen.getByText('surveys:on')).toBeTruthy();

    await act(async () => {
      refreshed.resolve({ json: myModules({ enabled: ['surveys'] }) });
    });
    expect(await screen.findByText(/ready=true loading=false/)).toBeTruthy();
  });
});

describe('ModulesProvider: recargas y MODULE_DISABLED', () => {
  it('reload() vuelve a pedir la lista sin vaciar la pantalla', async () => {
    const again = deferred<Reply>();
    installApiMock({
      'GET /api/me/modules': [
        { json: myModules({ enabled: ['surveys'] }) },
        () => again.promise,
      ],
    });
    render(app('tok'));
    await screen.findByText('surveys:on');

    fireEvent.click(screen.getByRole('button', { name: 'Recargar' }));

    expect(screen.getByText(/ready=true loading=true/)).toBeTruthy();
    expect(screen.getByText('surveys:on')).toBeTruthy();
    expect(screen.queryByText(LOADING_TEXT)).toBeNull();

    await act(async () => {
      again.resolve({ json: myModules({ enabled: [] }) });
    });
    expect(await screen.findByText('surveys:off')).toBeTruthy();
    expect(screen.getByText(/ready=true loading=false/)).toBeTruthy();
  });

  it('ante un 403 MODULE_DISABLED de cualquier llamada recarga la lista y lo deja anotado hasta que llega la nueva', async () => {
    const fresh = deferred<Reply>();
    const mock = installApiMock({
      'GET /api/me/modules': [
        { json: myModules({ enabled: ['surveys'] }) },
        () => fresh.promise,
      ],
      'GET /api/surveys': { status: 403, json: DISABLED_BODY },
    });
    render(app('tok'));
    await screen.findByText('surveys:on');
    expect(screen.getByText('disabled=ninguno')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pedir encuestas' }));

    expect(await screen.findByText('disabled=surveys')).toBeTruthy();
    await waitFor(() => expect(mock.callsTo('GET /api/me/modules')).toHaveLength(2));

    await act(async () => {
      fresh.resolve({ json: myModules({ enabled: [] }) });
    });
    expect(await screen.findByText('surveys:off')).toBeTruthy();
    expect(screen.getByText('disabled=ninguno')).toBeTruthy();
  });

  it('dismissDisabledModule() descarta la anotación', async () => {
    const fresh = deferred<Reply>();
    installApiMock({
      'GET /api/me/modules': [{ json: myModules({ enabled: ['surveys'] }) }, () => fresh.promise],
      'GET /api/surveys': { status: 403, json: DISABLED_BODY },
    });
    render(app('tok'));
    await screen.findByText('surveys:on');
    fireEvent.click(screen.getByRole('button', { name: 'Pedir encuestas' }));
    await screen.findByText('disabled=surveys');

    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));

    expect(screen.getByText('disabled=ninguno')).toBeTruthy();
  });

  it('sin sesión no escucha los MODULE_DISABLED ni pide módulos', async () => {
    const mock = installApiMock({
      'GET /api/surveys': { status: 403, json: DISABLED_BODY },
    });
    render(app(null));

    fireEvent.click(screen.getByRole('button', { name: 'Pedir encuestas' }));
    await waitFor(() => expect(mock.callsTo('GET /api/surveys')).toHaveLength(1));

    expect(screen.getByText('disabled=ninguno')).toBeTruthy();
    expect(mock.callsTo('GET /api/me/modules')).toHaveLength(0);
  });
});
