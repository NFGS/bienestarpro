/**
 * E2E del login con segundo factor (RF-01/RF-05) en Chromium real.
 * La API se intercepta para probar la secuencia credenciales -> totp_required -> código -> inicio.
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
    await new Promise((resolve) => setTimeout(resolve, 250));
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

  let sawCode = '';
  let publications = [];
  let published = false;
  let answered = false;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/auth/login') {
      const body = request.postDataJSON();
      if (body.identifier === '2002') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            accessToken: 'e2e-learner-token', expiresIn: 900,
            user: { id: 'u-learner', name: 'Aprendiz E2E', email: 'aprendiz@bienestarpro.local', role: 'aprendiz', centerId: 'c1' },
            totpEnrollmentRequired: false, mustChangePassword: false, sharedDevice: false, idleTimeoutSeconds: null,
          }),
        });
        return;
      }
      if (!body.totpCode) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ code: 'totp_required', message: 'Ingresa el código de 6 dígitos.' }),
        });
        return;
      }
      sawCode = body.totpCode;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          accessToken: 'e2e-totp-token',
          expiresIn: 900,
          user: {
            id: 'u-totp',
            name: 'Usuario TOTP',
            email: 'totp@bienestarpro.local',
            role: 'coordinacion',
            centerId: 'c1',
          },
          totpEnrollmentRequired: false,
          mustChangePassword: false,
          sharedDevice: false,
          idleTimeoutSeconds: null,
        }),
      });
      return;
    }
    if (url.pathname === '/api/auth/refresh') {
      await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
      return;
    }
    if (url.pathname === '/api/surveys/available') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{
          id: 's1', title: 'Encuesta E2E', description: 'Prueba', anonymous: true,
          publishedAt: new Date().toISOString(), answered: false,
          questions: [{ id: 'q1', text: '¿Todo bien?', type: 'unica', required: true,
            scaleMin: null, scaleMax: null, options: [{ id: 'o1', label: 'Sí' }] }],
        }]),
      });
      return;
    }
    if (url.pathname === '/api/surveys/s1/responses') {
      answered = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, anonymous: true }) });
      return;
    }
    if (url.pathname === '/api/groups' || url.pathname === '/api/programs') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      return;
    }
    if (url.pathname === '/api/publications' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(publications),
      });
      return;
    }
    if (url.pathname === '/api/publications' && request.method() === 'POST') {
      const body = request.postDataJSON();
      publications = [{
        id: 'p1', type: body.type, title: body.title, content: body.content,
        status: 'borrador', segments: [], createdAt: new Date().toISOString(),
      }];
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(publications[0]) });
      return;
    }
    if (url.pathname === '/api/publications/p1/publish') {
      published = true;
      publications = [{ ...publications[0], status: 'publicada' }];
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recipients: 3, notificationsQueued: 2 }) });
      return;
    }
    if (url.pathname === '/api/me/modules') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          centerId: 'c1',
          modules: ['administration', 'directory', 'notifications', 'publications', 'surveys'].map((key, index) => ({
            id: `m-${index}`,
            key,
            name: key,
            core: true,
            enabled: true,
            available: true,
          })),
        }),
      });
      return;
    }
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });

  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Documento o correo').fill('1001');
  await page.getByLabel('Contraseña').fill('clave-de-prueba');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByLabel('Código de verificación').fill('123456');
  await page.getByRole('button', { name: 'Verificar e ingresar' }).click();
  await page.getByRole('heading', { name: 'Hola, Usuario TOTP' }).waitFor();
  if (sawCode !== '123456') throw new Error('el código TOTP no llegó a la API');

  await page.getByRole('button', { name: 'Noticias' }).click();
  await page.getByLabel('Título').fill('Noticia E2E');
  await page.getByLabel('Contenido').fill('Contenido de prueba E2E');
  await page.getByRole('button', { name: 'Crear publicación' }).click();
  await page.getByRole('button', { name: 'Publicar' }).click();
  await page.getByText(/Publicada: 3 destinatarios/).waitFor();
  if (!published) throw new Error('la publicación no llegó a la API');
  await page.getByRole('button', { name: 'Volver' }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByLabel('Documento o correo').fill('2002');
  await page.getByLabel('Contraseña').fill('clave-de-prueba');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('button', { name: 'Encuestas' }).click();
  await page.getByRole('heading', { name: 'Encuestas', exact: true }).waitFor();
  await page.getByLabel('Sí').check();
  await page.getByRole('button', { name: 'Enviar respuestas' }).click();
  await page.getByText(/Respuestas enviadas/).waitFor();
  if (!answered) throw new Error('la respuesta de encuesta no llegó a la API');
  console.log('E2E login TOTP + publicación + encuesta: OK');
} finally {
  await browser?.close();
  stop();
  spawnSync('sleep', ['0.2']);
}
