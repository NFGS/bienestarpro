import { useState } from 'react';
import type { FormEvent } from 'react';
import { requestPasswordReset } from '../lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch {
      // La API no revela si la cuenta existe; un fallo de red sí se informa.
      setError('No se pudo solicitar la recuperación. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="card">
        <h1>Recuperar contraseña</h1>
        {sent ? (
          <>
            <p>Si el correo pertenece a una cuenta activa, recibirás un enlace válido por 30 minutos.</p>
            <p className="muted">Revisa también la carpeta de correo no deseado.</p>
            <a className="btn btn--secondary" href="/">Volver al ingreso</a>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="forgot-email">Correo electrónico</label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            {error ? <div className="banner banner--error" role="alert">{error}</div> : null}
            <button className="btn btn--primary" type="submit" disabled={busy || email.trim() === ''}>
              {busy ? 'Enviando…' : 'Enviar enlace'}
            </button>
            <a className="btn btn--secondary" href="/">Volver al ingreso</a>
          </form>
        )}
      </section>
    </main>
  );
}
