// Barrido de texto en pantalla de los 7 videos: paréntesis (y si su contenido va en cursiva real), párrafos de varias líneas y su justificado.
// Uso: node sweep-text.mjs   -> escribe build/video/_frames/sweep-text.json y lo imprime resumido.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..', '..', '..');
const { chromium } = createRequire(path.join(repo, 'apps', 'web', 'package.json'))('playwright');
const PIECES = { V1: [1500, 990, 'hero-portada'], V2: [1500, 1080, 'caos-a-sistema'], V3: [1920, 856, 'arquitectura-flujo'], V4: [1360, 856, 'ia-local-demo'], V5: [2426, 500, 'cifras'], V6: [1920, 1080, 'cierre'], V7: [1320, 990, 'diagnostico-inicial'] };
const b = await chromium.launch(); const out = {};
for (const [id, [w, h, name]] of Object.entries(PIECES)) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(pathToFileURL(path.join(here, `${id}-${name}.html`)).href); await p.evaluate(() => document.fonts.ready);
  const meta = await p.evaluate(() => window.META);
  const texts = new Map(); const parens = []; const stacks = []; const paras = [];
  const ts = []; for (let t = 0; t < meta.dur; t += 0.25) ts.push(t); ts.push(meta.dur);
  for (const t of ts) {
    const r = await p.evaluate((tt) => {
      window.render(tt);
      const rows = [];
      document.querySelectorAll('svg text').forEach((el) => {
        const s = el.textContent; if (!s || !s.trim()) return;
        const bb = el.getBBox(); const op = parseFloat(getComputedStyle(el).opacity);
        const parts = [...el.childNodes].map((n) => n.nodeType === 3 ? { s: n.textContent, it: false } : { s: n.textContent, it: /Cursiva/.test(n.getAttribute('font-family') || '') || n.getAttribute('font-style') === 'italic' });
        rows.push({ s, x: Math.round(bb.x), y: Math.round(bb.y), h: Math.round(bb.height), parts });
      });
      const fos = [...document.querySelectorAll('foreignObject div')].map((d) => {
        const rg = document.createRange(); rg.selectNodeContents(d);
        const ys = new Set([...rg.getClientRects()].filter((q) => q.width > 0.5).map((q) => Math.round(q.top / 6)));
        const cs = getComputedStyle(d);
        return { s: d.textContent, lines: ys.size, align: cs.textAlign, last: cs.textAlignLast, lang: d.getAttribute('lang') };
      });
      return { rows, fos };
    }, t);
    r.rows.forEach((o) => { if (!texts.has(o.s)) texts.set(o.s, o); });
    r.fos.forEach((f) => { if (!paras.find((q) => q.s === f.s)) paras.push(f); });
  }
  const all = [...texts.values()];
  all.forEach((o) => {
    if (/[()]/.test(o.s)) {
      const outside = o.parts.filter((q) => !q.it).map((q) => q.s).join('');
      const inside = o.parts.filter((q) => q.it).map((q) => q.s).join('');
      parens.push({ text: o.s, italic_content: inside, parens_in_italic: /[()]/.test(inside), parens_upright: (outside.match(/[()]/g) || []).length });
    }
  });
  // etiquetas apiladas: textos con el mismo x (centro) en filas consecutivas (<= 1.7 interlineas)
  const cand = all.filter((o) => !/^\d+$/.test(o.s));
  const used = new Set();
  cand.forEach((a, i) => { if (used.has(i)) return; const grp = [a]; cand.forEach((c, j) => { if (j !== i && !used.has(j) && Math.abs(c.x - a.x) < 3 && Math.abs((c.y - a.y) % Math.max(1, a.h)) < a.h * 0.9 && Math.abs(c.y - a.y) <= a.h * 3.2 && c.y !== a.y) grp.push(c); }); if (grp.length > 1) { grp.forEach((g) => used.add(cand.indexOf(g))); stacks.push(grp.sort((p, q) => p.y - q.y).map((g) => g.s)); } });
  out[id] = { dur: meta.dur, distinct_svg_texts: all.length, parens, html_paragraphs: paras, stacked_label_groups: stacks.length, stacked_examples: stacks.slice(0, 4) };
  await p.close();
}
await b.close();
const dest = path.resolve(here, '..', '..', 'build', 'video', '_frames', 'sweep-text.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 1));
for (const [id, o] of Object.entries(out)) {
  console.log(`${id}: textos SVG distintos=${o.distinct_svg_texts} | con paréntesis=${o.parens.length}${o.parens.map((q) => ` «${q.text}» cursiva=«${q.italic_content}» paréntesis_en_cursiva=${q.parens_in_italic} redondas=${q.parens_upright}`).join(';')} | párrafos HTML=${o.html_paragraphs.length}${o.html_paragraphs.map((q) => ` [${q.lines} líneas, ${q.align}/${q.last}, lang=${q.lang}] «${q.s.slice(0, 40)}…»`).join('')} | grupos de etiquetas apiladas=${o.stacked_label_groups}`);
}
