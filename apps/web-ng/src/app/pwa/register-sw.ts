import { Workbox } from 'workbox-window';

/** Dirección del service worker que emite `scripts/build-sw.mjs`. */
export const SERVICE_WORKER_URL = '/sw.js';

export interface ServiceWorkerHandle {
  /** Pide a la versión en espera que tome el control; luego recarga la página. */
  applyUpdate: () => void;
}

/**
 * Registra el service worker con actualización por aviso (ADR-0008 §prompt, conservado por
 * ADR-0024): una versión nueva queda en espera hasta que la persona acepte.
 * Devuelve `null` si el navegador no admite service workers o si estamos en desarrollo.
 */
export function registerServiceWorker(onUpdateReady: () => void): ServiceWorkerHandle | null {
  if (!('serviceWorker' in navigator)) {
    return null;
  }
  const workbox = new Workbox(SERVICE_WORKER_URL);
  let updateRequested = false;

  workbox.addEventListener('waiting', () => onUpdateReady());
  workbox.addEventListener('controlling', () => {
    if (updateRequested) {
      window.location.reload();
    }
  });
  workbox.register().catch(() => {
    // Sin service worker la aplicación sigue funcionando; solo se pierde el uso sin conexión.
  });

  return {
    applyUpdate: () => {
      updateRequested = true;
      workbox.messageSkipWaiting();
    },
  };
}
