/* V7 · Del proceso anterior a los hallazgos — 1320x990, 18 s, una vez.
   Fondo: recorte exacto de image4.png en la posición donde se coloca (x 0,60 in, y 2,00 in, 6,60 x 4,95 in en la diapositiva 8).
   Tres escenas: 0–6 s proceso anterior · 6–12 s cómo se hizo el diagnóstico · 12–18 s hallazgos preliminares.
   Sin voz, sin fotos, sin personas reconocibles (siluetas geométricas), sin citas, cifras ni nombres. Paleta común. */
(function () {
  const W = 1320, H = 990, TAU = Math.PI * 2;
  window.META = { dur: 18, loop: false, poster: 18 };
  const NAVY = '#00304D', TITLE = '#002C45', GREEN = '#39A900', DEEP = '#007832', INK = '#202A19', SUB = '#46513F', SURFACE = '#F6F6F6',
    AMBER = '#FDC300', PALE = '#E4F3DA', HAIR = '#C9D3CC', NOTE = '#E8ECE6', HEAD = "'DM Sans', sans-serif";
  const THREAD = '#4F9B73'; // verde profundo aclarado sobre blanco (contraste de gráfico ≥ 3:1)
  const SHOW_STATUS = true; // chips de estado como en el panel P8 (evita sugerir que ya se aplicaron entrevistas u observaciones)
  const svg = document.getElementById('stage');
  const bg = L.el('image', { x: 0, y: 0, width: W, height: H }, svg);
  bg.setAttribute('href', 'assets/bg-V7.png');

  // Capas en orden de apilado
  const gH = L.el('g', {}, svg), gS1 = L.el('g', {}, svg), gCards2 = L.el('g', {}, svg),
    gLine2 = L.el('g', {}, svg), gTools = L.el('g', {}, svg), gTxt2 = L.el('g', {}, svg), gS3 = L.el('g', {}, svg), gPill = L.el('g', {}, svg);
  // Hilos y siluetas van en un solo grupo: el grupo se aplana y luego se desvanece, así navy y verde no se mezclan por transparencia.
  const gThr1 = L.el('g', {}, gS1), gSil = L.el('g', {}, gS1);

  // ---------- Encabezados de escena ----------
  const heads = ['Proceso anterior', 'Diagnóstico', 'Hallazgos preliminares'].map((s) =>
    L.text(gH, s, { x: 64, y: 118, 'font-family': HEAD, 'font-weight': 700, 'font-size': 54, fill: TITLE }));

  // ---------- Escena 1: siluetas geométricas + herramientas dispersas ----------
  const ACTORS = [
    { label: 'Funcionarios', cx: 190, cy: 330, color: NAVY },
    { label: 'Instructores', cx: 1130, cy: 330, color: DEEP },
    { label: 'Aprendices', cx: 660, cy: 705, color: GREEN },
  ];
  ACTORS.forEach((a) => {
    L.el('circle', { cx: a.cx, cy: a.cy - 52, r: 34, fill: a.color }, gSil);
    L.el('path', { d: `M${a.cx - 68} ${a.cy + 50} V${a.cy + 28} C${a.cx - 68} ${a.cy + 2} ${a.cx - 36} ${a.cy - 8} ${a.cx} ${a.cy - 8} C${a.cx + 36} ${a.cy - 8} ${a.cx + 68} ${a.cy + 2} ${a.cx + 68} ${a.cy + 28} V${a.cy + 50} Z`, fill: a.color }, gSil);
    L.text(gSil, a.label, { x: a.cx, y: a.cy + 106, 'text-anchor': 'middle', 'font-family': HEAD, 'font-weight': 700, 'font-size': 30, fill: NAVY });
  });

  // Herramientas (cada una termina como un nodo del diagnóstico)
  const NODE_X = (k) => 189 + 314 * k, NODE_Y = 372;
  const TOOLS = [
    { id: 'note', icon: 'sticky_note_2', bg: NOTE, st: '#46513F', fg: INK, base: [470, 400], ph: 0.0, node: 0, nicon: 'groups' },
    { id: 'chat', icon: 'chat_bubble', bg: GREEN, st: DEEP, fg: '#FFFFFF', base: [530, 565], ph: 0.35, node: 1, nicon: 'forum' },
    { id: 'form', icon: 'description', bg: '#FFFFFF', st: DEEP, fg: NAVY, base: [800, 572], ph: 0.6, node: 2, nicon: 'document-search' },
    { id: 'sheet', icon: 'table_chart', bg: PALE, st: DEEP, fg: DEEP, base: [850, 405], ph: 0.85, node: 3, nicon: 'bar-chart' },
  ];
  TOOLS.forEach((o) => {
    const g = L.el('g', {}, gTools);
    o.g = g;
    o.rect = L.el('rect', { x: -60, y: -60, width: 120, height: 120, rx: 26, fill: o.bg, stroke: o.st, 'stroke-width': 3 }, g);
    o.old = L.icon(g, o.icon, 0, 0, 74, o.fg);
    o.new = L.icon(g, o.nicon, 0, 0, 62, '#FFFFFF');
  });
  const byId = Object.fromEntries(TOOLS.map((o) => [o.id, o]));

  // Hilos que se cruzan: actor -> herramientas
  const LINKS = [['F', 'note'], ['F', 'chat'], ['F', 'sheet'], ['I', 'sheet'], ['I', 'form'], ['I', 'note'], ['A', 'chat'], ['A', 'form'], ['A', 'sheet']];
  const anchor = { F: [190, 340], I: [1130, 340], A: [660, 715] };
  const links = LINKS.map((l, k) => ({
    from: anchor[l[0]], tool: byId[l[1]], k,
    // Un solo color para todos los hilos: al cruzarse (y por el suavizado de bordes) no aparece ningún tono intermedio nuevo.
    path: L.el('path', { fill: 'none', stroke: THREAD, 'stroke-width': 3.5, 'stroke-linecap': 'round' }, gThr1),
    dot: L.el('circle', { r: 7, fill: GREEN, stroke: NAVY, 'stroke-width': 2 }, gThr1),
    sp: 0.22 + 0.05 * (k % 5),
  }));

  // ---------- Escena 2: línea de cuatro nodos ----------
  const NODES = [
    { title: 'Reunión', status: 'Realizada' },
    { title: 'Entrevistas', status: 'Instrumento elaborado' },
    { title: 'Observación', status: 'Instrumento elaborado' },
    { title: 'Línea base', status: 'Por medir' },
  ];
  const CARD_Y = 288, CARD_W = 290, CARD_H = 392;
  const line2 = L.el('line', { x1: NODE_X(0), y1: NODE_Y, x2: NODE_X(3), y2: NODE_Y, stroke: DEEP, 'stroke-width': 5, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': 100 }, gLine2);
  const arrows2 = [1, 2, 3].map((k) => L.el('polygon', { points: `${NODE_X(k) - 62},${NODE_Y} ${NODE_X(k) - 82},${NODE_Y - 11} ${NODE_X(k) - 82},${NODE_Y + 11}`, fill: DEEP, opacity: 0 }, gLine2));
  const runner = L.el('circle', { r: 11, fill: GREEN, stroke: NAVY, 'stroke-width': 3, opacity: 0 }, gLine2);
  const cards2 = NODES.map((n, k) => L.el('rect', { x: NODE_X(k) - CARD_W / 2, y: CARD_Y, width: CARD_W, height: CARD_H, rx: 30, fill: '#FFFFFF', stroke: HAIR, 'stroke-width': 2, opacity: 0 }, gCards2));
  const titles2 = NODES.map((n, k) => L.text(gTxt2, n.title, { x: NODE_X(k), y: 494, 'text-anchor': 'middle', 'font-family': HEAD, 'font-weight': 700, 'font-size': 36, fill: NAVY, opacity: 0 }));
  titles2.forEach((t, k) => L.fit(t, CARD_W - 30, NODES[k].title));
  const STAT = {
    'Realizada': { fill: DEEP, fg: '#FFFFFF', icon: 'check', ic: '#FFFFFF', lines: ['Realizada'] },
    'Instrumento elaborado': { fill: PALE, fg: INK, icon: 'description', ic: DEEP, lines: ['Instrumento', 'elaborado'] },
    'Por medir': { fill: AMBER, fg: INK, icon: 'hourglass', ic: INK, lines: ['Por medir'] },
  };
  const chips2 = NODES.map((n, k) => {
    const st = STAT[n.status], g = L.el('g', { opacity: 0 }, gTxt2), cx = NODE_X(k), w = 250, h = 88, y = 538;
    L.el('rect', { x: cx - w / 2, y, width: w, height: h, rx: 28, fill: st.fill, stroke: st.fill === PALE ? DEEP : 'none', 'stroke-width': 2 }, g);
    L.icon(g, st.icon, cx - w / 2 + 36, y + h / 2, 36, st.ic);
    st.lines.forEach((ln, i) => {
      const yy = y + h / 2 + (i - (st.lines.length - 1) / 2) * 31 + 9;
      const t = L.text(g, ln, { x: cx - w / 2 + 68, y: yy, 'font-size': 27, 'font-weight': 600, fill: st.fg });
      L.fit(t, w - 68 - 14, ln);
    });
    return g;
  });
  if (!SHOW_STATUS) chips2.forEach((g) => g.setAttribute('display', 'none'));

  // ---------- Escena 3: hallazgos -> requisitos ----------
  const FIND = [
    { l: ['Información', 'dispersa'], icon: 'dataset' },
    { l: ['Avisos', 'tardíos'], icon: 'schedule' },
    { l: ['Gestión', 'manual'], icon: 'touch-app' },
    { l: ['Conocimiento', 'sin organizar'], icon: 'library-books' },
  ];
  const F_Y = 232, F_H = 262, FIN = { x: 160, y: 644, w: 1000, h: 190 };
  const TX = (k) => 330 + 220 * k; // puntos de llegada en el borde superior de la tarjeta final
  const find = FIND.map((f, k) => {
    const cx = NODE_X(k), g = L.el('g', { opacity: 0 }, gS3);
    const rect = L.el('rect', { x: cx - CARD_W / 2, y: F_Y, width: CARD_W, height: F_H, rx: 30, fill: SURFACE, stroke: HAIR, 'stroke-width': 2 }, g);
    const ring = L.el('circle', { cx, cy: F_Y + 76, r: 46, fill: 'none', stroke: GREEN, 'stroke-width': 5, opacity: 0 }, g);
    const circ = L.el('circle', { cx, cy: F_Y + 76, r: 46, fill: '#C3CCC4' }, g);
    L.icon(g, f.icon, cx, F_Y + 76, 58, '#FFFFFF');
    const tt = f.l.map((ln, i) => {
      const t = L.text(g, ln, { x: cx, y: F_Y + 178 + i * 40, 'text-anchor': 'middle', 'font-family': HEAD, 'font-weight': 700, 'font-size': 33, fill: SUB });
      L.fit(t, CARD_W - 30, ln);
      return t;
    });
    const d = `M${cx} ${F_Y + F_H} C${cx} ${F_Y + F_H + 80} ${TX(k)} ${FIN.y - 80} ${TX(k)} ${FIN.y}`;
    const thr = L.el('path', { d, fill: 'none', stroke: DEEP, 'stroke-width': 5, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': 100, 'stroke-dashoffset': 100 }, gS3);
    return { g, rect, ring, circ, tt, thr, t: 13.0 + 0.8 * k };
  });
  const fin = L.el('g', { opacity: 0 }, gS3);
  L.el('rect', { x: FIN.x, y: FIN.y, width: FIN.w, height: FIN.h, rx: 36, fill: NAVY }, fin);
  L.el('circle', { cx: FIN.x + 108, cy: FIN.y + FIN.h / 2, r: 66, fill: '#FFFFFF' }, fin);
  const iso = L.el('g', { transform: `translate(${FIN.x + 108 - 132 * 0.44},${FIN.y + FIN.h / 2 - 130 * 0.44}) scale(0.44)` }, fin);
  L.el('g', { fill: 'none', stroke: NAVY, 'stroke-width': 13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, iso).innerHTML =
    '<polyline points="72,48 72,128 72,208"/><path d="M72,48 C140,48 182,58 182,82 C182,106 140,128 72,128 C146,128 192,146 192,170 C192,194 146,208 72,208"/>';
  [[72, 48, 21, NAVY], [72, 208, 21, NAVY], [182, 82, 21, GREEN], [192, 170, 21, GREEN], [72, 128, 25, GREEN]].forEach(([x, y, r, c]) => L.el('circle', { cx: x, cy: y, r, fill: c }, iso));
  const finT = L.text(fin, 'Requisitos de BienestarPro', { x: FIN.x + 214, y: FIN.y + FIN.h / 2 + 16, 'font-family': HEAD, 'font-weight': 700, 'font-size': 50, fill: '#FFFFFF' });
  L.fit(finT, FIN.w - 214 - 30, 'Requisitos de BienestarPro');

  // ---------- Rótulo fijo (≥ 24 px) ----------
  const PILL = 'Representación ilustrativa · elaboración propia a partir de la reunión con el área';
  const pt = L.text(gPill, PILL, { x: W / 2, y: 954, 'text-anchor': 'middle', 'font-family': HEAD, 'font-weight': 700, 'font-size': 26, fill: '#FFFFFF' });
  const pw = pt.getComputedTextLength() + 56;
  L.fit(pt, W - 2 * 24 - 56, 'rótulo fijo');
  const pr = L.el('rect', { x: W / 2 - pw / 2, y: 922, width: pw, height: 50, rx: 25, fill: NAVY }, null);
  gPill.insertBefore(pr, pt);

  // ---------- Animación ----------
  const lerp = L.lerp, seg = L.seg;
  const vis = (el, op, dy) => L.set(el, { opacity: Math.max(0, Math.min(1, op)).toFixed(3), transform: `translate(0,${(dy || 0).toFixed(2)})` });

  window.render = function (t) {
    // Encabezados: cruzan en 6 s y 12 s
    const hOp = [1 - seg(t, 5.7, 0.5), seg(t, 6.3, 0.5) * (1 - seg(t, 11.7, 0.5)), seg(t, 12.3, 0.5)];
    heads.forEach((h, i) => vis(h, hOp[i], (1 - hOp[i]) * 8));

    // Escena 1
    const s1 = 1 - seg(t, 5.5, 0.7);
    gS1.setAttribute('opacity', s1.toFixed(3));
    const calm = 1 - seg(t, 5.7, 0.5); // las herramientas dejan de moverse antes de ordenarse
    // Posición/tamaño (m) y color (cm) se mueven por separado. El glifo viejo sale ANTES de cambiar de color y el nuevo entra DESPUÉS:
    // así ninguna mezcla intermedia (p. ej. glifo navy sobre verde) produce tonos fuera de la paleta.
    const m = seg(t, 6.15, 1.2, L.easeInOut), cm = seg(t, 6.5, 0.8, L.easeInOut), go = 1 - seg(t, 6.15, 0.4), gn = seg(t, 6.95, 0.45);
    const exit2 = seg(t, 11.8, 0.5);
    TOOLS.forEach((o) => {
      const wx = Math.sin(TAU * (0.33 * t + o.ph)) * 12 * calm, wy = Math.cos(TAU * (0.27 * t + o.ph)) * 10 * calm;
      o.pos = [lerp(o.base[0] + wx, NODE_X(o.node), m), lerp(o.base[1] + wy, NODE_Y, m)];
      const size = lerp(120, 108, m);
      L.set(o.g, { transform: `translate(${o.pos[0].toFixed(2)},${o.pos[1].toFixed(2)})`, opacity: (1 - exit2).toFixed(3) });
      L.set(o.rect, { x: -size / 2, y: -size / 2, width: size, height: size, rx: lerp(26, size / 2, m), fill: L.mix(o.bg, DEEP, cm), stroke: L.mix(o.st, DEEP, cm) });
      o.old.setAttribute('opacity', go.toFixed(3)); o.new.setAttribute('opacity', gn.toFixed(3));
    });
    links.forEach((l) => {
      const T = [l.tool.base[0] + Math.sin(TAU * (0.33 * t + l.tool.ph)) * 12 * calm, l.tool.base[1] + Math.cos(TAU * (0.27 * t + l.tool.ph)) * 10 * calm], S = l.from;
      const dx = T[0] - S[0], dy = T[1] - S[1], w1 = Math.sin(TAU * (0.25 * t + l.k * 0.13)), w2 = Math.cos(TAU * (0.2 * t + l.k * 0.21));
      const c1 = [S[0] + dx * 0.25 + 70 * w1 * calm, S[1] + dy * 0.1 - 90 + 40 * w2 * calm], c2 = [T[0] - dx * 0.25 + 70 * w2 * calm, T[1] - dy * 0.1 + 90 + 40 * w1 * calm];
      l.path.setAttribute('d', `M${S[0]} ${S[1]} C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${T[0].toFixed(1)} ${T[1].toFixed(1)}`);
      const len = l.path.getTotalLength(), u = (t * l.sp + l.k * 0.17) % 1, p = l.path.getPointAtLength(u * len);
      L.set(l.dot, { cx: p.x.toFixed(1), cy: p.y.toFixed(1), opacity: Math.min(1, u / 0.1, (1 - u) / 0.1).toFixed(3) });
    });

    // Escena 2
    const draw = seg(t, 7.0, 1.3, L.easeInOut);
    L.set(line2, { 'stroke-dashoffset': 100 * (1 - draw), opacity: 1 - exit2 });
    arrows2.forEach((a, i) => a.setAttribute('opacity', (seg(t, 7.4 + 0.3 * i, 0.4) * (1 - exit2)).toFixed(3)));
    cards2.forEach((c, k) => c.setAttribute('opacity', (seg(t, 6.6 + 0.1 * k, 0.6) * (1 - exit2)).toFixed(3)));
    titles2.forEach((tt, k) => { const p = seg(t, 7.5 + 0.2 * k, 0.45); vis(tt, p * (1 - exit2), (1 - p) * 10); });
    chips2.forEach((cg, k) => { const p = seg(t, 8.4 + 0.35 * k, 0.45); vis(cg, p * (1 - exit2), (1 - p) * 10); });
    const run = seg(t, 9.7, 1.6, L.easeInOut);
    L.set(runner, { cx: lerp(NODE_X(0), NODE_X(3), run).toFixed(1), cy: NODE_Y, opacity: (Math.min(1, seg(t, 9.6, 0.2)) * (1 - seg(t, 11.3, 0.3)) * (run > 0 ? 1 : 0)).toFixed(3) });

    // Escena 3
    const sceneIn = seg(t, 12.3, 0.6);
    find.forEach((f, k) => {
      const lit = seg(t, f.t, 0.5);
      vis(f.g, sceneIn, (1 - sceneIn) * 12);
      L.set(f.rect, { fill: L.mix(SURFACE, '#FFFFFF', lit), stroke: L.mix(HAIR, DEEP, lit), 'stroke-width': lerp(2, 4, lit) });
      f.circ.setAttribute('fill', L.mix('#C3CCC4', DEEP, lit));
      f.tt.forEach((tt) => tt.setAttribute('fill', L.mix(SUB, NAVY, lit)));
      const rp = L.clamp((t - f.t) / 0.8);
      L.set(f.ring, { r: lerp(46, 84, L.easeOut(rp)).toFixed(1), opacity: (rp > 0 && rp < 1 ? 0.7 * (1 - rp) : 0).toFixed(3) });
      L.set(f.thr, { 'stroke-dashoffset': 100 * (1 - seg(t, f.t + 0.3, 0.6, L.easeInOut)), opacity: sceneIn });
    });
    const fp = seg(t, 16.1, 0.6);
    vis(fin, fp, (1 - fp) * 14);
  };
  window.render(0);
})();
