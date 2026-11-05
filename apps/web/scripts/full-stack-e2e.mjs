/**
 * E2E full-stack real: PostgreSQL/pgvector + Redis + API Nest + Vite + Chromium.
 * Hace login con la cuenta demo, completa el enrolamiento TOTP y llega al inicio.
 * No intercepta `/api`.
 *
 * Uso: node apps/web/scripts/full-stack-e2e.mjs
 * Requisitos: docker, pnpm, dotfiles de la API; puertos libres.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const WEB_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(WEB_DIR, '..', '..');
const requireFromApi = createRequire(join(ROOT, 'apps/api/package.json'));
const { generateSync } = requireFromApi('otplib');

const PFX = 'bp-e2e-full';
const PG_PORT = 55610;
const REDIS_PORT = 56610;
const API_PORT = 55611;
const DEMO_EMAIL = 'coordinacion.demo@bienestarpro.local';
const DEMO_PASSWORD = 'DemoSegura123*';
const JWT_SECRET = 'e2e-full-stack-secret-0123456789abcdef';
const TOTP_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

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

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')} falló:\n${result.stdout}\n${result.stderr}`,
    );
  }
  return result;
}

function waitFor(url, timeoutMs = 60_000) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    const poll = async () => {
      try {
        const response = await fetch(url);
        if (response.ok) return resolve();
      } catch {
        // todavía no
      }
      if (Date.now() > deadline) return reject(new Error(`timeout esperando ${url}`));
      setTimeout(poll, 400);
    };
    void poll();
  });
}

const dbEnv = {
  DATABASE_URL: `postgres://bienestarpro_app:app-e2e-password-2026@127.0.0.1:${PG_PORT}/bienestarpro`,
  MIGRATIONS_DATABASE_URL: `postgres://bienestarpro:owner-e2e-password-2026@127.0.0.1:${PG_PORT}/bienestarpro`,
  APP_DB_PASSWORD: 'app-e2e-password-2026',
  REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}`,
  JWT_SECRET,
  TOTP_ENCRYPTION_KEY: TOTP_KEY,
  DEMO_PASSWORD,
};

let pg;
let redis;
let api;
let vite;
let browser;
let context;
let coordToken;
let aiSidecar;
const surveyLearner = {
  email: 'aprendiz.fullstack@bienestarpro.local',
  password: 'AprendizFull123*',
  document: '990000001',
};

function stopContainer(name) {
  spawnSync('docker', ['stop', name], { stdio: 'ignore' });
}

try {
  run('docker', [
    'run', '-d', '--rm', '--name', `${PFX}-pg`,
    '-p', `127.0.0.1:${PG_PORT}:5432`,
    '-e', 'POSTGRES_USER=bienestarpro',
    '-e', 'POSTGRES_PASSWORD=owner-e2e-password-2026',
    '-e', 'POSTGRES_DB=bienestarpro',
    'pgvector/pgvector:pg17',
  ]);
  pg = `${PFX}-pg`;
  run('docker', [
    'run', '-d', '--rm', '--name', `${PFX}-redis`,
    '-p', `127.0.0.1:${REDIS_PORT}:6379`, 'redis:7-alpine',
  ]);
  redis = `${PFX}-redis`;

  for (let i = 0; i < 60; i += 1) {
    const ready = spawnSync('docker', ['exec', pg, 'pg_isready', '-U', 'bienestarpro', '-d', 'bienestarpro']);
    if (ready.status === 0) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  run('pnpm', ['--filter', '@bienestarpro/contracts', 'build']);
  run('pnpm', ['--filter', '@bienestarpro/api', 'build']);
  run('pnpm', ['--filter', '@bienestarpro/api', 'db:migrate'], dbEnv);
  run('pnpm', ['--filter', '@bienestarpro/api', 'db:provision'], dbEnv);
  run('pnpm', ['--filter', '@bienestarpro/api', 'db:seed', '--', '--demo'], dbEnv);

  const webPort = await freePort();
  const origin = `http://127.0.0.1:${webPort}`;
  aiSidecar = createHttpServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => { raw += chunk; });
    request.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      const json = (payload) => {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify(payload));
      };
      if (request.url === '/chunks') {
        const chunks = String(body.text ?? '').match(/.{1,80}/gs) ?? [];
        json({ chunks, tokens: chunks.map((_, index) => index + 1) });
        return;
      }
      if (request.url === '/embeddings') {
        json({ vectors: (body.texts ?? []).map((_, index) => Array.from({ length: 1024 }, (__, position) => position === index % 1024 ? 1 : 0)) });
        return;
      }
      if (request.url === '/extract') {
        json({ text: Buffer.from(body.content_base64 ?? '', 'base64').toString('utf8'), source_type: 'txt' });
        return;
      }
      if (request.url === '/rag/generate') {
        json({ answer: 'Respuesta simulada.', citations: [], found: false });
        return;
      }
      if (request.url === '/classify') {
        json({ tema: null, tono: null, valido: true });
        return;
      }
      response.writeHead(404).end();
    });
  });
  await new Promise((resolve) => aiSidecar.listen(0, '127.0.0.1', resolve));
  const aiPort = aiSidecar.address().port;

  api = spawn('node', ['apps/api/dist/main.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      ...dbEnv,
      NODE_ENV: 'development',
      HOST: '127.0.0.1',
      PORT: String(API_PORT),
      AI_SIDECAR_URL: `http://127.0.0.1:${aiPort}`,
      CORS_ORIGINS: origin,
      MEETINGS_SCHEDULER_ENABLED: 'false',
      REPORTS_SCHEDULER_ENABLED: 'false',
      PUBLICATIONS_SCHEDULER_ENABLED: 'false',
      EVENTS_REMINDER_SCHEDULER_ENABLED: 'false',
      VISITORS_RETENTION_SCHEDULER_ENABLED: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  api.stdout?.on('data', (chunk) => process.stdout.write(`[api] ${chunk}`));
  api.stderr?.on('data', (chunk) => process.stderr.write(`[api] ${chunk}`));
  api.on('exit', (code) => console.error(`[api] terminó con ${code}`));
  await waitFor(`http://127.0.0.1:${API_PORT}/api/health/ready`);
  const docsResponse = await fetch(`http://127.0.0.1:${API_PORT}/api/docs`);
  const docsHtml = await docsResponse.text();
  const cssResponse = await fetch(`http://127.0.0.1:${API_PORT}/api/docs/swagger-ui.css`);
  if (!docsResponse.ok || !docsHtml.includes('/api/docs/swagger-ui.css') || !cssResponse.ok) {
    throw new Error('Swagger UI local no está sirviendo sus assets');
  }
  const metricsResponse = await fetch(`http://127.0.0.1:${API_PORT}/api/health/metrics`);
  if (!metricsResponse.ok || !(await metricsResponse.text()).includes('bienestarpro_http_requests_total')) {
    throw new Error('Métricas Prometheus no disponibles');
  }

  vite = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], {
    cwd: WEB_DIR,
    env: { ...process.env, VITE_PROXY_TARGET: `http://127.0.0.1:${API_PORT}` },
    stdio: ['ignore', 'ignore', 'inherit'],
    detached: true,
  });
  await waitFor(`${origin}/`);

  browser = await chromium.launch();
  context = await browser.newContext();
  const page = await context.newPage();
  page.on('request', (request) => {
    const header = request.headers()['authorization'];
    if (header?.startsWith('Bearer ')) coordToken = header.slice(7);
  });
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Documento o correo').fill(DEMO_EMAIL);
  await page.getByLabel('Contraseña').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.locator('.auth__secret strong').waitFor({ timeout: 30_000 });
  const secret = (await page.locator('.auth__secret strong').innerText()).trim();
  const code = generateSync({ secret });
  await page.getByLabel('Código de 6 dígitos que muestra la aplicación').fill(code);
  await page.getByRole('button', { name: 'Activar y continuar' }).click();
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  if (!/Hola,/.test(body) && !/Cambia tu contraseña/.test(body)) {
    throw new Error(`estado inesperado tras TOTP:\n${body}`);
  }

  await page.getByRole('button', { name: 'Noticias' }).click();
  await page.getByLabel('Título').fill('Noticia full-stack');
  await page.getByLabel('Contenido').fill('Contenido creado contra la API real.');
  await page.getByRole('button', { name: 'Crear publicación' }).click();
  await page.getByText('Publicación creada en borrador').waitFor();
  await page.getByRole('button', { name: 'Publicar' }).click();
  await page.getByText(/Publicada:/).waitFor();

  await page.getByRole('button', { name: 'Volver' }).click();
  await page.getByRole('button', { name: 'Informes' }).click();
  await page.getByRole('heading', { name: 'Informes' }).waitFor();

  // Kiosco real: el módulo M3 nace inactivo; se habilita en la base y se crea un equipo.
  const centerId = run('docker', [
    'exec', pg, 'psql', '-U', 'bienestarpro', '-d', 'bienestarpro', '-tAc',
    `select center_id from users where email = '${DEMO_EMAIL}'`,
  ]).stdout.trim();
  run('docker', [
    'exec', pg, 'psql', '-U', 'bienestarpro', '-d', 'bienestarpro', '-c',
    `insert into center_modules (center_id, module_key, enabled)
       values ('${centerId}', 'equipment', true)
       on conflict (center_id, module_key) do update set enabled = true;
     insert into equipment (center_id, code, name, serial, owner_name, owner_document, owner_type)
       values ('${centerId}', 'FULL-E2E-1', 'Portátil E2E', 'SN-FULL-E2E', 'Ana E2E', '9001', 'aprendiz')
       on conflict (center_id, code) do update set serial = excluded.serial;`,
  ]);
  // La caché de módulos es de 30 s por proceso; se espera antes de recargar.
  await new Promise((resolve) => setTimeout(resolve, 31_000));
  await page.evaluate(() => { window.location.hash = '/inicio'; });
  await page.reload({ waitUntil: 'commit' });
  await page.getByRole('heading', { name: /Hola,/ }).waitFor();
  await page.getByRole('button', { name: 'Equipos' }).click();
  await page.getByRole('heading', { name: 'Kiosco de portería' }).waitFor();
  await page.getByLabel('Serial del equipo').fill('SN-FULL-E2E');
  await page.getByLabel('Nombre del propietario').fill('Ana E2E');
  await page.locator('#kiosk-document').fill('9001');
  await page.getByRole('button', { name: 'Registrar ingreso' }).click();
  await page.getByText('Ingreso registrado.').waitFor();

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Registrar salida' }).click();
  await page.getByText(/Sin conexión: la salida quedó en la cola local/).waitFor();
  await context.setOffline(false);
  await page.waitForFunction(() => navigator.onLine);
  await page.getByText(/operación\(es\) sincronizada/).waitFor({ timeout: 30_000 });

  const apiCall = async (path, body, method = 'POST') => {
    const response = await fetch(`http://127.0.0.1:${API_PORT}/api${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
        authorization: `Bearer ${coordToken}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return text ? JSON.parse(text) : null;
  };

  await apiCall('/users', {
    document: surveyLearner.document,
    email: surveyLearner.email,
    name: 'Aprendiz Full-Stack',
    password: surveyLearner.password,
    role: 'aprendiz',
  });
  run('docker', [
    'exec', pg, 'psql', '-U', 'bienestarpro', '-d', 'bienestarpro', '-c',
    `update users set must_change_password = false where email = '${surveyLearner.email}'`,
  ]);
  const program = await apiCall('/programs', { name: 'Programa Full-Stack' });
  const group = await apiCall('/groups', {
    programId: program.id,
    code: `FULL-${Date.now().toString().slice(-6)}`,
    journey: 'manana',
  });
  const learner = await apiCall('/learners', {
    groupId: group.id,
    document: surveyLearner.document,
    fullName: 'Aprendiz Full-Stack',
    email: surveyLearner.email,
  });
  await apiCall(`/learners/${learner.id}/consents`, { policyVersion: 'aviso-privacidad-v1' });
  const survey = await apiCall('/surveys', {
    title: 'Encuesta full-stack',
    description: 'Respuesta creada contra la API y PostgreSQL reales.',
    anonymous: false,
    questions: [{ text: '¿Cómo fue la atención?', type: 'unica', required: true, options: [{ label: 'Excelente' }, { label: 'Regular' }] }],
  });
  await apiCall(`/surveys/${survey.id}/publish`, {});
  const pagedGroups = await apiCall('/groups?limit=1', undefined, 'GET');
  if (pagedGroups.length > 1) throw new Error('paginación: /groups?limit=1 devolvió más de una ficha');
  const aiDocument = await apiCall('/ai/documents', {
    title: 'Documento M11 full-stack',
    sourceType: 'txt',
    content: 'Contenido inicial suficiente para el documento de prueba M11.',
  });
  const reindexed = await apiCall(`/ai/documents/${aiDocument.id}`, {
    content: 'Contenido actualizado y suficiente para reindexar el documento M11.',
  }, 'PATCH');
  if (reindexed.version !== 2) {
    throw new Error(`M11: se esperaba versión 2, llegó ${reindexed.version}`);
  }

  await page.evaluate(() => { window.location.hash = '/inicio'; });
  await page.getByRole('heading', { name: /Hola,/ }).waitFor();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByLabel('Documento o correo').fill(surveyLearner.email);
  await page.getByLabel('Contraseña').fill(surveyLearner.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('heading', { name: /Hola,/ }).waitFor();
  await page.getByRole('button', { name: 'Encuestas' }).click();
  await page.getByRole('heading', { name: 'Encuesta full-stack' }).waitFor();
  await page.getByLabel('Excelente').check();
  await page.getByRole('button', { name: 'Enviar respuestas' }).click();
  await page.getByText(/Respuestas enviadas/).waitFor();
  await page.getByText('Ya respondiste esta encuesta.').waitFor();

  console.log('E2E full-stack: OK (auth + publicación + informes + kiosco M3 + offline real + encuesta + M11)');
} finally {
  await browser?.close();
  if (aiSidecar) await new Promise((resolve) => aiSidecar.close(resolve));
  if (vite?.pid) {
    try {
      process.kill(-vite.pid, 'SIGTERM');
    } catch {
      // ya terminó
    }
  }
  api?.kill('SIGTERM');
  if (pg) stopContainer(pg);
  if (redis) stopContainer(redis);
}
