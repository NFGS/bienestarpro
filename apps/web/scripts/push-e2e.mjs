/**
 * E2E local de Web Push en Chromium real.
 *
 * Sirve la compilación de producción por HTTPS con un certificado efímero, registra el service
 * worker real y entrega un mensaje push mediante el servicio de prueba del protocolo DevTools
 * (`ServiceWorker.deliverPushMessage`). Comprueba que la notificación queda visible en el
 * navegador. No depende de FCM ni de un proveedor externo.
 *
 * Uso: node apps/web/scripts/push-e2e.mjs
 * Requisitos: `pnpm --filter @bienestarpro/web build` y un certificado en
 * /tmp/opencode/bp/push-e2e (ver make-cert.sh).
 */
import { createServer } from 'node:https';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const WEB_DIR = join(import.meta.dirname, '..');
const DIST = join(WEB_DIR, 'dist');
const CERT_DIR = '/tmp/opencode/bp/push-e2e';
const PORT = 4199;
const ORIGIN = `https://localhost:${PORT}`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

if (
  !existsSync(join(CERT_DIR, 'server-key.pem')) ||
  !existsSync(join(CERT_DIR, 'server-cert.pem'))
) {
  mkdirSync(CERT_DIR, { recursive: true });
  const generated = spawnSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', join(CERT_DIR, 'server-key.pem'),
    '-out', join(CERT_DIR, 'server-cert.pem'),
    '-days', '1', '-subj', '/CN=localhost',
  ]);
  if (generated.status !== 0) {
    throw new Error('No se pudo generar el certificado TLS efímero con openssl.');
  }
}

const [key, cert] = await Promise.all([
  readFile(join(CERT_DIR, 'server-key.pem')),
  readFile(join(CERT_DIR, 'server-cert.pem')),
]);

const server = createServer({ key, cert }, async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', ORIGIN);
    const relative = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.(\/|\\|$))+/, '');
    let path = join(DIST, relative);
    if (relative === '/' || !(await stat(path).catch(() => null))?.isFile()) {
      path = join(DIST, 'index.html');
    }
    const body = await readFile(path);
    response.writeHead(200, { 'Content-Type': MIME[extname(path)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});

await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

let browser;
try {
  browser = await chromium.launch({
    args: ['--ignore-certificate-errors', '--allow-insecure-localhost'],
  });
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  await context.grantPermissions(['notifications'], { origin: ORIGIN });
  const page = await context.newPage();

  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  );

  const cdp = await context.newCDPSession(page);
  const registrations = [];
  cdp.on('ServiceWorker.workerRegistrationUpdated', (event) => {
    registrations.splice(0, registrations.length, ...event.registrations);
  });
  await cdp.send('ServiceWorker.enable');

  await page.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(
    () => navigator.serviceWorker.getRegistration().then((item) => Boolean(item?.active)),
    null,
    { timeout: 20_000 },
  );

  const registration = registrations.find(
    (item) => !item.isDeleted && item.scopeURL.startsWith(ORIGIN),
  );
  if (!registration) throw new Error('no se registró el service worker');

  await cdp.send('ServiceWorker.deliverPushMessage', {
    origin: ORIGIN,
    registrationId: registration.registrationId,
    data: JSON.stringify({
      title: 'BienestarPro',
      body: 'Push de prueba local',
      url: '/',
    }),
  });

  await page.waitForFunction(async () => {
    const ready = await navigator.serviceWorker.ready;
    const notifications = await ready.getNotifications();
    return notifications.some((item) => item.body === 'Push de prueba local');
  }, null, { timeout: 10_000 });

  console.log('E2E push local: OK (HTTPS + service worker + notificación visible)');
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
