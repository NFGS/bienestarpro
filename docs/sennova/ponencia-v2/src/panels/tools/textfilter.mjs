// Filtro de texto del build de los paneles (se aplica al HTML ya expandido, solo al texto fuera de etiquetas):
//  1) Todo lo que va entre paréntesis se envuelve: "(" + <em>contenido</em> + ")"  (criterio del autor: cursiva en el contenido, paréntesis en redonda).
//     Falla (lanza Error) si queda algún paréntesis sin envolver.
//  2) Guionado en español con patrones TeX (paquete `hyphen`): inserta guiones suaves U+00AD solo dentro de <p>.
//     Chromium con `hyphens:auto` corta mal en español ("arquit-ectura"), por eso el CSS usa `hyphens: manual`.
//  3) Espacio duro entre cifra y "%" (evita "100" al final de una línea y "%" al inicio de la siguiente).
import pkg from './node_modules/hyphen/es/index.js';
const { hyphenateSync } = pkg;

const SKIP_TAGS = new Set(['style', 'script', 'svg', 'title', 'head']);
const NO_BREAK = new Set(['ollama', 'pgvector', 'postgresql', 'whatsapp', 'hevner', 'peffers', 'genero', 'bocco', 'valacich', 'george', 'brooke',
  'weichbroth', 'nudelman', 'charland', 'leroux', 'rivas', 'moran', 'kamaleswari', 'lewis', 'quezada', 'lucio', 'jiménez', 'becerra', 'hurtado', 'barrera',
  'sennova', 'conpes', 'petic', 'multi-tenant', 'embeddings', 'fastapi', 'nestjs', 'design', 'science', 'research', 'tenant', 'multi', 'pgvector', 'frontend', 'backend', 'hub']);

// límites «hyphenate-limit-chars: 7 5 4»: palabra ≥ 7 letras, ≥ 5 letras a la izquierda del corte y ≥ 4 a la derecha.
// Evita cortes como «solu-/ción» (3 a la derecha) o «instructo-/res» (3 a la derecha): quedan «instruc-/tores».
export function hyphenateWord(w, minLeft = 6, minRight = 5) {
  const L = x => x.replace(/[^\p{L}]/gu, '').length;
  if (L(w) < 8 || /\d/.test(w)) return w;
  if (w === w.toUpperCase()) return w;                                    // siglas
  if (NO_BREAK.has(w.toLowerCase().replace(/[^\p{L}-]/gu, ''))) return w;  // nombres propios y términos técnicos
  const parts = hyphenateSync(w, { hyphenChar: '|', minWordLength: 8 }).split('|');
  let out = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const left = L(out), right = L(parts.slice(i).join(''));
    out += (left >= minLeft && right >= minRight ? '\u00ad' : '') + parts[i];
  }
  return out;
}

export function hyphenateText(t) {
  return t.replace(/[\p{L}][\p{L}\-]*/gu, w => (w.includes('-') ? w.split('-').map(x => hyphenateWord(x)).join('-') : hyphenateWord(w)));
}

// Envuelve el texto de un <p>: cada sílaba en <span class="y"> (el guion suave U+00AD queda al final de la sílaba) y cada espacio
// (normal o duro) en <span class="s">. Así el navegador entrega cuadros exactos por sílaba y por espacio (Range por carácter falla tras un guion).
function wrapParagraph(inner, hyphenate) {
  const parts = inner.split(/(<[^>]+>)/g);
  // última palabra del párrafo: no se guiona; y las dos últimas palabras se unen con espacio duro (sin viudas)
  let last = -1;
  for (let i = parts.length - 1; i >= 0; i--) if (!parts[i].startsWith('<') && parts[i].trim()) { last = i; break; }
  if (last >= 0) {
    parts[last] = parts[last].replace(/([^\s\u00a0<>]) ([^\s\u00a0<>]+[^\s\u00a0]*\s*)$/u, '$1\u00a0$2');
  }
  return parts.map((seg, i) => {
    if (seg.startsWith('<') || !seg) return seg;
    return seg.split(/([ \u00a0]+)/).map(tok => {
      if (!tok) return '';
      if (/^[ \u00a0]+$/.test(tok)) return [...tok].map(ch => `<span class="s">${ch}</span>`).join('');
      const isLast = i === last && /\s*$/.test(tok) && seg.trimEnd().endsWith(tok.trimEnd());
      const hy = hyphenate && !isLast ? hyphenateText(tok) : tok;
      const syl = hy.split('\u00ad');
      return syl.map((s, k) => `<span class="y">${s}${k < syl.length - 1 ? '\u00ad' : ''}</span>`).join('');
    }).join('');
  }).join('');
}

export function processHtml(html, { hyphenate = true } = {}) {
  const toks = html.split(/(<!--[\s\S]*?-->|<[^>]+>)/g);
  let skip = 0, wrapped = 0, shy = 0;
  // 1) paréntesis -> (<em>…</em>) en todo el texto visible (fuera de etiquetas y de <style>/<svg>/<head>)
  const step1 = toks.map(tok => {
    if (tok.startsWith('<!--')) return tok;
    if (tok.startsWith('<')) {
      const m = /^<\s*(\/?)\s*([a-zA-Z0-9]+)/.exec(tok);
      if (m && SKIP_TAGS.has(m[2].toLowerCase())) skip += m[1] ? -1 : (/\/>$/.test(tok) ? 0 : 1);
      return tok;
    }
    if (skip > 0 || !tok.trim()) return tok;
    return tok.replace(/\(([^()]*)\)/g, (_, inner) => { wrapped++; return `(<em>${inner}</em>)`; }).replace(/(\d) %/g, '$1\u00a0%');
  }).join('');
  // 2) párrafos: guionado + envoltura por sílaba/espacio
  let result = step1.replace(/(<p\b[^>]*>)([\s\S]*?)(<\/p>)/g, (m, open, inner, close) => {
    const w = wrapParagraph(inner, hyphenate);
    shy += (w.match(/\u00ad/g) || []).length;
    return open + w + close;
  });
  // 3) verificación: en el texto visible, todo "(" va seguido de <em> y todo ")" precedido de </em>
  let sk = 0, visible = '';
  for (const tok of result.split(/(<!--[\s\S]*?-->|<[^>]+>)/g)) {
    if (tok.startsWith('<!--')) continue;
    if (tok.startsWith('<')) {
      const m = /^<\s*(\/?)\s*([a-zA-Z0-9]+)/.exec(tok);
      if (m) { const n = m[2].toLowerCase(); if (SKIP_TAGS.has(n)) sk += m[1] ? -1 : (/\/>$/.test(tok) ? 0 : 1); if (n === 'em' && sk === 0) visible += tok.toLowerCase().replace(/\s+/g, ''); }
      continue;
    }
    if (sk === 0) visible += tok;
  }
  const bad = [...visible.matchAll(/\((?!<em>)|(?<!<\/em>)\)/g)].map(m => visible.slice(Math.max(0, m.index - 25), m.index + 25));
  if (bad.length) throw new Error('Paréntesis sin envolver en <em>: ' + bad.join(' | '));
  return { html: result, wrapped, shy };
}
