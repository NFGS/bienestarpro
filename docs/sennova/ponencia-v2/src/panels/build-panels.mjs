// Renderiza paneles HTML -> PNG RGBA (todos transparentes) y exporta capas animables con Playwright/Chromium.
// Uso: node build-panels.mjs [P4 P5 ...]
//   build/panels/<ID>-<slug>.png            panel completo (respaldo y hoja de contacto)
//   build/panels/<ID>/<ID>-base.png         lo no animado
//   build/panels/<ID>/<ID>-LNN-<id>.png     una capa por elemento [data-layer][data-id], caja + 48 px de margen
//   build/panels/<ID>/layers.json
//   src/panels/_dist/<ID>.report.json       mediciones del DOM (fuentes, justificado, contraste, paréntesis, cursiva real)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from './tools/pw.mjs';
import { processHtml } from './tools/textfilter.mjs';
import { checkOverflow } from './tools/overflow.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const iconsDir = path.join(root, 'build/assets/icons');
const outDir = path.join(root, 'build/panels');
const evid = path.resolve(root, '../../04-construccion/evidencias');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.join(here, '_dist'), { recursive: true });

export const PANELS = {
  P4: 'P4-objetivos', P5: 'P5-justificacion', P6: 'P6-marco', P7: 'P7-metodologia', P8: 'P8-diagnostico', P9: 'P9-modulos',
  P10: 'P10-pilares', P11: 'P11-rag', P12: 'P12-ux', P13: 'P13-entregables', P14: 'P14-impactos', P15: 'P15-conclusiones',
};
const SIZE = { P8: [1056, 1080], P10: [1040, 1080] };
const ORIGIN = { P8: [1370, 0], P10: [1386, 0] };   // x del panel dentro de la zona de contenido (ZC), en px a 200 ppi
const MARGIN = 48;
const JUSTIFY_MAX = 2.2;

const iconSvg = n => fs.readFileSync(path.join(iconsDir, `${n}.svg`), 'utf8').trim();
function expand(html) {
  return html
    .replace(/\{\{i:([\w-]+)\}\}/g, (_, n) => iconSvg(n).replace('<svg ', '<svg class="g" aria-hidden="true" focusable="false" '))
    .replace(/\{\{p:([\w-]+)\}\}/g, (_, n) => iconSvg(n).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''))
    .replace(/\{\{ev:([\w.-]+)\}\}/g, (_, n) => pathToFileURL(path.join(evid, n)).href)
    .replace(/\{\{cap:([\w.-]+)\}\}/g, (_, n) => pathToFileURL(path.join(root, 'build/assets/capturas', n)).href)
    .replace(/\{\{css\}\}/g, '../panel.css');
}

