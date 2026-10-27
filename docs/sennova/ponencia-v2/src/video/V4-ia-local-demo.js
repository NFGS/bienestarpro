/* V4 · Demo IA Local (simulación) — 1360x856, 16 s, una vez.
   Fondo: recorte exacto de image4.png (la onda de las diapositivas de contenido) en la posición donde se coloca el video
   (x 0,60 in, y 1,95 in, 6,80 x 4,28 in en la diapositiva 11), de modo que la costura sea invisible. Ver prep-bg.py.
   Paleta común: navy / verde / blanco / gris claro. */
(function () {
  const W = 1360, H = 856;
  window.META = { dur: 16, loop: false, poster: 16 };

  const NAVY = '#00304D', DEEP = '#007832', INK = '#202A19', SUB = '#46513F', BUBBLE = '#EEF3F0', HEAD = "'DM Sans', sans-serif";
  const svg = document.getElementById('stage');

  // ---------- Fondo (recorte de la plantilla, 1:1) ----------
  const bg = L.el('image', { x: 0, y: 0, width: W, height: H }, svg);
  bg.setAttribute('href', 'assets/bg-V4.png');

  // ---------- Rótulo permanente ----------
  const pill = L.el('g', {}, svg);
  L.el('rect', { x: 40, y: 22, width: 560, height: 56, rx: 28, fill: NAVY }, pill);
  const pillT = L.text(pill, 'Simulación con datos sintéticos', { x: 320, y: 60, 'text-anchor': 'middle', 'font-family': HEAD, 'font-weight': 700, 'font-size': 30, fill: '#FFFFFF' });
  L.fit(pillT, 520, 'rótulo');

  // ---------- Ventana de chat: borde sutil y sombra corta (no llega al margen de 8 px del video) ----------
  const defs = L.el('defs', {}, svg);
  const flt = L.el('filter', { id: 'sombra', filterUnits: 'userSpaceOnUse', x: 12, y: 70, width: W - 24, height: H - 82 }, defs);
  L.el('feDropShadow', { dx: 0, dy: 6, stdDeviation: 8, 'flood-color': NAVY, 'flood-opacity': 0.1 }, flt);
  L.el('rect', { x: 40, y: 100, width: 1280, height: 716, rx: 34, fill: '#FFFFFF', stroke: '#C9D3CC', 'stroke-width': 2, filter: 'url(#sombra)' }, svg);
  L.el('circle', { cx: 100, cy: 148, r: 30, fill: DEEP }, svg);
  L.icon(svg, 'psychology', 100, 148, 42, '#FFFFFF');
  L.text(svg, 'Asistente de IA Local', { x: 148, y: 160, 'font-family': HEAD, 'font-weight': 700, 'font-size': 34, fill: NAVY });
  L.el('line', { x1: 41, y1: 198, x2: 1319, y2: 198, stroke: '#DCE3DE', 'stroke-width': 2 }, svg);

  function chip(parent, x, y, label, o = {}) {
    const size = o.size || 26, h = o.h || 46;
    const g = L.el('g', {}, parent);
    const off = o.icon ? 24 + 30 + 12 : 22;
    const t = L.text(g, label, { x: x + off, y: y + h / 2 + size * 0.34, 'font-weight': 600, 'font-size': size, fill: '#FFFFFF' });
    const w = t.getComputedTextLength() + off + 22;
    const r = L.el('rect', { x, y, width: w, height: h, rx: h / 2, fill: DEEP }, null);
    g.insertBefore(r, t);
    if (o.icon) L.icon(g, o.icon, x + 24 + 15, y + h / 2, o.isz || 30, '#FFFFFF');
    return { g, w, h };
  }
  const grp = () => L.el('g', {}, svg);

  // ---------- Escena 1: pregunta y respuesta en 3 pasos ----------
  const s1 = grp();
  // Ancho del párrafo: lo justo para que la 1.ª línea se estire poco (justify) y la palabra siguiente no quepa.
  const meas = (str) => L.measureHTML(str, { size: 32, weight: 500 });
  const fitW = (l1, l1next, k) => { const a = meas(l1), b = meas(l1next); return Math.round(a + (b - a) * k); };
  const q = '¿Cómo convoco a una reunión con los voceros de ficha?';
  const QW = fitW('¿Cómo convoco a una reunión con', '¿Cómo convoco a una reunión con los', 0.04), qBubW = QW + 56, qx = 1280 - qBubW;
  const qPara = L.para(s1, qx + 28, 240, QW, q, { size: 32, weight: 500, color: '#FFFFFF', h: 100 });
  window.__stretch = { pregunta: +(((QW / meas('¿Cómo convoco a una reunión con')) - 1) * 100).toFixed(1) };
  const qLines = qPara.lines();
  if (qLines !== 2) window.__warnings.push('V4: la pregunta ocupa ' + qLines + ' líneas (se esperaban 2)');
  const qBub = L.el('rect', { x: qx, y: 218, width: qBubW, height: Math.round(qPara.height()) + 44, rx: 28, fill: NAVY }, null);
  s1.insertBefore(qBub, qPara.fo);

  const r1 = grp(); // respuesta (aparece después)
  L.el('circle', { cx: 96, cy: 392, r: 26, fill: DEEP }, r1);
  L.icon(r1, 'psychology', 96, 392, 36, '#FFFFFF');
  L.el('rect', { x: 140, y: 366, width: 1140, height: 428, rx: 30, fill: BUBBLE }, r1);
  const steps = ['Abre Reuniones y agenda en el menú.', 'Crea la convocatoria y selecciona a los voceros.', 'Envía la convocatoria y revisa las confirmaciones.'];
  const stepEls = [], chipEls = [], stepT = [0.9, 2.6, 4.5], chipT = [2.15, 3.95, 5.9];
  steps.forEach((s, i) => {
    const top = 392 + i * 134;
    const gg = L.el('g', {}, r1);
    L.el('circle', { cx: 196, cy: top + 22, r: 22, fill: DEEP }, gg);
    L.text(gg, String(i + 1), { x: 196, y: top + 32, 'text-anchor': 'middle', 'font-family': HEAD, 'font-weight': 700, 'font-size': 28, fill: '#FFFFFF' });
    const t = L.text(gg, s, { x: 238, y: top + 32, 'font-size': 32, 'font-weight': 500, fill: INK });
    stepEls.push(t);
    const c = chip(gg, 238, top + 54, 'Manual · Reuniones y agenda', { icon: 'menu_book' });
    chipEls.push(c.g);
  });

  // ---------- Escena 2: clasificación ----------
  const s2 = grp();
  L.text(s2, 'Clasificar un mensaje', { x: 80, y: 262, 'font-family': HEAD, 'font-weight': 700, 'font-size': 42, fill: NAVY });
  const msg = 'No me llegó el aviso de la reunión';
  const lbl = L.text(s2, 'Mensaje recibido', { x: 0, y: 0, 'font-size': 26, 'font-weight': 500, fill: SUB });
  const mT = L.text(s2, msg, { x: 0, y: 0, 'font-size': 36, 'font-weight': 500, fill: INK });
  const mw = mT.getComputedTextLength() + 64;
  const mx = 680 - (mw + 80) / 2 + 80; // burbuja centrada con avatar a la izquierda
  L.set(lbl, { x: mx, y: 322 });
  L.el('circle', { cx: mx - 44, cy: 392, r: 32, fill: '#DCE3DE' }, s2);
  L.icon(s2, 'person', mx - 44, 392, 44, NAVY);
  const mb = L.el('rect', { x: mx, y: 340, width: mw, height: 104, rx: 28, fill: BUBBLE }, null);
  s2.insertBefore(mb, mT);
  L.set(mT, { x: mx + 32, y: 404 });
  const thread = L.el('g', { fill: 'none', stroke: DEEP, 'stroke-width': 4, 'stroke-linecap': 'round' }, s2);
  const cx = 680;
  const tA = L.el('line', { x1: cx, y1: 444, x2: cx, y2: 500, pathLength: 100, 'stroke-dasharray': 100 }, thread);
  const node = L.el('g', {}, s2);
  L.el('circle', { cx, cy: 540, r: 40, fill: DEEP }, node);
  L.icon(node, 'psychology', cx, 540, 54, '#FFFFFF');
  const c1 = chip(s2, 0, 650, 'Tema: Notificaciones', { size: 32, h: 60, icon: 'notifications', isz: 36 });
  const c2 = chip(s2, 0, 650, 'Tono: Queja', { size: 32, h: 60, icon: 'warning', isz: 36 });
  const tot = c1.w + c2.w + 40, x1c = cx - tot / 2, x2c = x1c + c1.w + 40;
  [[c1, x1c], [c2, x2c]].forEach(([c, x]) => { const wrap = L.el('g', { transform: `translate(${x},0)` }, s2); wrap.appendChild(c.g); });
  const tB = L.el('path', { d: `M${cx} 580 V610 H${x1c + c1.w / 2} V650`, pathLength: 100, 'stroke-dasharray': 100 }, thread);
  const tC = L.el('path', { d: `M${cx} 610 H${x2c + c2.w / 2} V650`, pathLength: 100, 'stroke-dasharray': 100 }, thread);

  // ---------- Escena 3: sin internet ----------
  const s3 = grp();
  const wx = 320, wy = 470;
  L.el('circle', { cx: wx, cy: wy, r: 118, fill: BUBBLE }, s3);
  L.icon(s3, 'wifi', wx, wy, 170, NAVY);
  const slashW = L.el('line', { x1: wx - 70, y1: wy - 70, x2: wx + 70, y2: wy + 70, stroke: BUBBLE, 'stroke-width': 30, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': 100 }, s3);
  const slash = L.el('line', { x1: wx - 70, y1: wy - 70, x2: wx + 70, y2: wy + 70, stroke: NAVY, 'stroke-width': 14, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': 100 }, s3);
  const h3 = L.text(s3, 'Funciona sin internet', { x: 500, y: 420, 'font-family': HEAD, 'font-weight': 700, 'font-size': 58, fill: NAVY });
  L.fit(h3, 780, 'Funciona sin internet');
  const r3 = L.el('g', {}, s3);
  L.el('circle', { cx: 526, cy: 540, r: 26, fill: DEEP }, r3);
  L.icon(r3, 'psychology', 526, 540, 36, '#FFFFFF');
  const a3 = 'Sigo respondiendo con los manuales guardados en este equipo.';
  const AW = fitW('Sigo respondiendo con los manuales', 'Sigo respondiendo con los manuales guardados', 0.02), abW = AW + 68;
  const aPara = L.para(r3, 604, 512, AW, a3, { size: 32, weight: 500, color: INK, h: 100 });
  window.__stretch.respuesta = +(((AW / meas('Sigo respondiendo con los manuales')) - 1) * 100).toFixed(1);
  const aLines = aPara.lines();
  if (aLines !== 2) window.__warnings.push('V4: la respuesta final ocupa ' + aLines + ' líneas (se esperaban 2)');
  const aBub = L.el('rect', { x: 570, y: 490, width: abW, height: Math.round(aPara.height()) + 44, rx: 30, fill: BUBBLE }, null);
  r3.insertBefore(aBub, aPara.fo);

  // ---------- Animación ----------
  const typed = (el, full, t, s, d) => { const p = L.clamp((t - s) / d); el.textContent = full.slice(0, Math.floor(p * full.length + 1e-6)); };
  const place = (g, t, a, b, o = {}) => {
    const fi = o.fi ?? 0.5, fo = o.fo ?? 0.5;
    const inn = a < 0 ? 1 : L.easeOut((t - a) / fi);
    const out = b > 100 ? 0 : L.easeOut((t - (b - fo)) / fo);
    const dy = (1 - inn) * 14 - out * 14;
    L.set(g, { opacity: (inn * (1 - out)).toFixed(3), transform: `translate(0,${dy.toFixed(2)})` });
  };
  const pop = (g, t, a) => { const p = L.easeOut((t - a) / 0.4); L.set(g, { opacity: p.toFixed(3), transform: `translate(0,${((1 - p) * 10).toFixed(2)})` }); };

  window.render = function (t) {
    // Escena 1 (0 – 7,4)
    place(s1, t, -1, 7.4);
    place(r1, t, 0.4, 7.4, { fi: 0.4 });
    stepEls.forEach((el, i) => typed(el, steps[i], t, stepT[i], [1.1, 1.4, 1.4][i]));
    chipEls.forEach((g, i) => pop(g, t, chipT[i]));
    // Escena 2 (7,4 – 12)
    place(s2, t, 7.4, 12.0);
    L.set(tA, { 'stroke-dashoffset': 100 * (1 - L.seg(t, 8.3, 0.4)) });
    pop(node, t, 8.6);
    L.set(tB, { 'stroke-dashoffset': 100 * (1 - L.seg(t, 9.2, 0.5)) });
    L.set(tC, { 'stroke-dashoffset': 100 * (1 - L.seg(t, 9.2, 0.5)) });
    pop(c1.g, t, 9.7); pop(c2.g, t, 10.5);
    // Escena 3 (12 – 16)
    place(s3, t, 12.0, 999);
    const sl = L.seg(t, 12.6, 0.6, L.easeInOut);
    L.set(slashW, { 'stroke-dashoffset': 100 * (1 - sl) }); L.set(slash, { 'stroke-dashoffset': 100 * (1 - sl) });
    L.set(h3, { opacity: L.seg(t, 12.9, 0.5).toFixed(3) });
    pop(r3, t, 13.4);
    aPara.set(L.clamp((t - 13.7) / 1.35) * a3.length);
  };
  window.render(0);
})();
