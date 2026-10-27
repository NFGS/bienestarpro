// Comprobación geométrica de rejillas: por hilera, top/bottom coinciden (±2 px); gap horizontal y vertical uniformes (±2 px); bordes izquierdo/derecho alineados.
// Uso: node tools/geometry.mjs  (lee _dist/*.html ya generados por build-panels.mjs)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from './pw.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '../_dist');
const JOBS = {
  P4: { name: 'P4-objetivos', sel: '.it', size: [2426, 1080] },
  P5: { name: 'P5-justificacion', sel: '.card[data-layer]', size: [2426, 1080] },
  P6: { name: 'P6-marco', sel: '.card[data-layer]', size: [2426, 1080] },
  P7: { name: 'P7-metodologia', sel: '.card[data-layer]', size: [2426, 1080], gapV: false },
  P8: { name: 'P8-diagnostico', sel: '.card[data-layer]', size: [1056, 1080] },
  P9: { name: 'P9-modulos', sel: '.card[data-layer]', size: [2426, 1080] },
  P14: { name: 'P14-impactos', sel: '.card[data-layer]', size: [2426, 1080] },
};
const TOL = 2;
const browser = await chromium.launch();
let fail = 0;
console.log('panel | hileras (tarjetas) top/bottom | gap H | gap V | bordes | resultado');
for (const [k, job] of Object.entries(JOBS)) {
  const page = await browser.newPage({ viewport: { width: job.size[0], height: job.size[1] } });
  await page.goto(pathToFileURL(path.join(dist, `${job.name}.html`)).href);
  await page.evaluate(() => document.fonts.ready);
  const boxes = await page.evaluate(sel => [...document.querySelectorAll(sel)].map(e => { const r = e.getBoundingClientRect(); return { id: e.dataset.id, t: r.top, b: r.bottom, l: r.left, r: r.right }; }), job.sel);
  const leg = await page.evaluate(() => { const e = document.querySelector('.leg'); if (!e) return null; const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom }; });
  const rows = [];
  for (const b of boxes.sort((a, c) => a.t - c.t || a.l - c.l)) {
    const row = rows.find(r => Math.abs(r.t - b.t) <= TOL);
    if (row) row.cards.push(b); else rows.push({ t: b.t, cards: [b] });
  }
  const gapsH = [], gapsV = []; let ok = true; const desc = [];
  rows.forEach((row, i) => {
    row.cards.sort((a, c) => a.l - c.l);
    const tops = row.cards.map(c => c.t), bots = row.cards.map(c => c.b);
    const dT = Math.max(...tops) - Math.min(...tops), dB = Math.max(...bots) - Math.min(...bots);
    if (dT > TOL || dB > TOL) ok = false;
    desc.push(`H${i + 1}[${row.cards.length}] ${Math.min(...tops).toFixed(0)}–${Math.max(...bots).toFixed(0)} (Δ${dT.toFixed(1)}/${dB.toFixed(1)})`);
    for (let j = 1; j < row.cards.length; j++) gapsH.push(row.cards[j].l - row.cards[j - 1].r);
    if (i > 0 && job.gapV !== false) gapsV.push(row.t - Math.max(...rows[i - 1].cards.map(c => c.b)));
  });
  if (leg && job.gapV !== false) gapsV.push(leg.t - Math.max(...rows[rows.length - 1].cards.map(c => c.b)));
  const spread = a => (a.length ? Math.max(...a) - Math.min(...a) : 0);
  const all = [...gapsH, ...gapsV];
  if (spread(gapsH) > TOL || spread(gapsV) > TOL) ok = false;
  if (job.gapV !== false && job.name !== 'P8-diagnostico' && job.name !== 'P4-objetivos' && spread(all) > TOL) ok = false;   // gap H = gap V donde hay cuadrícula completa
  const lefts = rows.map(r => r.cards[0].l), rights = rows.map(r => r.cards[r.cards.length - 1].r);
  const dL = spread(lefts), dR = spread(rights);
  if (dL > TOL || dR > TOL) ok = false;
  if (!ok) fail++;
  const f = a => (a.length ? [...new Set(a.map(g => g.toFixed(1)))].join('/') : '—');
  console.log(`${k} | ${desc.join(' ; ')} | H=${f(gapsH)} | V=${f(gapsV)} | L Δ${dL.toFixed(1)} R Δ${dR.toFixed(1)} | ${ok ? 'OK' : 'FALLA'}`);
  await page.close();
}
await browser.close();
process.exit(fail ? 1 : 0);
