/**
 * Avisos de sesión que produce el cliente del API y consume la aplicación (ADR-0021 §Web.3-5).
 *
 * Viven aparte para que `lib/api.ts` pueda avisar sin importar la aplicación y sin ciclos con
 * `auth/session.ts`.
 */
type Listener = () => void;

const expiredListeners = new Set<Listener>();
const passwordChangeListeners = new Set<Listener>();

/** La renovación falló: la sesión ya no se puede recuperar. */
export function onSessionExpired(listener: Listener): () => void {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}

export function notifySessionExpired(): void {
  for (const listener of [...expiredListeners]) {
    listener();
  }
}

/** Una ruta protegida respondió 403 `password_change_required` (contraseña temporal). */
export function onPasswordChangeRequired(listener: Listener): () => void {
  passwordChangeListeners.add(listener);
  return () => {
    passwordChangeListeners.delete(listener);
  };
}

export function notifyPasswordChangeRequired(): void {
  for (const listener of [...passwordChangeListeners]) {
    listener();
  }
}
