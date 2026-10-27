// build-video.mjs — renderiza los videos de la ponencia de forma determinista.
// Uso:
//   node build-video.mjs V5 V3            # genera MP4 + póster de cada pieza
//   node build-video.mjs all
//   node build-video.mjs V5 --still=3.2   # solo un fotograma de prueba en build/video/_frames/_still-V5.png
//   opciones: --crf=20
// Cada pieza es un HTML que expone window.render(t) y window.META = {dur, loop, poster}.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..'); // docs/sennova/ponencia-v2
const outDir = path.join(root, 'build', 'video');
const framesRoot = path.join(outDir, '_frames');
const repo = path.resolve(root, '..', '..', '..');
const require = createRequire(path.join(repo, 'apps', 'web', 'package.json'));
const { chromium } = require('playwright');

const FPS = 30;
const PIECES = {
  V1: { name: 'hero-portada', w: 1500, h: 990 },
  V2: { name: 'caos-a-sistema', w: 1500, h: 1080 },
  V3: { name: 'arquitectura-flujo', w: 1920, h: 856 },
  V4: { name: 'ia-local-demo', w: 1360, h: 856, crf: 14 },
  V5: { name: 'cifras', w: 2426, h: 500 },
  V6: { name: 'cierre', w: 1920, h: 1080 },
  V7: { name: 'diagnostico-inicial', w: 1320, h: 990, crf: 14 },
};

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
let ids = args.filter((a) => !a.startsWith('--'));
if (ids.includes('all')) ids = Object.keys(PIECES);
if (!ids.length) { console.error('Indica V1..V6 o all'); process.exit(1); }

// 1) icons.js a partir de src/video/icons/*.svg (el path de cada ícono, viewBox 0 -960 960 960)
const iconsDir = path.join(here, 'icons');
const icons = {};
for (const f of fs.readdirSync(iconsDir).filter((f) => f.endsWith('.svg'))) {
  const svg = fs.readFileSync(path.join(iconsDir, f), 'utf8');
  const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(' ');
  icons[f.replace(/\.svg$/, '')] = d;
}
fs.writeFileSync(path.join(here, 'icons.js'), 'window.ICONS = ' + JSON.stringify(icons) + ';\n');

fs.mkdirSync(framesRoot, { recursive: true });
// Sin suavizado de texto por subpíxeles (LCD): evita franjas de color en los bordes de las letras (colores que no son de la paleta).
const browser = await chromium.launch({ args: ['--disable-lcd-text', '--font-render-hinting=none'] });

for (const id of ids) {
  const cfg = PIECES[id];
  const base = `${id}-${cfg.name}`;
  const html = path.join(here, `${base}.html`);
  const page = await browser.newPage({ viewport: { width: cfg.w, height: cfg.h }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(pathToFileURL(html).href);
  await page.evaluate(() => document.fonts.ready);
  const meta = await page.evaluate(() => window.META);
  const fontsOk = await page.evaluate(() => document.fonts.check('700 20px "DM Sans"') && document.fonts.check('400 20px "Work Sans"'));
  if (!fontsOk) console.warn(`${id}: fuentes DM Sans / Work Sans no disponibles`);

  const shot = async (t, file) => {
    // Reintenta ante un cuelgue puntual del navegador (la captura es determinista: repetirla da el mismo cuadro).
    for (let intento = 1; ; intento++) {
      try {
        await page.evaluate((tt) => window.render(tt), t);
        await page.screenshot({ path: file, type: 'png', clip: { x: 0, y: 0, width: cfg.w, height: cfg.h }, timeout: 120000 });
        return;
      } catch (e) {
        if (intento >= 3) throw e;
        console.warn(`${id}: reintento ${intento} en t=${t.toFixed(3)} (${e.message.split('\n')[0]})`);
      }
    }
  };

  if (opt.still !== undefined) {
    const f = path.join(framesRoot, `_still-${id}.png`);
    await shot(parseFloat(opt.still), f);
    const warns = await page.evaluate(() => window.__warnings);
    console.log(`${id} still t=${opt.still} -> ${f}`, warns.length ? warns : '', logs.join('\n'));
    await page.close();
    continue;
  }

  const fdir = path.join(framesRoot, id);
  fs.mkdirSync(fdir, { recursive: true });
  const n = Math.round(meta.dur * FPS);
  for (let i = 0; i < n; i++) {
    // bucle: n cuadros en [0, dur); una vez: el último cuadro cae en t = dur (estado final)
    const t = meta.loop ? i / FPS : (i / (n - 1)) * meta.dur;
    await shot(t, path.join(fdir, `f${String(i).padStart(5, '0')}.png`));
  }
  const poster = path.join(outDir, `${base}-poster.png`);
  await shot(meta.poster, poster);
  const warns = await page.evaluate(() => window.__warnings);
  await page.close();

  const mp4 = path.join(outDir, `${base}.mp4`);
  execFileSync('ffmpeg', [
    '-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(fdir, 'f%05d.png'),
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-movflags', '+faststart', '-an', '-crf', String(opt.crf ?? cfg.crf ?? 20), '-preset', 'slow', mp4,
  ], { stdio: 'inherit' });
  const mb = (fs.statSync(mp4).size / 1048576).toFixed(2);
  console.log(`${id}: ${mp4} (${mb} MB, ${n} cuadros)`, warns.length ? '\n  ADVERTENCIAS: ' + warns.join('\n  ') : '', logs.length ? '\n  ' + logs.join('\n  ') : '');
}
await browser.close();
