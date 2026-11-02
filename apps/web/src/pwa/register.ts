import { Workbox } from 'workbox-window';

/** Dirección del service worker que emite la compilación (`dist/sw.js`, ver `config/pwa.ts`). */
export const SERVICE_WORKER_URL = '/sw.js';

export interface ServiceWorkerHandle {
  /**
   * Le pide a la versión nueva (la que está en espera) que tome el control. En cuanto lo logra,
   * recarga esta página para que use los recursos nuevos.
   */
  applyUpdate: () => void;
  /** Deja de escuchar los avisos. El service worker sigue registrado. */
  dispose: () => void;
}

export interface RegisterServiceWorkerOptions {
  /** Se llama cuando hay una versión nueva esperando a que la persona acepte. */
  onUpdateReady: () => void;
  /** Recarga la página. Por omisión `location.reload`; se inyecta en las pruebas. */
  reload?: () => void;
  url?: string;
}

/**
 * Registra el service worker (`registerType: 'prompt'`).
 *
 * Una versión nueva nunca se aplica sola: queda en espera, se avisa con `onUpdateReady` y solo
 * `applyUpdate()` (la persona tocó «Actualizar ahora») la activa. Solo esa pestaña se recarga,
 * y solo si fue ella quien lo pidió, para no interrumpir formularios abiertos en otras pestañas.
 *
 * Devuelve `null` si el navegador no admite service workers. Si el registro falla, la aplicación
 * sigue funcionando igual, solo que sin los beneficios sin conexión.
 */
export function registerServiceWorker({
  onUpdateReady,
  reload = () => window.location.reload(),
  url = SERVICE_WORKER_URL,
}: RegisterServiceWorkerOptions): ServiceWorkerHandle | null {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  const workbox = new Workbox(url);
  let updateRequested = false;

  const handleWaiting = (): void => {
    onUpdateReady();
  };
  const handleControlling = (): void => {
    if (updateRequested) {
      reload();
    }
  };

  workbox.addEventListener('waiting', handleWaiting);
  workbox.addEventListener('controlling', handleControlling);
  workbox.register().catch(() => {
    // Sin service worker la aplicación sigue funcionando; solo se pierde la operación sin conexión.
  });

  return {
    applyUpdate: () => {
      updateRequested = true;
      workbox.messageSkipWaiting();
    },
    dispose: () => {
      workbox.removeEventListener('waiting', handleWaiting);
      workbox.removeEventListener('controlling', handleControlling);
    },
  };
}
