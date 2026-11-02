import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './LoginPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LoginPage', () => {
  it('inicia sesión correctamente y entrega la sesión', async () => {
    const onAuthenticated = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          accessToken: 'token-de-prueba',
          user: {
            id: '1',
            name: 'Demo',
            email: 'demo@bienestarpro.local',
            role: 'aprendiz',
            centerId: null,
          },
        }),
      }),
    );

    render(<LoginPage onAuthenticated={onAuthenticated} />);
    fireEvent.change(screen.getByLabelText('Documento o correo'), {
      target: { value: 'demo@bienestarpro.local' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'Clave1234*' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1));
    expect(onAuthenticated).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'token-de-prueba' }),
    );
  });

  it('marca la sesión como computador compartido cuando se pide', async () => {
    const onAuthenticated = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accessToken: 'token-compartido',
        user: {
          id: '1',
          name: 'Demo',
          email: 'demo@bienestarpro.local',
          role: 'aprendiz',
          centerId: null,
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<LoginPage onAuthenticated={onAuthenticated} />);
    fireEvent.change(screen.getByLabelText('Documento o correo'), {
      target: { value: 'demo@bienestarpro.local' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'Clave1234*' },
    });
    fireEvent.click(screen.getByLabelText('Estoy en un computador compartido'));
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1));
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(JSON.parse(init.body as string)).toMatchObject({
      sharedDevice: true,
    });
  });

  it('muestra el mensaje del API cuando las credenciales son inválidas', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Credenciales inválidas' }),
      }),
    );

    render(<LoginPage onAuthenticated={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Documento o correo'), {
      target: { value: 'demo@bienestarpro.local' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'Clave1234*' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Credenciales inválidas');
  });
});