const want = process.argv.slice(2);
const ids = Object.keys(PANELS).filter(k => !want.length || want.includes(k));
const pad = n => String(n).padStart(2, '0');
const browser = await chromium.launch();
let bad = 0;
for (const k of ids) {
  const name = PANELS[k];
  const [W, H] = SIZE[k] || [2426, 1080];
  const dist = path.join(here, '_dist', `${name}.html`);
  const filtered = processHtml(expand(fs.readFileSync(path.join(here, `${name}.html`), 'utf8')));   // lanza Error si queda un paréntesis sin <em>
  fs.writeFileSync(dist, filtered.html);
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(pathToFileURL(dist).href);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: 'html,body,.panel{background:transparent!important}' });   // el PNG es siempre transparente (la diapositiva aporta el fondo)
  await page.waitForTimeout(250);

  // ---- mediciones en el DOM renderizado ----
  const report = await page.evaluate(({ W, H, JUSTIFY_MAX, TARGET }) => {
    const issues = [], low = [], long = [];
    const MX = 40, MY = 8;
    const parse = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return [0, 0, 0, 0]; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; };
    const hex = a => '#' + a.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
    const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const effBg = el => {   // fondo efectivo sobre blanco (la diapositiva es clara)
      const chain = []; for (let e = el; e; e = e.parentElement) chain.unshift(e);
      let base = [255, 255, 255];
      for (const e of chain) { const bg = parse(getComputedStyle(e).backgroundColor); if (bg[3] > 0) base = base.map((v, i) => bg[3] * bg[i] + (1 - bg[3]) * v); }
      return base;
    };
    for (const el of document.querySelectorAll('.panel *')) {
      if (el.closest('.deco') || el.closest('svg')) continue;
      const cs = getComputedStyle(el);
      if (el.scrollHeight > el.clientHeight + 1 && cs.overflow !== 'visible' && el.clientHeight > 0) issues.push(`clip-y ${el.className || el.tagName}`);
      if (el.children.length === 0 && el.textContent.trim()) {
        const r = el.getBoundingClientRect();
        if (r.right > W - MX + 1 || r.left < MX - 1 || r.bottom > H + 8 || r.top < -8) issues.push(`fuera-de-margen "${el.textContent.trim().slice(0, 30)}" [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
      }
    }
    for (const card of document.querySelectorAll('.card, .chip, .box')) {
      const cr = card.getBoundingClientRect();
      for (const t of card.querySelectorAll('p,h2,h3,span,li,div')) {
        if (t.closest('svg')) continue;
        if (t.children.length === 0 && t.textContent.trim()) {
          const r = t.getBoundingClientRect();
          if (r.bottom > cr.bottom + 0.5 || r.right > cr.right + 0.5) issues.push(`sobresale-de-tarjeta "${t.textContent.trim().slice(0, 28)}" por ${Math.round(Math.max(r.bottom - cr.bottom, r.right - cr.right))}px`);
        }
      }
    }
    // tamaño de fuente real, contraste por par texto/fondo
    let min = 1e9, parenDom = 0;
    const pairs = {};
    const walker = document.createTreeWalker(document.querySelector('.panel'), NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!n.textContent.trim() || el.closest('svg') || el.closest('.deco')) continue;
      parenDom += (n.textContent.match(/\(/g) || []).length;
      const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize);
      const dm = el.closest('[data-min]');
      const need = dm ? +dm.dataset.min : (el.closest('h2,h3') ? 48 : 40);
      min = Math.min(min, fs);
      if (fs < need) low.push(`${fs}px<${need} "${n.textContent.trim().slice(0, 30)}"`);
      const fg = parse(cs.color), bg = effBg(el);
      const eff = fg.slice(0, 3).map((v, i) => fg[3] * v + (1 - fg[3]) * bg[i]);
      const key = hex(eff) + '|' + hex(bg) + '|t';
      const r = ratio(eff, bg);
      if (!pairs[key]) pairs[key] = { fg: hex(eff), bg: hex(bg), ratio: r, kind: 'texto', fs, sample: n.textContent.trim().slice(0, 40), n: 0 };
      pairs[key].n++; pairs[key].fs = Math.min(pairs[key].fs, fs);
    }
    for (const ic of document.querySelectorAll('.panel .ic, .panel .status svg')) {
      if (ic.closest('.deco')) continue;
      const cs = getComputedStyle(ic);
      const bgEl = ic.classList.contains('ic') ? ic : ic.parentElement;
      const fg = parse(cs.color), bg = effBg(bgEl);
      const eff = fg.slice(0, 3).map((v, i) => fg[3] * v + (1 - fg[3]) * bg[i]);
      const key = hex(eff) + '|' + hex(bg) + '|g';
      if (!pairs[key]) pairs[key] = { fg: hex(eff), bg: hex(bg), ratio: ratio(eff, bg), kind: 'gráfico', fs: 0, sample: String(ic.getAttribute('class') || ic.tagName), n: 0 };
      pairs[key].n++;
    }
    // párrafos: líneas > 3 (aviso), justificado y espacios entre palabras en líneas justificadas no finales
    const sigCache = {};
    const normalSpace = el => {   // ancho del espacio NATURAL de la fuente (sin interletrado ni word-spacing del afinador)
      const cs = getComputedStyle(el);
      const sig = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join('|');
      if (sigCache[sig] === undefined) {
        const box = document.createElement('div');
        box.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;';
        const mk = t => { const s = document.createElement('span'); s.style.cssText = `font-style:${cs.fontStyle};font-weight:${cs.fontWeight};font-size:${cs.fontSize};font-family:${cs.fontFamily};letter-spacing:0;word-spacing:0;font-optical-sizing:auto;`; s.textContent = t; box.appendChild(s); return s; };
        const a = mk('a a'), b2 = mk('aa');
        document.body.appendChild(box);
        sigCache[sig] = a.getBoundingClientRect().width - b2.getBoundingClientRect().width;
        box.remove();
      }
      return sigCache[sig];
    };
    const measureP = (p, lh) => {   // mide con los cuadros de <span class="y"> (sílabas) y <span class="s"> (espacios): exactos, a diferencia de Range por carácter tras un guion
      const out = { ratio: 0, minRatio: 99, text: '', lines: 0, lastLen: 99, lastText: '', fragLeft: 99, fragRight: 99, fragText: '', cuts: 0, cutList: [] };
      const ys = [...p.querySelectorAll('span.y')], ss = [...p.querySelectorAll('span.s')];
      if (!ys.length) return out;
      const rectOf = el => { const q = el.getClientRects(); return q.length ? q[0] : el.getBoundingClientRect(); };
      const yr = ys.map(y => ({ el: y, r: rectOf(y), t: y.textContent.replace(/\u00ad/g, '') }));
      const tops = [...new Set(yr.map(o => Math.round(o.r.top)))].sort((a2, b2) => a2 - b2);
      const lineOf = r => { for (let i = 0; i < tops.length; i++) if (Math.abs(tops[i] - r.top) < lh / 2) return i; return 0; };
      yr.forEach(o => { o.line = lineOf(o.r); });
      out.lines = tops.length;
      // orden de lectura de todos los spans (y + s) para localizar el espacio entre dos sílabas consecutivas
      const all = [...p.querySelectorAll('span.y, span.s')];
      for (let i = 0; i < all.length; i++) {
        const el = all[i]; if (!el.classList.contains('s')) continue;
        const prev = all.slice(0, i).reverse().find(x => x.classList.contains('y')), next = all.slice(i + 1).find(x => x.classList.contains('y'));
        if (!prev || !next) continue;
        const lp = lineOf(rectOf(prev)), ln = lineOf(rectOf(next));
        if (lp !== ln) continue;                                        // espacio de fin de línea: no se estira
        if (lp >= out.lines - 1) continue;                              // última línea: no se justifica
        const w = rectOf(el).width, r = w / normalSpace(el);
        if (r < out.minRatio) out.minRatio = r;
        if (r > out.ratio) { out.ratio = r; out.text = all.filter(x => lineOf(rectOf(x)) === lp).map(x => (x.classList.contains('s') ? ' ' : x.textContent.replace(/\u00ad/g, ''))).join('').replace(/\s+/g, ' ').trim().slice(0, 70); }
      }
      // última línea (viudas)
      const lastTxt = [];
      for (const el of all) { if (el.classList.contains('y')) { if (lineOf(rectOf(el)) === out.lines - 1) lastTxt.push(el.textContent.replace(/\u00ad/g, '')); } else { const nx = all[all.indexOf(el) + 1]; if (nx && nx.classList.contains('y') && lineOf(rectOf(nx)) === out.lines - 1 && lastTxt.length) lastTxt.push(' '); } }
      out.lastText = lastTxt.join('').trim(); out.lastLen = out.lastText.length;
      // palabras cortadas: sílabas consecutivas (sin espacio entre ellas) en líneas distintas
      {   // cortes posibles del párrafo: se listan todos, para revisarlos (aunque la línea no los use)
        const L2 = s2 => (s2.match(/\p{L}/gu) || []).length;
        for (const w of p.textContent.replace(/\u00ad/g, '\u0001').split(/\s+/)) {
          if (!w.includes('\u0001')) continue;
          const parts = w.split('\u0001');
          let acc = 0;                       // los puntos de corte son acumulativos: lo que va antes del corte cuenta entero
          for (let k = 0; k < parts.length - 1; k++) {
            const left = acc + L2(parts[k]);
            const right = parts.slice(k + 1).reduce((a, x) => a + L2(x), 0);
            acc = left;
            out.cutList.push({ word: w.replace(/\u0001/g, ''), left, right, used: false });
          }
        }
      }
      let word = [];
      const flush = () => {
        for (let j = 1; j < word.length; j++) if (word[j].line !== word[j - 1].line) {
          const L = s => (s.match(/\p{L}/gu) || []).length;
          const left = L(word.slice(0, j).map(o => o.t).join('')), right = L(word.slice(j).map(o => o.t).join(''));
          out.cuts++; if (left < out.fragLeft) out.fragLeft = left;
          if (right < out.fragRight) { out.fragRight = right; out.fragText = word.map(o => o.t).join(''); }
          out.cutList.push({ word: word.map(o => o.t).join('').replace(/\u00ad/g, ''), left, right, used: true });
        }
        word = [];
      };
      for (const el of all) { if (el.classList.contains('s')) flush(); else word.push(yr.find(o => o.el === el)); }
      flush();
      return out;
    };
    const worst = { ratio: 0, minRatio: 99, text: '', where: '' };
    const tuned = [], stats = [], capNames = [];
    let justified = 0, notJustified = [];
    for (const p of document.querySelectorAll('.panel p, .panel .txt')) {
      if (p.closest('.deco')) continue;
      const cs = getComputedStyle(p);
      const lh = parseFloat(cs.lineHeight), h = p.getBoundingClientRect().height;
      const lines = Math.round(h / lh);   // el recuento definitivo se hace DESPUÉS del afinador (más abajo)
      if (lines < 2) continue;
      if (p.classList.contains('cap')) { capNames.push(p.textContent.trim().slice(0, 30)); continue; }
      if (cs.textAlign !== 'justify' || !/^(left|start)$/.test(cs.textAlignLast)) notJustified.push(p.textContent.trim().slice(0, 30));
      justified++;
      let m = measureP(p, lh);
      const hard = t => t.ratio <= 2.0 && t.minRatio >= 0.85 && t.lastLen >= 8 && t.fragLeft >= 3 && t.fragRight >= 3;
      const soft = t => t.fragLeft >= 4;
      const score = t => t.ratio + (t.minRatio < 0.85 ? 10 * (0.85 - t.minRatio) + 1 : 0) + (t.lastLen < 8 ? 10 : 0) + (t.fragLeft < 3 || t.fragRight < 3 ? 10 : 0) + (t.fragLeft < 4 ? 0.45 : 0) + (t.lines > 3 ? (t.lines - 3) * 8 : 0);   // un párrafo de cuerpo no puede pasar de 3 líneas
      let extra = 0, used = { pad: 0, ls: 0, ws: 0 };
      if (!(hard(m) && soft(m))) {                                      // afinador por intervención mínima: ensancho/estrecho ≤ 24 px, tracking ±2,4 %, espacio −9 %; solo si no basta, escalo (hasta 80 px) y por último una línea más
        const base = parseFloat(cs.paddingRight) || 0, ls0 = cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing), fsz = parseFloat(cs.fontSize);
        const apply = (add, dls, dws) => { p.style.paddingRight = (base + Math.max(add, 0)) + 'px'; p.style.marginRight = Math.min(add, 0) + 'px'; p.style.letterSpacing = (ls0 + dls * fsz) + 'px'; p.style.wordSpacing = (dws * fsz) + 'px'; };
        const cand = [];
        for (const dws of [0, -0.03, -0.06, -0.09]) for (const dls of [0, -0.008, 0.008, -0.016, 0.016, -0.024, 0.024]) for (const add of [0, -8, 8, -16, 16, -24, 24, 32, 40, 48, 56, 64, 72, 80])
          cand.push({ add, dls, dws, cost: Math.abs(add) / 8 + Math.abs(dls) / 0.008 * 0.7 + Math.abs(dws) / 0.03 * 0.7 + (Math.abs(add) > 24 ? 6 : 0) });
        cand.sort((x, y) => x.cost - y.cost);
        let chosen = null, bestAny = { t: m, c: { add: 0, dls: 0, dws: 0 } };
        const lineCap = m.lines > 3 ? 3 : m.lines;                       // los párrafos de cuerpo no pasan de 3 líneas: se prueban primero las variantes más ajustadas
        for (const pass of [[lineCap, true], [lineCap, false], [lineCap + 1, true], [lineCap + 1, false]]) {
          for (const c of cand) {
            apply(c.add, c.dls, c.dws);
            const t = measureP(p, lh);
            if (score(t) < score(bestAny.t) - 0.01) bestAny = { t, c };
            if (t.lines <= pass[0] && hard(t) && (!pass[1] || soft(t))) { chosen = { t, c }; break; }
          }
          if (chosen) break;
        }
        const pick = chosen || bestAny;
        apply(pick.c.add, pick.c.dls, pick.c.dws);
        extra = pick.t.lines - m.lines; used = { pad: pick.c.add, ls: pick.c.dls, ws: pick.c.dws };
        tuned.push({ text: p.textContent.trim().slice(0, 28), pad: pick.c.add, ls: pick.c.dls, ws: pick.c.dws, from: +m.ratio.toFixed(2), to: +pick.t.ratio.toFixed(2), extraLines: extra, ok: !!chosen });
        m = pick.t;
        if (m.ratio > TARGET && m.lines > 1) {   // no se puede justificar sin abrir un río: se alinea a la izquierda
          p.style.textAlign = 'left'; p.style.wordSpacing = '0px';
          // y se busca el ancho que deja la última línea más larga (evita viudas)
          let bestL = measureP(p, lh); const add0 = used.pad, ls0b = used.ls;
          for (let add = -24; add <= 200; add += 4) {
            apply(add, ls0b, 0);
            const t = measureP(p, lh);
            if (t.lastLen > bestL.lastLen || (t.lastLen === bestL.lastLen && t.ratio < bestL.ratio)) { bestL = t; used = { pad: add, ls: ls0b, ws: 0 }; }
          }
          apply(used.pad, used.ls, 0);
          m = bestL; m.leftAlign = true;
          tuned.push({ text: p.textContent.trim().slice(0, 28), leftAlign: true, pad: used.pad, lastLen: m.lastLen, to: +m.ratio.toFixed(2) });
        }
      }
      if (m.lines > 3) long.push(`${m.lines} líneas "${p.textContent.trim().slice(0, 30)}"`);
      stats.push({ pad: used.pad, leftAlign: !!m.leftAlign, cutList: m.cutList || [], text: p.textContent.trim().slice(0, 28), lines: m.lines, ratio: +m.ratio.toFixed(2), minRatio: +m.minRatio.toFixed(2), lastLen: m.lastLen, lastText: m.lastText.slice(0, 30), fragLeft: m.fragLeft, fragRight: m.fragRight, cuts: m.cuts, fragText: m.fragText });
      if (m.ratio > worst.ratio && !m.leftAlign) { worst.ratio = m.ratio; worst.text = m.text; worst.minRatio = m.minRatio; worst.where = p.textContent.trim().slice(0, 24); }
    }
    return { issues, low, long, min, parenDom, justified, notJustified, worst, tuned, stats, capNames, pairs: Object.values(pairs), text: document.querySelector('.panel').innerText.replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim() };
  }, { W, H, JUSTIFY_MAX, TARGET: 2.0 });

  // ninguna etiqueta de estado (.status) puede solaparse con el texto (título o párrafos) de su tarjeta
  const overlaps = await page.evaluate(() => {
    const out = [];
    for (const chip of document.querySelectorAll('.card .status, .chip.state .status')) {
      const card = chip.closest('.card'); if (!card) continue;
      const cr = chip.getBoundingClientRect();
      for (const t of card.querySelectorAll('h3, p')) {
        const rg = document.createRange(); rg.selectNodeContents(t);
        for (const q of rg.getClientRects()) if (q.width > 0 && q.left < cr.right + 8 && q.right > cr.left - 8 && q.top < cr.bottom + 4 && q.bottom > cr.top - 4) { out.push(card.dataset.id || 'card'); break; }
      }
    }
    return out;
  });

  // solapes entre capas: dos elementos [data-layer] no pueden intersecarse (salvo que uno contenga al otro, o sea una flecha/hilo de conexión)
  const layerOverlaps = await page.evaluate(() => {
    const els = [...document.querySelectorAll('[data-layer]')].map(e => ({ e, id: e.dataset.id, r: e.getBoundingClientRect() }));
    const out = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i], b2 = els[j];
      if (/^(flecha|hilo)/.test(a.id) || /^(flecha|hilo)/.test(b2.id)) continue;
      if (a.e.contains(b2.e) || b2.e.contains(a.e)) continue;
      const ox = Math.min(a.r.right, b2.r.right) - Math.max(a.r.left, b2.r.left), oy = Math.min(a.r.bottom, b2.r.bottom) - Math.max(a.r.top, b2.r.top);
      if (ox <= 2 || oy <= 2) continue;
      // Contención geométrica: un elemento completamente dentro de otro es diseño (p. ej. una tarjeta
      // apoyada sobre el bloque de color de su sección), no un solape. Solo cuenta si el área
      // común es menor que el área del menor de los dos (solape parcial real).
      const area = a.r.width * a.r.height, areaB = b2.r.width * b2.r.height, inter = ox * oy;
      const smaller = Math.min(area, areaB);
      if (inter >= smaller * 0.98) continue;
      out.push(`${a.id} × ${b2.id} (${Math.round(ox)}×${Math.round(oy)} px)`);
    }
    return out;
  });
  // ningún texto puede salirse de su tarjeta (comprobación permanente, tolerancia 2 px)
  const { violations: overflowViolations, tight: overflowTight } = await checkOverflow(page);

  // cursiva real: toda <em> debe resolverse a un archivo "Italic" (no oblicua sintetizada)
  const cdp = await context.newCDPSession(page);
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const { root: docRoot } = await cdp.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: docRoot.nodeId, selector: 'em' });
  const emFonts = {};
  for (const nodeId of nodeIds) {
    const r = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    for (const f of r.fonts) emFonts[f.postScriptName] = (emFonts[f.postScriptName] || 0) + f.glyphCount;
  }
  const emFake = Object.keys(emFonts).filter(f => !/italic/i.test(f));

  const png = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: png, omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } });
  fs.writeFileSync(path.join(here, '_dist', `${name}.txt`), report.text);

  // ---- capas animables ----
  const layerDir = path.join(outDir, k);
  fs.mkdirSync(layerDir, { recursive: true });
  const els = await page.evaluate(() => [...document.querySelectorAll('[data-layer]')].map((el, idx) => {
    const r = el.getBoundingClientRect();
    return { id: el.dataset.id, order: +el.dataset.layer, idx, x: r.left, y: r.top, w: r.width, h: r.height };
  }));
  els.sort((a, b) => a.order - b.order || a.idx - b.idx);
  await page.evaluate(() => { const s = document.createElement('style'); s.id = 'ex'; document.head.appendChild(s); });
  const setCss = css => page.evaluate(c => { document.getElementById('ex').textContent = c; }, css);
  await setCss('[data-layer],[data-layer] *{visibility:hidden!important}');
  const baseFile = `${k}-base.png`;
  await page.screenshot({ path: path.join(layerDir, baseFile), omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } });
  const layers = [];
  for (const L of els) {
    const x0 = Math.max(0, Math.floor(L.x - MARGIN)), y0 = Math.max(0, Math.floor(L.y - MARGIN));
    const x1 = Math.min(W, Math.ceil(L.x + L.w + MARGIN)), y1 = Math.min(H, Math.ceil(L.y + L.h + MARGIN));
    await page.evaluate(idx => {
      document.querySelectorAll('[data-export]').forEach(e => e.removeAttribute('data-export'));
      document.querySelectorAll('[data-layer]')[idx].setAttribute('data-export', '1');
    }, L.idx);
    await setCss('html,body,.panel{background:transparent!important}.panel *{visibility:hidden!important}[data-export],[data-export] *{visibility:visible!important}');
    const file = `${k}-L${pad(L.order)}-${L.id}.png`;
    await page.screenshot({ path: path.join(layerDir, file), omitBackground: true, clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } });
    layers.push({ id: L.id, file, x: x0, y: y0, w: x1 - x0, h: y1 - y0, order: L.order });
  }
  const meta = { panel: name, size: [W, H], ppi: 200 };
  if (ORIGIN[k]) meta.origin = ORIGIN[k];
  Object.assign(meta, { base: baseFile, layers });
  fs.writeFileSync(path.join(layerDir, 'layers.json'), JSON.stringify(meta));

  const minContrast = Math.min(...report.pairs.filter(p => p.kind === 'texto').map(p => p.ratio));
  const minGraphic = Math.min(...report.pairs.filter(p => p.kind === 'gráfico').map(p => p.ratio), 99);
  const problems = [];
  if (report.issues.length) problems.push('maquetación');
  if (report.low.length) problems.push('piso de fuente');
  if (report.worst.ratio > JUSTIFY_MAX) problems.push(`justificado ${report.worst.ratio.toFixed(2)}×`);
  const tight = report.stats.filter(s => s.minRatio < 0.8);
  if (tight.length) problems.push('espacio demasiado cerrado (<0,8×) en ' + tight.map(s => '«' + s.text.slice(0, 18) + '»').join(', '));
  if (report.notJustified.length) problems.push('párrafo sin justificar');
  const shortLast = report.stats.filter(s => s.lastLen < 8), badFrag = report.stats.filter(s => s.fragLeft < 3 || s.fragRight < 3);
  if (shortLast.length) problems.push('viuda: última línea < 8 caracteres en ' + shortLast.map(s => '«' + s.lastText + '»').join(', '));
  if (badFrag.length) problems.push('fragmento < 3 letras en ' + badFrag.map(s => s.fragText).join(', '));
  const badCuts = report.stats.flatMap(s => (s.cutList || []).filter(c => c.right < 4 || c.left < 3).map(c => `«${c.word}» ${c.left}/${c.right}`));
  if (badCuts.length) problems.push('corte con < 4 letras a la derecha o < 3 a la izquierda: ' + [...new Set(badCuts)].join(', '));
  if (report.parenDom !== filtered.wrapped) problems.push(`paréntesis DOM ${report.parenDom} ≠ envueltos ${filtered.wrapped}`);
  if (emFake.length) problems.push('cursiva sintetizada ' + emFake.join(','));
  if (overlaps.length) problems.push('etiqueta de estado pisa texto: ' + overlaps.join(','));
  if (layerOverlaps.length) problems.push('capas solapadas: ' + layerOverlaps.join('; '));
  if (overflowViolations.length) problems.push('texto fuera de su tarjeta: ' + overflowViolations.map(v => `«${v.text}» (${v.box}, ${v.over.bottom || v.over.right}px)`).join('; '));
  if (minContrast < 4.5) problems.push(`contraste texto ${minContrast.toFixed(2)}`);
  if (minGraphic < 3) problems.push(`contraste gráfico ${minGraphic.toFixed(2)}`);
  console.log(`${k.padEnd(4)} ${name}.png min-font=${report.min}px capas=${layers.length} justificado(peor)=${report.worst.ratio.toFixed(2)}×${report.tuned.length ? ' (afinados ' + report.tuned.length + ')' : ''} em=${filtered.wrapped} shy=${filtered.shy} última-línea-mín=${Math.min(...report.stats.map(s => s.lastLen), 99)} fragmento-mín=${Math.min(...report.stats.flatMap(s => [s.fragLeft, s.fragRight]), 99)} contraste-min=${minContrast.toFixed(2)} ${problems.length ? 'PROBLEMAS: ' + problems.join('; ') : 'ok'}${report.long.length ? ' (párrafos>3 líneas: ' + report.long.length + ')' : ''}`);
  [...new Set(report.issues)].forEach(i => console.log('   !', i));
  report.low.forEach(i => console.log('   <piso', i));
  report.long.forEach(i => console.log('   >3 líneas', i));
  fs.writeFileSync(path.join(here, '_dist', `${k}.report.json`), JSON.stringify({ panel: name, min: report.min, overflowViolations, overflowTight, justified: report.justified, worst: report.worst, tuned: report.tuned, stats: report.stats, capNames: report.capNames, parenDom: report.parenDom, wrapped: filtered.wrapped, shy: filtered.shy, emFonts, pairs: report.pairs, long: report.long, overlaps, problems }, null, 1));
  fs.writeFileSync(path.join(here, '_dist', `${k}.min.txt`), String(report.min));
  bad += problems.length;
  await context.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
