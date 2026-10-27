// Comprobación permanente de desbordamiento: ningún bloque de texto puede salirse de su contenedor
// (la tarjeta o celda que lo contiene, con fondo o borde). Tolerancia 2 px.
// Además marca los textos que quedan "apegados" al borde interno de su contenedor (menos de 10 px), que es
// lo que se ve como colisión al montar la diapositiva.
// Uso: node tools/overflow-check.mjs            (standalone, sobre los _dist/*.html)
//      import { checkOverflow } from './overflow.mjs'   (integrado en build-panels.mjs)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { chromium } from './pw.mjs';

export const TOL = 2;          // px
export const TIGHT = 10;       // px de holgura mínima respecto al borde interno

export async function checkOverflow(page) {
  return await page.evaluate(({ TOL, TIGHT }) => {
    const hasBox = el => {
      const cs = getComputedStyle(el);
      const bg = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor);
      const alpha = bg ? (bg[1].split(/[ ,\/]+/).filter(Boolean)[3] ?? 1) : 1;
      const border = parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0;
      return (alpha > 0.01 && cs.backgroundColor !== 'transparent') || border;
    };
    const inside = (r, box) => r.left >= box.left - TOL && r.right <= box.right + TOL && r.top >= box.top - TOL && r.bottom <= box.bottom + TOL;
    const violations = [], tight = [];
    const leaves = [];
    const walker = document.createTreeWalker(document.querySelector('.panel'), NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!n.textContent.trim() || el.closest('svg') || el.closest('.deco')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      leaves.push({ el, r, text: n.textContent.trim().slice(0, 46) });
    }
    for (const L of leaves) {
      // contenedor más cercano con fondo o borde (la tarjeta/celda)
      let box = null;
      for (let a = L.el.parentElement; a && a.classList.contains('panel'); a = a.parentElement) if (hasBox(a)) { box = a; break; }
      if (!box) continue;
      const br = box.getBoundingClientRect();
      if (!inside(L.r, br)) { violations.push({ text: L.text, box: box.className || box.tagName, over: { right: Math.round(L.r.right - br.right), bottom: Math.round(L.r.bottom - br.bottom), left: Math.round(br.left - L.r.left), top: Math.round(br.top - L.r.top) } }); continue; }
      const cs = getComputedStyle(box);
      const padR = parseFloat(cs.paddingRight) || 0, padB = parseFloat(cs.paddingBottom) || 0, padL = parseFloat(cs.paddingLeft) || 0, padT = parseFloat(cs.paddingTop) || 0;
      const gap = Math.min(L.r.bottom - (br.bottom - padB), (br.right - padR) - L.r.right, L.r.left - (br.left + padL), L.r.top - (br.top + padT));
      if (gap < TIGHT) tight.push({ text: L.text, box: box.className || box.tagName, gap: Math.round(gap) });
    }
    return { violations, tight };
  }, { TOL, TIGHT });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dist = path.resolve(here, '../_dist');
  const files = fs.readdirSync(dist).filter(f => f.endsWith('.html') && !f.startsWith('_'));
  const browser = await chromium.launch();
  let bad = 0;
  console.log('panel | textos fuera de su tarjeta | textos a <10 px del borde interno');
  for (const f of files.sort()) {
    const page = await browser.newPage({ viewport: { width: 2426, height: 1080 } });
    await page.goto(pathToFileURL(path.join(dist, f)).href);
    await page.evaluate(() => document.fonts.ready);
    const { violations, tight } = await checkOverflow(page);
    bad += violations.length;
    console.log(`${f.replace('.html', '')} | ${violations.length ? violations.map(v => `«${v.text}» sale ${v.over.bottom || v.over.right}px (${v.box})`).join('; ') : '0'} | ${tight.length ? tight.map(t => `«${t.text}» a ${t.gap}px`).join('; ') : '0'}`);
    await page.close();
  }
  await browser.close();
  console.log(bad ? `\n${bad} DESBORDAMIENTO(S)` : '\nSin desbordamientos');
  process.exit(bad ? 1 : 0);
}
