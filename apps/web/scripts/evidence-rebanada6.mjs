/**
 * Evidencia de la rebanada 6 (M6): noticias y campañas — creación segmentada,
 * publicación con difusión al segmento y analítica agregada.
 * Requisitos: API en http://127.0.0.1:3001, web en http://localhost:5173 y el
 * usuario demo con TOTP enrolado.
 * Uso (desde apps/web): EVIDENCE_USER=<correo> EVIDENCE_PASSWORD=<clave> EVIDENCE_TOTP_SECRET=<secreto> \
 *   node scripts/evidence-rebanada6.mjs   (variables: scripts/lib/evidence-env.mjs)
 */
import { mkdirSync } from 'node:fs';
import { generateSync } from 'otplib';
import { chromium } from 'playwright';
import { readEvidenceEnv } from './lib/evidence-env.mjs';

const {
  baseUrl: BASE,
  outDir: OUT,
  totpSecret: SECRET,
  coordinator: DEMO,
} = readEvidenceEnv();

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

await page.goto(BASE);
await page.waitForSelector('#identifier');
await page.fill('#identifier', DEMO.identifier);
await page.fill('#password', DEMO.password);
await page.click('button[type="submit"]');
await page.waitForSelector('#totp-code');
await page.fill('#totp-code', generateSync({ secret: SECRET }));
await page.click('button[type="submit"]');
await page.waitForSelector('text=Hola,');

await page.click('button:has-text("Noticias")');
await page.waitForSelector('h2:has-text("Crear publicación")');

await page.fill('#pub-title', 'Jornada de salud para aprendices');
await page.fill(
  '#pub-content',
  'La jornada de salud se realizará el viernes en el auditorio principal. Trae tu carné.',
);
await page.selectOption('#pub-segment-type', 'ficha');
await page.selectOption('#pub-segment-value', { label: 'Ficha 2847012' });
await page.click('button:has-text("Crear publicación")');
await page.waitForSelector('text=Publicación creada');

await page.locator('button:has-text("Publicar")').first().click();
await page.waitForSelector('text=Publicada:');

await page.locator('button:has-text("Marcar lectura")').first().click();
await page.locator('button:has-text("Marcar lectura")').first().click();
await page.waitForSelector('text=Lecturas 2');

await page.screenshot({
  path: `${OUT}/rebanada-6-noticias.png`,
  fullPage: true,
});

await browser.close();
console.log('Evidencia lista en', OUT);
