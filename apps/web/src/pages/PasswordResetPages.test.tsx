import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ForgotPasswordPage from './ForgotPasswordPage';
import ResetPasswordPage from './ResetPasswordPage';
import { installApiMock } from '../test/api-mock';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState({}, '', '/');
});

describe('recuperación de contraseña (SEG-12)', () => {
  it('solicita el enlace sin revelar si la cuenta existe', async () => {
    const mock = installApiMock({
      'POST /api/auth/forgot-password': { json: { ok: true } },
    });
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'persona@bienestarpro.local' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));

    await waitFor(() =>
      expect(mock.callsTo('POST /api/auth/forgot-password')).toHaveLength(1),
    );
    expect(await screen.findByText(/Si el correo pertenece a una cuenta activa/)).toBeTruthy();
  });

  it('consume el token y confirma el cambio', async () => {
    window.history.replaceState({}, '', '/reset-password?token=token-de-prueba-123456');
    const mock = installApiMock({
      'POST /api/auth/reset-password': { json: { ok: true } },
    });
    render(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText('Contraseña nueva'), {
      target: { value: 'Clave-Nueva-2026-Segura' },
    });
    fireEvent.change(screen.getByLabelText('Repetir contraseña'), {
      target: { value: 'Clave-Nueva-2026-Segura' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    await waitFor(() =>
      expect(mock.callsTo('POST /api/auth/reset-password')).toHaveLength(1),
    );
    expect(await screen.findByText(/La contraseña se cambió/)).toBeTruthy();
  });
});
