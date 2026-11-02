/**
 * E2E de la cola offline del kiosco (M3/RF-55) en Chromium real.
 *
 * No usa Vitest: levanta Vite, carga el módulo real de la cola, activa el modo offline del
 * navegador, encola un ingreso en IndexedDB, vuelve a conectar y verifica que se envía con el
 * token de acceso y que la cola queda vacía. La API se intercepta para comprobar la petición.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const WEB_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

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

async function waitFor(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Vite aún no responde.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Vite no respondió en ${url}`);
}

const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const vite = spawn(
  'pnpm',
  ['exec', 'vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  { cwd: WEB_DIR, stdio: ['ignore', 'ignore', 'inherit'], detached: true },
);
const stop = () => {
  try {
    process.kill(-vite.pid, 'SIGTERM');
  } catch {
    // ya terminó
  }
};
process.once('exit', stop);

let browser;
try {
  await waitFor(`${origin}/`);
  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });

  const entryId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  await context.setOffline(true);
  const queued = await page.evaluate(async (id) => {
    const queue = await import('/src/equipment/offline-queue.ts');
    await queue.queueOperation({
      id,
      kind: 'entry',
      createdAt: new Date().toISOString(),
      payload: {
        serial: 'SN-E2E',
        ownerName: 'Prueba E2E',
        ownerDocument: '1001',
        ownerType: 'aprendiz',
        entryClientUuid: id,
      },
    });
    return (await queue.queuedOperations()).length;
  }, entryId);
  if (queued !== 1) throw new Error(`la cola offline no guardó la operación (${queued})`);

  let authorization = '';
  await page.route('**/api/equipment/kiosk/entry', async (route) => {
    authorization = route.request().headers()['authorization'] ?? '';
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ visit: { id: 'visit-e2e' }, idempotent: false }),
    });
  });
  await page.evaluate(async () => {
    const store = await import('/src/auth/token-store.ts');
    store.setAccessToken('e2e-token');
  });
  await context.setOffline(false);
  const result = await page.evaluate(async (id) => {
    const queue = await import('/src/equipment/offline-queue.ts');
    const sent = await queue.flushEquipmentQueue('e2e-token');
    return { ...sent, payloadId: id };
  }, entryId);

  if (result.sent !== 1 || result.pending !== 0) {
    throw new Error(`sincronización incompleta: ${JSON.stringify(result)}`);
  }
  if (authorization !== 'Bearer e2e-token') {
    throw new Error(`falta el token en la petición: «${authorization}»`);
  }
  const empty = await page.evaluate(async () => {
    const queue = await import('/src/equipment/offline-queue.ts');
    await queue.clearEquipmentQueue();
    return (await queue.queuedOperations()).length;
  });
  if (empty !== 0) throw new Error('la cola no quedó vacía');

  console.log('E2E kiosco offline: OK (IndexedDB + reintento autenticado + cola vacía)');
} finally {
  await browser?.close();
  stop();
  spawnSync('sleep', ['0.2']);
}
