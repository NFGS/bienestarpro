import { useState } from 'react';
import type { FormEvent } from 'react';
import { resetPassword } from '../lib/api';

export default function ResetPasswordPage() {
  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    if (password !== confirmation) {
      setError('Las dos contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <main className="auth">
        <section className="card">
          <h1>Enlace inválido</h1>
          <p>El enlace no trae un token de recuperación.</p>
          <a className="btn btn--primary" href="/forgot-password">Solicitar otro enlace</a>
        </section>
      </main>
    );
  }

  return (
    <main className="auth">
      <section className="card">
        <h1>Crear contraseña nueva</h1>
        {done ? (
          <>
            <p>La contraseña se cambió y se cerraron las demás sesiones.</p>
            <a className="btn btn--primary" href="/">Ingresar</a>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="reset-password">Contraseña nueva</label>
              <input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="reset-confirmation">Repetir contraseña</label>
              <input
                id="reset-confirmation"
                type="password"
                autoComplete="new-password"
                minLength={12}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                required
              />
            </div>
            {error ? <div className="banner banner--error" role="alert">{error}</div> : null}
            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? 'Guardando…' : 'Cambiar contraseña'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
