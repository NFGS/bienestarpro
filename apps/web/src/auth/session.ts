import { logoutRequest, refreshSession, resetSessionCircuit } from '../lib/api';
import type { SessionResponse, SessionUser } from '../lib/api';
import { getAccessToken, setAccessToken } from './token-store';
import { clearAppCaches } from '../pwa/clear-app-caches';

/**
 * Sesión de la aplicación (ADR-0021).
 *
 * El token de acceso vive SOLO en memoria (`token-store`). El token de renovación está en una
 * cookie `httpOnly` que el JavaScript no puede leer; al recargar la página se recupera la sesión
 * llamando a `POST /auth/refresh`. En `sessionStorage` no queda nada de la sesión.
 */
export interface Session {
  accessToken: string;
  user: SessionUser;
  /** Contraseña temporal: hay que cambiarla antes de usar el resto de la aplicación. */
  mustChangePassword: boolean;
  /** La persona marcó «computador compartido» al ingresar. */
  sharedDevice: boolean;
  /** Inactividad tras la cual la interfaz cierra la sesión; `null` si no es compartido. */
  idleTimeoutSeconds: number | null;
}

/** Clave usada por la versión anterior (sessionStorage). Solo se borra, nunca se lee. */
const LEGACY_KEY = 'bienestarpro.session';

const CHANNEL_NAME = 'bienestarpro.session';
type RemoteReason = 'signed-out' | 'expired';

function removeLegacyStorage(): void {
  try {
    sessionStorage.removeItem(LEGACY_KEY);
  } catch {
    // Sin sessionStorage (modo privado restringido): no hay nada que borrar.
  }
}

// Al cargar el módulo se descarta cualquier token que hubiera quedado de la versión anterior.
removeLegacyStorage();

/**
 * Convierte la respuesta del API en la sesión local y fija el token en memoria.
 * También reinicia el circuito de sesión: una renovación o un ingreso nuevos vuelven a permitir
 * intentar renovar.
 */
export function adoptSession(response: SessionResponse): Session {
  resetSessionCircuit();
  setAccessToken(response.accessToken);
  return {
    accessToken: response.accessToken,
    user: response.user,
    mustChangePassword: response.mustChangePassword,
    sharedDevice: response.sharedDevice,
    idleTimeoutSeconds: response.idleTimeoutSeconds,
  };
}

/**
 * Restaura la sesión al abrir o recargar la aplicación usando la cookie de renovación.
 * Devuelve `null` si no hay cookie, venció o la red falló; en el caso 401 el cliente ya avisó
 * que la sesión expiró.
 */
export async function restoreSession(): Promise<Session | null> {
  try {
    return adoptSession(await refreshSession());
  } catch {
    setAccessToken(null);
    removeLegacyStorage();
    return null;
  }
}

/**
 * Limpia la sesión local, las cachés de datos y las colas registradas. No llama al API.
 *
 * No reinicia el circuito de renovación: tras un cierre o una expiración no debe reintentarse
 * hasta que la persona vuelva a ingresar (`adoptSession` lo reinicia).
 */
export async function clearLocalSession(): Promise<void> {
  setAccessToken(null);
  removeLegacyStorage();
  await clearAppCaches();
}

/** La sesión se agotó: limpia todo y avisa a las demás pestañas para que muestren el diálogo. */
export async function expireLocalSession(): Promise<void> {
  await clearLocalSession();
  broadcast('expired');
}

/**
 * Cierre deliberado: revoca la sesión en el servidor (mejor esfuerzo), limpia el dispositivo y
 * avisa a las demás pestañas.
 */
export async function endSession(): Promise<void> {
  const logout = logoutRequest();
  await clearLocalSession();
  await logout;
  broadcast('signed-out');
}

// ---------- Aviso entre pestañas (ADR-0021 §Web.5) ----------

type RemoteListener = (reason: RemoteReason) => void;

const remoteListeners = new Set<RemoteListener>();

const channel: BroadcastChannel | null =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

if (channel) {
  // Node mantiene vivo el proceso por el canal; en el navegador no existe `unref`.
  (channel as BroadcastChannel & { unref?: () => void }).unref?.();
  channel.onmessage = (event: MessageEvent<{ type?: unknown }>) => {
    const reason = event.data?.type;
    if (reason !== 'signed-out' && reason !== 'expired') {
      return;
    }
    for (const listener of [...remoteListeners]) {
      listener(reason);
    }
  };
}

function broadcast(reason: RemoteReason): void {
  channel?.postMessage({ type: reason });
}

/** Escucha el cierre o la expiración ocurridos en otra pestaña. Devuelve la baja. */
export function onRemoteSignOut(listener: RemoteListener): () => void {
  remoteListeners.add(listener);
  return () => {
    remoteListeners.delete(listener);
  };
}

/** Token actual (útil para pruebas y para depuración; la aplicación usa el estado de sesión). */
export function currentAccessToken(): string | null {
  return getAccessToken();
}
