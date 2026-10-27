/* lib.js — utilidades deterministas para los videos de la ponencia.
   Nada de Date.now ni setTimeout: todo se calcula a partir de t (segundos). */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const L = (window.L = { NS });

  L.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  L.lerp = (a, b, t) => a + (b - a) * t;
  L.easeOut = (t) => 1 - Math.pow(1 - L.clamp(t), 3);
  L.easeInOut = (t) => {
    t = L.clamp(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  L.linear = (t) => L.clamp(t);
  /** Progreso suavizado de un elemento que empieza en s y dura d. */
  L.seg = (t, s, d, e = L.easeOut) => e((t - s) / d);
  /** Ventana de visibilidad con entrada y salida: 1 en [a+fi, b-fo]. */
  L.win = (t, a, b, fi = 0.3, fo = 0.3) =>
    L.easeOut((t - a) / fi) * (1 - L.easeOut((t - (b - fo)) / fo));
  /** Generador pseudoaleatorio con semilla (mulberry32). */
  L.rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  L.hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  L.mix = (a, b, t) => {
    const A = L.hex(a), B = L.hex(b);
    return '#' + A.map((v, i) => Math.round(L.lerp(v, B[i], L.clamp(t))).toString(16).padStart(2, '0')).join('');
  };

  L.el = (tag, attrs = {}, parent = null) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  L.set = (e, attrs) => { for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  /** Texto SVG. attrs.size en px. */
  L.text = (parent, str, attrs = {}) => {
    const a = Object.assign({ 'font-family': "'Work Sans', sans-serif", 'font-size': 28, fill: '#202A19' }, attrs);
    if (a.size) { a['font-size'] = a.size; delete a.size; }
    const t = L.el('text', a, parent);
    t.textContent = str;
    return t;
  };

  /** Ícono Material Symbols (rounded, peso 400) centrado en (cx, cy) con caja `size`. */
  L.icon = (parent, name, cx, cy, size, color) => {
    const d = (window.ICONS || {})[name];
    if (!d) { (window.__warnings = window.__warnings || []).push('icono ausente: ' + name); }
    const g = L.el('g', {}, parent);
    const s = size / 960;
    g.setAttribute('transform', `translate(${cx - size / 2},${cy + size / 2}) scale(${s})`);
    L.el('path', { d: d || '', fill: color }, g);
    return g;
  };

  /** Comprueba que un texto cabe en maxW; si no, deja una advertencia que recoge el build. */
  L.fit = (textEl, maxW, label) => {
    const w = textEl.getComputedTextLength();
    if (w > maxW + 0.5) {
      (window.__warnings = window.__warnings || []).push(`texto ancho ${w.toFixed(0)} > ${maxW} : ${label || textEl.textContent}`);
    }
    return w;
  };

  L.roundedPath = (pts, r) => {
    // Polilínea ortogonal con esquinas redondeadas.
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      const l1 = Math.hypot(x1 - x0, y1 - y0), l2 = Math.hypot(x2 - x1, y2 - y1);
      const rr = Math.min(r, l1 / 2, l2 / 2);
      const ax = x1 - ((x1 - x0) / l1) * rr, ay = y1 - ((y1 - y0) / l1) * rr;
      const bx = x1 + ((x2 - x1) / l2) * rr, by = y1 + ((y2 - y1) / l2) * rr;
      d += ` L${ax} ${ay} Q${x1} ${y1} ${bx} ${by}`;
    }
    const last = pts[pts.length - 1];
    return d + ` L${last[0]} ${last[1]}`;
  };

  /** Isotipo provisional: red de 5 nodos que dibuja una "B" (coordenadas en caja 0..1). */
  L.isotipo = {
    nodes: [
      [0.18, 0.08], // 0 arriba izquierda
      [0.18, 0.50], // 1 centro izquierda
      [0.18, 0.92], // 2 abajo izquierda
      [0.80, 0.29], // 3 bulto superior
      [0.86, 0.71], // 4 bulto inferior
    ],
    edges: [[0, 1], [1, 2], [0, 3], [3, 1], [1, 4], [4, 2]],
  };


  /** Texto SVG con cursiva real SOLO en el contenido de lo que va entre paréntesis; los paréntesis quedan en redonda.
      Work Sans -> 'Work Sans Cursiva' (fonts/WorkSans-Italic.ttf); DM Sans -> su itálica instalada. */
  L.textP = (parent, str, attrs = {}) => {
    const t = L.text(parent, '', attrs);
    const dm = String(attrs['font-family'] || '').includes('DM Sans');
    const add = (s, it) => {
      if (!s) return;
      const ts = L.el('tspan', it ? (dm ? { 'font-style': 'italic' } : { 'font-family': "'Work Sans Cursiva', 'Work Sans', sans-serif" }) : {}, t);
      ts.textContent = s;
    };
    str.split(/(\([^)]*\))/).forEach((part) => {
      const m = part.match(/^\(([^)]*)\)$/);
      if (m) { add('(', false); add(m[1], true); add(')', false); } else add(part, false);
    });
    window.__parenTexts = (window.__parenTexts || []).concat([str]);
    return t;
  };

  /** Párrafo justificado (text-align: justify + text-align-last: left, lang=es, hyphens: auto) dentro de un foreignObject.
      El texto completo se maqueta siempre (la parte aún no "escrita" va oculta), así el reflujo no cambia al escribir. */
  L.para = (parent, x, y, w, str, o = {}) => {
    const XH = 'http://www.w3.org/1999/xhtml';
    const fo = L.el('foreignObject', { x, y, width: w, height: o.h || 300 }, parent);
    const div = document.createElementNS(XH, 'div');
    div.setAttribute('lang', 'es');
    const st = {
      margin: 0, padding: 0, width: w + 'px', 'box-sizing': 'border-box',
      'font-family': o.family || "'Work Sans', sans-serif", 'font-size': (o.size || 32) + 'px', 'font-weight': o.weight || 500,
      'line-height': o.lh || 1.3, color: o.color || '#202A19',
      'text-align': 'justify', 'text-align-last': 'left', hyphens: 'auto', '-webkit-hyphens': 'auto', 'overflow-wrap': 'normal',
    };
    div.style.cssText = Object.entries(st).map(([k, v]) => k + ':' + v).join(';');
    const a = document.createElementNS(XH, 'span'), b = document.createElementNS(XH, 'span');
    b.style.visibility = 'hidden';
    div.appendChild(a); div.appendChild(b); fo.appendChild(div);
    const api = {
      fo, div, str, w,
      set(n) { n = Math.max(0, Math.min(str.length, Math.round(n))); a.textContent = str.slice(0, n); b.textContent = str.slice(n); },
      /** Cajas de línea (top, left, right) del texto completo. */
      lineBoxes() {
        const r = document.createRange(); r.selectNodeContents(div);
        const cur = [...r.getClientRects()].filter((q) => q.width > 0.5);
        const base = div.getBoundingClientRect();
        const rows = [];
        cur.forEach((q) => {
          const top = Math.round(q.top - base.top);
          let row = rows.find((z) => Math.abs(z.top - top) < 6);
          if (!row) { row = { top, left: q.left - base.left, right: q.right - base.left }; rows.push(row); }
          row.left = Math.min(row.left, q.left - base.left); row.right = Math.max(row.right, q.right - base.left);
        });
        return rows.sort((p, q) => p.top - q.top);
      },
      lines() { return api.lineBoxes().length; },
      height() { return div.getBoundingClientRect().height; },
    };
    api.set(str.length);
    (window.__paras = window.__paras || []).push({ text: str, api });
    return api;
  };


  /** Ancho natural (sin saltos) de un texto, medido con el mismo motor HTML que usa L.para (no con texto SVG, que mide distinto). */
  L.measureHTML = (str, o = {}) => {
    const XH = 'http://www.w3.org/1999/xhtml';
    const root = document.querySelector('svg');
    const fo = L.el('foreignObject', { x: 0, y: -3000, width: 4000, height: 200 }, root);
    const span = document.createElementNS(XH, 'span');
    span.style.cssText = 'white-space:nowrap;font-family:' + (o.family || "'Work Sans', sans-serif") + ';font-size:' + (o.size || 32) + 'px;font-weight:' + (o.weight || 500) + ';';
    span.setAttribute('lang', 'es');
    span.textContent = str; fo.appendChild(span);
    const w = span.getBoundingClientRect().width;
    root.removeChild(fo);
    return w;
  };

  window.__warnings = [];
})();
