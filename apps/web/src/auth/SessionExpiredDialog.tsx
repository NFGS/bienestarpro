import LoginForm from './LoginForm';
import type { SessionResponse } from '../lib/api';

interface Props {
  onAuthenticated: (result: SessionResponse) => void;
  /** Cierra la sesión y vuelve al ingreso, descartando lo que hubiera en pantalla. */
  onSignOut: () => void;
}

/**
 * Sesión vencida (ADR-0021 §Web.4): la vista de atrás NO se desmonta. Si vuelve a entrar la misma
 * persona, conserva la pantalla y lo que estaba escribiendo; si entra otra, la aplicación remonta
 * la vista y descarta el estado anterior.
 */
export default function SessionExpiredDialog({
  onAuthenticated,
  onSignOut,
}: Props) {
  return (
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-expired-title"
    >
      <div className="modal__card card">
        <h2 id="session-expired-title">Tu sesión venció</h2>
        <p className="muted">
          Por seguridad cerramos la sesión. Ingresa de nuevo para continuar: lo
          que estabas escribiendo sigue en pantalla.
        </p>
        <LoginForm onAuthenticated={onAuthenticated} />
        <button
          className="btn btn--secondary modal__actions"
          type="button"
          onClick={onSignOut}
        >
          Salir y descartar lo escrito
        </button>
      </div>
    </div>
  );
}
