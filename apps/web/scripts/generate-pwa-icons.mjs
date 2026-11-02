/**
 * Genera los iconos de la PWA a partir del isotipo de BienestarPro (P1, RNF-12).
 *
 * Salida (todo en `public/`, se versiona):
 *   favicon.svg                    insignia vectorial para la pestaña del navegador
 *   icons/icon-192.png             propósito `any`
 *   icons/icon-512.png             propósito `any`
 *   icons/icon-maskable-512.png    propósito `maskable` (fondo a sangre; el dibujo cabe en la zona segura)
 *   icons/apple-touch-icon.png     180 × 180, sin transparencia (iOS aplica su propia máscara)
 *
 * Fuente del isotipo: red de 5 nodos que dibuja una «B»
 * (docs/sennova/ponencia-v2/src/panels/tools/build-brand.mjs). La carpeta `build/` de esa
 * ponencia no se versiona, por eso la geometría vive aquí. Los colores salen de los tokens del
 * design system (docs/03-ux/02-design-system.md): verde SENA profundo de fondo y trazo blanco.
 *
 * Herramienta: Chromium de Playwright (ya es dependencia de desarrollo; no se agrega nada).
 * Uso (desde apps/web): pnpm pwa:icons
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const PRIMARY = '#2B7A00'; // --bp-primary: contraste 5.40:1 con el blanco del isotipo
const ON_PRIMARY = '#FFFFFF';

/** Centro del dibujo dentro de su caja de 256: (132, 128). El radio al punto más lejano es 121. */
const GLYPH_CENTER = { x: 132, y: 128 };

const GLYPH = `<g fill="none" stroke="${ON_PRIMARY}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="72,48 72,128 72,208"/>
    <path d="M72,48 C140,48 182,58 182,82 C182,106 140,128 72,128 C146,128 192,146 192,170 C192,194 146,208 72,208"/>
  </g>
  <g fill="${ON_PRIMARY}">
    <circle cx="72" cy="48" r="21"/><circle cx="72" cy="208" r="21"/>
    <circle cx="182" cy="82" r="21"/><circle cx="192" cy="170" r="21"/>
    <circle cx="72" cy="128" r="25"/>
  </g>`;

/**
 * Insignia cuadrada de 512 unidades: fondo verde y el isotipo en blanco, centrado.
 * @param {{ size?: number, rounded: boolean, scale: number }} options
 *   `rounded`: esquinas redondeadas con transparencia (iconos `any`); si no, fondo a sangre.
 *   `scale`: tamaño del dibujo. Para `maskable` el punto más lejano debe quedar dentro del círculo
 *   de la zona segura (radio 0.4 × 512 = 204.8): 121 × 1.45 = 175.
 */
function badge({ size, rounded, scale }) {
  const dimensions = size === undefined ? '' : ` width="${size}" height="${size}"`;
  const radius = rounded ? 112 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg"${dimensions} viewBox="0 0 512 512">
  <title>BienestarPro</title>
  <rect width="512" height="512" rx="${radius}" fill="${PRIMARY}"/>
  <g transform="translate(256 256) scale(${scale}) translate(${-GLYPH_CENTER.x} ${-GLYPH_CENTER.y})">
  ${GLYPH}
  </g>
</svg>
`;
}

const ICONS = [
  { file: 'icon-192.png', size: 192, rounded: true, scale: 1.65 },
  { file: 'icon-512.png', size: 512, rounded: true, scale: 1.65 },
  { file: 'icon-maskable-512.png', size: 512, rounded: false, scale: 1.45 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, scale: 1.6 },
];

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, '..', 'public');
const iconsDir = join(publicDir, 'icons');
mkdirSync(iconsDir, { recursive: true });

writeFileSync(join(publicDir, 'favicon.svg'), badge({ rounded: true, scale: 1.75 }));
console.log('public/favicon.svg');

const browser = await chromium.launch();
try {
  for (const { file, size, rounded, scale } of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:transparent">${badge({ size, rounded, scale })}</body></html>`,
    );
    await page.screenshot({
      path: join(iconsDir, file),
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    });
    await page.close();
    console.log(`public/icons/${file} (${size}×${size})`);
  }
} finally {
  await browser.close();
}
