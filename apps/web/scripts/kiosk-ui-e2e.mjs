/**
 * E2E de la UI completa del kiosco (M3/RF-55) en Chromium real.
 *
 * Levanta Vite, simula una sesión de coordinación y la API, navega desde Inicio hasta Equipos,
 * registra un ingreso desde el formulario visible y comprueba que la petición autenticada sale.
 * No usa Vitest ni una base real: el objetivo es la interacción de la interfaz y el contrato HTTP.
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

const json = (body) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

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

  let entryAuthorization = '';
  let entryBody = null;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const key = `${request.method()} ${url.pathname}`;
    if (key === 'POST /api/auth/refresh') {
      await route.fulfill(
        json({
          accessToken: 'e2e-ui-token',
          expiresIn: 900,
          user: {
            id: 'u-coordinacion',
            name: 'Coordinación E2E',
            email: 'coordinacion@bienestarpro.local',
            role: 'coordinacion',
            centerId: 'c1',
          },
          totpEnrollmentRequired: false,
          mustChangePassword: false,
          sharedDevice: false,
          idleTimeoutSeconds: null,
        }),
      );
      return;
    }
    if (key === 'GET /api/me/modules') {
      await route.fulfill(
        json({
          centerId: 'c1',
          modules: [
            {
              id: 'm-equipment',
              key: 'equipment',
              name: 'Equipos portátiles',
              core: false,
              enabled: true,
              available: true,
            },
          ],
        }),
      );
      return;
    }
    if (key === 'POST /api/equipment/kiosk/entry') {
      entryAuthorization = request.headers()['authorization'] ?? '';
      entryBody = request.postDataJSON();
      await route.fulfill(
        json({ visit: { id: 'visit-ui-e2e' }, idempotent: false }),
      );
      return;
    }
    if (key === 'GET /api/equipment/kiosk/inside') {
      await route.fulfill(json([]));
      return;
    }
    if (key === 'GET /api/equipment/visitors' || key === 'GET /api/equipment/history') {
      await route.fulfill(json([]));
      return;
    }
    if (key === 'GET /api/equipment' || key === 'GET /api/equipment/loans') {
      await route.fulfill(json([]));
      return;
    }
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });

  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Equipos' }).click();
  await page.getByRole('heading', { name: 'Kiosco de portería' }).waitFor();
  await page.getByLabel('Serial del equipo').fill('SN-UI-E2E');
  await page.getByLabel('Nombre del propietario').fill('Ana UI E2E');
  await page.locator('#kiosk-document').fill('9001');
  await page.getByRole('button', { name: 'Registrar ingreso' }).click();
  await page.getByText('Ingreso registrado.').waitFor();

  if (entryAuthorization !== 'Bearer e2e-ui-token') {
    throw new Error(`falta el token en la petición: «${entryAuthorization}»`);
  }
  if (entryBody?.serial !== 'SN-UI-E2E' || entryBody?.ownerDocument !== '9001') {
    throw new Error(`cuerpo inesperado: ${JSON.stringify(entryBody)}`);
  }
  console.log('E2E UI kiosco: OK (login simulado + navegación + ingreso autenticado)');
} finally {
  await browser?.close();
  stop();
  spawnSync('sleep', ['0.2']);
}
