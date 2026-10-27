// Genera la marca BienestarPro: isotipo SVG + PNG 1024 (color, blanco, navy).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from './pw.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../../build/assets/brand');
fs.mkdirSync(out, { recursive: true });

const NAVY = '#00304D', GREEN = '#39A900';
const N = { n1: [72, 48], n2: [72, 128], n3: [72, 208], n4: [182, 82], n5: [192, 170] };
const pts = (...k) => k.map(x => N[x].join(',')).join(' ');

// "B" hecha de red: tallo (n1-n2-n3) y dos paneles (n1-n4-n2, n2-n5-n3).
function iso({ line, stem, bowl, hub, title = true }) {
  const node = (k, fill, r = 21) => `<circle cx="${N[k][0]}" cy="${N[k][1]}" r="${r}" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="Isotipo BienestarPro">${title ? '<title>BienestarPro</title>' : ''}
  <g fill="none" stroke="${line}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="${pts('n1', 'n2', 'n3')}"/>
    <path d="M72,48 C140,48 182,58 182,82 C182,106 140,128 72,128 C146,128 192,146 192,170 C192,194 146,208 72,208"/>
  </g>
  ${node('n1', stem)}${node('n3', stem)}${node('n4', bowl)}${node('n5', bowl)}${node('n2', hub, 25)}
</svg>
`;
}
const variants = {
  color: iso({ line: NAVY, stem: NAVY, bowl: GREEN, hub: GREEN }),
  blanco: iso({ line: '#FFFFFF', stem: '#FFFFFF', bowl: '#FFFFFF', hub: '#FFFFFF' }),
  navy: iso({ line: NAVY, stem: NAVY, bowl: NAVY, hub: NAVY }),
};
fs.writeFileSync(path.join(out, 'isotipo.svg'), variants.color);
fs.writeFileSync(path.join(out, 'isotipo-blanco.svg'), variants.blanco);
fs.writeFileSync(path.join(out, 'isotipo-navy.svg'), variants.navy);

// Wordmark horizontal (texto convertido en contorno vía Chromium no es posible; se deja con DM Sans por nombre
// y se rasteriza a PNG con la fuente instalada). El SVG depende de DM Sans instalada.
const wm = (c1, c2, iconSvgInner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 256" role="img" aria-label="BienestarPro"><title>BienestarPro</title>
<g>${iconSvgInner}</g>
<text x="270" y="162" font-family="DM Sans, sans-serif" font-weight="700" font-size="120" fill="${c1}" letter-spacing="-2">Bienestar<tspan fill="${c2}">Pro</tspan></text></svg>
`;
const inner = v => v.replace(/^<svg[^>]*>/, '').replace('</svg>\n', '').replace(/<title>.*?<\/title>/, '');
fs.writeFileSync(path.join(out, 'wordmark.svg'), wm(NAVY, GREEN, inner(variants.color)));
fs.writeFileSync(path.join(out, 'wordmark-blanco.svg'), wm('#FFFFFF', '#FFFFFF', inner(variants.blanco)));

const browser = await chromium.launch();
async function png(svg, file, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${w}" height="${h}" `)}</body></html>`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, file), omitBackground: true });
  await page.close();
}
await png(variants.color, 'isotipo-color-1024.png', 1024, 1024);
await png(variants.blanco, 'isotipo-blanco-1024.png', 1024, 1024);
await png(variants.navy, 'isotipo-navy-1024.png', 1024, 1024);
await png(fs.readFileSync(path.join(out, 'wordmark.svg'), 'utf8'), 'wordmark-color-2200x512.png', 2200, 512);
await png(fs.readFileSync(path.join(out, 'wordmark-blanco.svg'), 'utf8'), 'wordmark-blanco-2200x512.png', 2200, 512);
await browser.close();
console.log(fs.readdirSync(out));
