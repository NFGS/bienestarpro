import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChangePasswordPage from './ChangePasswordPage';
import type { Session } from './session';
import { installApiMock } from '../test/api-mock';
import { sessionResponse, sessionUser } from '../test/fixtures';

const SESSION: Session = {
  accessToken: 'tok-temporal',
  user: sessionUser('coordinacion'),
  mustChangePassword: true,
  sharedDevice: false,
  idleTimeoutSeconds: null,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fill(current: string, next: string, confirmation = next): void {
  fireEvent.change(screen.getByLabelText('Contraseña actual'), {
    target: { value: current },
  });
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
    target: { value: next },
  });
  fireEvent.change(screen.getByLabelText('Confirma la nueva contraseña'), {
    target: { value: confirmation },
  });
}

describe('ChangePasswordPage (CU-44 / SEG-12)', () => {
  it('no llama al API si la confirmación no coincide', () => {
    const mock = installApiMock({});
    render(
      <ChangePasswordPage
        session={SESSION}
        onChanged={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );

    fill('Temporal2026*', 'FrasePropia2026*', 'OtraFrase2026*');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(screen.getByRole('alert').textContent).toContain(
      'La confirmación no coincide',
    );
    expect(mock.calls).toHaveLength(0);
  });

  it('cambia la contraseña y entrega la sesión nueva', async () => {
    const user = sessionUser('coordinacion');
    const onChanged = vi.fn();
    const mock = installApiMock({
      'POST /api/auth/change-password': {
        json: sessionResponse(user, { accessToken: 'tok-definitivo' }),
      },
    });
    render(
      <ChangePasswordPage
        session={SESSION}
        onChanged={onChanged}
        onSignOut={vi.fn()}
      />,
    );

    fill('Temporal2026*', 'FrasePropia2026*');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    const call = mock.callsTo('POST /api/auth/change-password')[0]!;
    expect(call.body).toEqual({
      currentPassword: 'Temporal2026*',
      newPassword: 'FrasePropia2026*',
    });
    expect(call.headers.Authorization).toBe('Bearer tok-temporal');
    expect(onChanged).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'tok-definitivo' }),
    );
  });

  it('muestra el mensaje del servidor cuando la política rechaza la contraseña', async () => {
    installApiMock({
      'POST /api/auth/change-password': {
        status: 400,
        json: {
          code: 'password_reused',
          message: 'No puedes reutilizar una contraseña anterior.',
        },
      },
    });
    render(
      <ChangePasswordPage
        session={SESSION}
        onChanged={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );

    fill('Temporal2026*', 'FrasePropia2026*');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'No puedes reutilizar una contraseña anterior.',
    );
  });
});
