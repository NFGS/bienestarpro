import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, changePassword } from '../lib/api';
import type { SessionResponse } from '../lib/api';
import type { Session } from './session';

interface Props {
  session: Session;
  onChanged: (result: SessionResponse) => void;
  onSignOut: () => void | Promise<void>;
}

/**
 * CU-44 / SEG-12: cambio obligatorio de la contraseña temporal (o voluntario desde el ingreso).
 * El servidor vuelve a aplicar la política; aquí solo se atrapan los errores evidentes para no
 * gastar una verificación Argon2 por gusto.
 */
export default function ChangePasswordPage({
  session,
  onChanged,
  onSignOut,
}: Props) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    if (newPassword.length < 12) {
      setError('La nueva contraseña debe tener al menos 12 caracteres.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('La nueva contraseña debe ser distinta de la actual.');
      return;
    }
    if (newPassword !== confirmation) {
      setError('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    setSaving(true);
    try {
      const result = await changePassword(
        session.accessToken,
        currentPassword,
        newPassword,
      );
      onChanged(result);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // La sesión ya no se puede renovar: la aplicación mostrará el ingreso.
        await onSignOut();
        return;
      }
      setError(
        err instanceof ApiError && err.status === 400 && err.message.trim() !== ''
          ? err.message
          : 'No pudimos cambiar la contraseña. Revisa tu conexión e intenta de nuevo.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth__card card">
        <div className="brand-bar" aria-hidden="true" />
        <h1>Cambia tu contraseña</h1>
        <p className="muted">
          Tu cuenta tiene una contraseña temporal. Elige una propia de al menos
          12 caracteres antes de continuar.
        </p>

        {error ? (
          <div className="banner banner--error" role="alert">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="current-password">Contraseña actual</label>
            <input
              id="current-password"
              name="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="new-password">Nueva contraseña</label>
            <input
              id="new-password"
              name="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              minLength={12}
            />
            <p className="field__help">
              Al menos 12 caracteres, con 6 caracteres distintos como mínimo.
            </p>
          </div>
          <div className="field">
            <label htmlFor="confirm-password">Confirma la nueva contraseña</label>
            <input
              id="confirm-password"
              name="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              required
            />
          </div>
          <button className="btn btn--primary" type="submit" disabled={saving}>
            {saving ? 'Guardando…' : 'Cambiar contraseña'}
          </button>
        </form>

        <button
          className="btn btn--secondary auth__back"
          type="button"
          onClick={onSignOut}
        >
          Cerrar sesión
        </button>
      </div>
    </main>
  );
}
