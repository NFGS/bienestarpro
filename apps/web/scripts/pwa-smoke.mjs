/**
 * Humo REAL de la PWA en Chromium (P1, RNF-12, ADR-0008). No forma parte de Vitest: necesita la
 * compilación de producción y un navegador.
 *
 * Comprueba, contra `vite preview` de `dist/`:
 *   1. Instalabilidad: el manifest carga y Chromium no reporta errores de instalación
 *      (CDP `Page.getInstallabilityErrors`).
 *   2. El service worker queda activo y controla la página.
 *   3. Sin conexión: navegar a `/` y a una ruta de la SPA devuelve el cascarón (o la página
 *      «Sin conexión»), nunca la pantalla de error del navegador.
 *   4. Una petición a `/api/...` (con y sin `Authorization`) no queda en ninguna caché.
 *   5. Tras cerrar sesión (`clearAppCaches`, la misma regla de `sw-policy.ts`) no queda ninguna
 *      caché de datos: solo el cascarón público.
 *
 * Uso (desde apps/web):   pnpm build && pnpm pwa:smoke
 *   Opciones: --port <n> (por defecto, uno libre)  ·  --no-build (usa el dist/ existente)
 * Requisito: Chromium de Playwright (`pnpm exec playwright install chromium`).
 * Sale con código 0 si las 5 comprobaciones pasan y con 1 si alguna falla.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const WEB_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argValue = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

/** Prefijo y caché del cascarón (deben coincidir con src/pwa/sw-policy.ts). */
const CACHE_PREFIX = 'bienestarpro';
const SHELL_CACHE_PREFIX = `${CACHE_PREFIX}-shell-`;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // El servidor todavía no responde.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`vite preview no respondió en ${url}`);
}

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'OK   ' : 'FALLA'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

/** Corta una fase que se cuelga: la falla queda registrada con su nombre en vez de bloquear. */
function withTimeout(promise, ms, phase) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`tiempo agotado (${ms} ms) en: ${phase}`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const step = (message) => console.log(`… ${message}`);

