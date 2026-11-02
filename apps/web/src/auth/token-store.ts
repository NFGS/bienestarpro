/**
 * Token de acceso SOLO en memoria (ADR-0021 §Web.1).
 *
 * Nunca se escribe en `localStorage`, `sessionStorage`, IndexedDB ni en la caché del service
 * worker: al recargar se recupera con la cookie `httpOnly` de renovación. Este módulo no importa
 * nada para poder usarse desde el cliente del API y desde la sesión sin ciclos.
 */
let accessToken: string | null = null;

type Listener = (token: string | null) => void;

const listeners = new Set<Listener>();

/** Token vigente, o `null` si no hay sesión. */
export function getAccessToken(): string | null {
  return accessToken;
}

/** Cambia el token y avisa a quien dependa de él (la aplicación lo copia a su estado). */
export function setAccessToken(token: string | null): void {
  if (token === accessToken) {
    return;
  }
  accessToken = token;
  for (const listener of [...listeners]) {
    listener(token);
  }
}

/** Suscribe un oyente a los cambios del token. Devuelve la baja. */
export function onAccessTokenChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
