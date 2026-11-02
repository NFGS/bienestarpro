/**
 * Service worker de BienestarPro (ADR-0008, RNF-12). Se compila con `vite-plugin-pwa` en modo
 * `injectManifest`: Workbox reemplaza `self.__WB_MANIFEST` por la lista de recursos del
 * cascarón (archivos con hash, `index.html` y `offline.html`).
 *
 * Reglas, en el orden en que se evalúan (gana la primera que coincide):
 *  1. La API (`/api/*`) y toda petición con cabecera `Authorization`: SOLO red. Nunca se guardan.
 *  2. Recursos del cascarón: se sirven de la precaché.
 *  3. Navegación de la SPA: se responde `index.html` (nunca para la API ni para archivos).
 *  4. Todo lo demás: SOLO red. No existe caché de ejecución, así que nada se guarda «por accidente».
 *  5. Si una navegación falla (sin conexión): `offline.html`.
 *
 * Actualización con aviso (`registerType: 'prompt'`): una versión nueva queda en espera; la
 * página pregunta a la persona y, si acepta, envía `SKIP_WAITING`.
 *
 * Las decisiones de qué es «solo red» viven en `sw-policy.ts`, que se prueba sin navegador.
 */
import { clientsClaim, setCacheNameDetails } from 'workbox-core';
import { createHandlerBoundToURL, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import type { PrecacheEntry } from 'workbox-precaching';
import { registerRoute, setCatchHandler, setDefaultHandler } from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';
import {
  APP_SHELL_URL,
  CACHE_PREFIX,
  CACHE_VERSION,
  OFFLINE_URL,
  SKIP_WAITING_MESSAGE,
  isNavigationFallbackAllowed,
  isNetworkOnlyRequest,
  isStaleAppCache,
} from './sw-policy';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

// Nombres versionados: `bienestarpro-shell-v1` (precaché) y `bienestarpro-runtime-v1` (reservada).
setCacheNameDetails({
  prefix: CACHE_PREFIX,
  suffix: CACHE_VERSION,
  precache: 'shell',
  runtime: 'runtime',
});

// 1. La API y todo lo autenticado van directo a la red. Se registra primero a propósito: ninguna
//    regla futura puede quedar por delante de esta.
registerRoute(({ url, request }) => isNetworkOnlyRequest(url, request), new NetworkOnly());

// 2. El cascarón.
precacheAndRoute(self.__WB_MANIFEST);

// 3. Rutas de la SPA: siempre el mismo `index.html` precacheado.
registerRoute(
  ({ url, request }) => isNavigationFallbackAllowed(url, request),
  createHandlerBoundToURL(APP_SHELL_URL),
);

// 4. Sin coincidencia: red, sin caché.
setDefaultHandler(new NetworkOnly());

// 5. Una navegación que falla muestra la página sin conexión en español; lo demás falla como
//    fallaría sin service worker.
setCatchHandler(async ({ request }) => {
  if (request.mode === 'navigate') {
    const offline = await matchPrecache(OFFLINE_URL);
    if (offline) {
      return offline;
    }
  }
  return Response.error();
});

// La versión nueva espera hasta que la persona acepte (o se cierren todas las pestañas).
self.addEventListener('message', (event) => {
  const data: unknown = event.data;
  if (
    typeof data === 'object' &&
    data !== null &&
    (data as { type?: unknown }).type === SKIP_WAITING_MESSAGE
  ) {
    void self.skipWaiting();
  }
});

// Una instalación nueva toma el control de la primera página abierta sin recargarla.
clientsClaim();

// Al activarse se borran las cachés de otra versión (las que llevan nuestro prefijo).
self.addEventListener('activate', (event) => {
  event.waitUntil(deleteStaleCaches());
});

async function deleteStaleCaches(): Promise<void> {
  const names = await self.caches.keys();
  await Promise.all(names.filter(isStaleAppCache).map((name) => self.caches.delete(name)));
}

// Web Push (M2/RF-23): el payload lo produce el API; el service worker solo lo muestra y abre
// la aplicación al tocar la notificación. No se cachea ni se registra el contenido.
self.addEventListener('push', (event) => {
  const data = event.data?.json?.() as
    | { title?: string; body?: string; url?: string }
    | undefined;
  const title = data?.title ?? 'BienestarPro';
  const body = data?.body ?? 'Tienes un aviso nuevo.';
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      data: { url: data?.url ?? '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(
    (event.notification.data as { url?: string } | undefined)?.url ?? '/',
    self.location.origin,
  ).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => client.url === target);
      if (existing) return existing.focus();
      return self.clients.openWindow(target);
    }),
  );
});