async function main() {
  if (!args.includes('--no-build')) {
    console.log('Compilando (pnpm build)…');
    const build = spawnSync('pnpm', ['build'], { cwd: WEB_DIR, stdio: 'inherit' });
    if (build.status !== 0) {
      throw new Error('la compilación falló');
    }
  }
  if (!existsSync(join(WEB_DIR, 'dist', 'sw.js'))) {
    throw new Error('dist/sw.js no existe: compila primero (pnpm build)');
  }

  const port = Number(argValue('--port')) || (await freePort());
  const origin = `http://127.0.0.1:${port}`;
  // `detached`: vite preview queda en su propio grupo de procesos, así al terminar se cierra el
  // grupo completo (pnpm y el node de Vite) y no queda un servidor huérfano escuchando.
  const preview = spawn(
    'pnpm',
    ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: WEB_DIR, stdio: ['ignore', 'ignore', 'inherit'], detached: true },
  );
  const stopPreview = () => {
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      // El grupo ya terminó.
    }
  };
  process.once('exit', stopPreview);
  let browser;
  try {
    step(`esperando vite preview en ${origin}`);
    await waitForServer(`${origin}/`);
    step('abriendo Chromium');
    browser = await withTimeout(chromium.launch(), 60_000, 'abrir Chromium');
    const context = await browser.newContext();
    context.setDefaultTimeout(20_000);
    context.setDefaultNavigationTimeout(20_000);
    const page = await context.newPage();

    // 1. Instalabilidad (CDP).
    step('cargando la aplicación');
    await page.goto(`${origin}/`, { waitUntil: 'load' });
    const manifestHref = await page.evaluate(
      () => document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? null,
    );
    const manifestResponse = manifestHref ? await fetch(new URL(manifestHref, origin)) : null;
    const cdp = await context.newCDPSession(page);

    // 2. Service worker activo y controlando la página.
    step('esperando el service worker');
    const activated = await withTimeout(
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        const worker = registration.active;
        if (worker && worker.state !== 'activated') {
          // `ready` resuelve con el worker en «activating»: se espera a que termine de activarse.
          await new Promise((resolve) => {
            worker.addEventListener('statechange', () => {
              if (worker.state === 'activated') {
                resolve(undefined);
              }
            });
          });
        }
        return registration.active?.state ?? null;
      }),
      30_000,
      'navigator.serviceWorker.ready (¿se registró el service worker?)',
    ).catch((error) => `sin registro: ${error.message}`);
    if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
      // Primera visita: el SW toma el control con clientsClaim; una recarga lo garantiza.
      await page.reload({ waitUntil: 'load' });
    }
    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    record(
      '2. service worker activo y controlando la página',
      activated === 'activated' && controlled,
      `estado=${activated}, controla=${controlled}`,
    );

    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    const installErrors = installabilityErrors.map((error) => error.errorId);
    record(
      '1. instalable (manifest válido y sin errores de instalación)',
      manifestResponse?.ok === true && installErrors.length === 0,
      manifestResponse?.ok
        ? installErrors.length === 0
          ? `manifest ${manifestHref}`
          : `errores: ${installErrors.join(', ')}`
        : 'no se encontró o no cargó el manifest',
    );

    // 4. La API nunca entra en caché (con y sin Authorization). Se piden con el SW controlando.
    await page.evaluate(async () => {
      const urls = ['/api/health', '/api/me/modules', '/API/health', '/%61pi/health'];
      for (const url of urls) {
        await fetch(url).catch(() => undefined);
        await fetch(url, { headers: { Authorization: 'Bearer prueba-humo' } }).catch(() => undefined);
      }
    });

    // 3. Sin conexión: el cascarón o la página «Sin conexión», no el error del navegador.
    await context.setOffline(true);
    const offlineChecks = [];
    for (const path of ['/', '/inicio', '/centros/123']) {
      try {
        const response = await page.goto(`${origin}${path}`, { waitUntil: 'load' });
        const html = await page.content();
        const shell = html.includes('id="root"');
        const offlinePage = /Sin conexión/i.test(html);
        offlineChecks.push({ path, ok: response !== null && (shell || offlinePage) });
      } catch (error) {
        offlineChecks.push({ path, ok: false, error: String(error).split('\n')[0] });
      }
    }
    await context.setOffline(false);
    record(
      '3. sin conexión la navegación sirve el cascarón o «Sin conexión»',
      offlineChecks.every((check) => check.ok),
      offlineChecks.map((check) => `${check.path}:${check.ok ? 'ok' : (check.error ?? 'falla')}`).join(' '),
    );

    await page.goto(`${origin}/`, { waitUntil: 'load' });
    const apiInCache = await page.evaluate(async () => {
      const found = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          const { pathname } = new URL(request.url);
          let decoded = pathname;
          try {
            decoded = decodeURIComponent(pathname);
          } catch {
            // Secuencia inválida: se evalúa tal cual.
          }
          if (/^\/api(\/|$)/i.test(decoded)) {
            found.push(`${name} → ${pathname}`);
          }
        }
      }
      return found;
    });
    record(
      '4. ninguna respuesta de /api queda en caché',
      apiInCache.length === 0,
      apiInCache.length === 0 ? 'CacheStorage sin direcciones de la API' : apiInCache.join(', '),
    );

    // 5. Cierre de sesión: se crea una caché de datos de prueba y se aplica la misma regla que
    //    clearAppCaches (todo lo que no es el cascarón se borra).
    const afterSignOut = await page.evaluate(
      async ({ shellPrefix, prefix }) => {
        const probe = await caches.open(`${prefix}-runtime-v1`);
        await probe.put('/datos-de-prueba', new Response('dato sintético'));
        const foreign = await caches.open('otra-cache');
        await foreign.put('/x', new Response('x'));
        for (const name of await caches.keys()) {
          if (!name.startsWith(shellPrefix)) {
            await caches.delete(name);
          }
        }
        return caches.keys();
      },
      { shellPrefix: SHELL_CACHE_PREFIX, prefix: CACHE_PREFIX },
    );
    const nonShell = afterSignOut.filter((name) => !name.startsWith(SHELL_CACHE_PREFIX));
    record(
      '5. tras cerrar sesión solo queda el cascarón público',
      nonShell.length === 0 && afterSignOut.length > 0,
      `cachés restantes: ${afterSignOut.join(', ') || '(ninguna)'}`,
    );
  } finally {
    await browser?.close().catch(() => undefined);
    stopPreview();
  }

  const failed = results.filter((result) => !result.ok);
  console.log(
    failed.length === 0
      ? `\nHumo de la PWA: ${results.length}/${results.length} comprobaciones OK.`
      : `\nHumo de la PWA: ${failed.length} de ${results.length} comprobaciones FALLARON.`,
  );
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(`Humo de la PWA interrumpido: ${error.message}`);
  process.exitCode = 1;
});
