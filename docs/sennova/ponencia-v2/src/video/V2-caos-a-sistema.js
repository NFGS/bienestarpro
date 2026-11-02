/* V2 · Del caos al sistema — 1500x1080, 7 s, una vez, fondo blanco. Termina en reposo legible. */
(function () {
  const W = 1500, H = 1080;
  window.META = { dur: 7, loop: false, poster: 7 };
  const NAVY = '#00304D', TITLE_NAVY = '#002C45', GREEN = '#39A900', DEEP = '#007832', TGREEN = '#029E0F', INK = '#202A19', SURFACE = '#F6F6F6', EDGE = '#C9D1C8', NOTE = '#E8ECE6';
  const HEAD = "'DM Sans', sans-serif";
  const svg = document.getElementById('stage');

  // ---------- Tablero (destino) ----------
  const CARD = { x: 120, y: 145, w: 1260, h: 790 };
  const card = L.el('rect', { rx: 40, fill: '#FFFFFF', stroke: EDGE, 'stroke-width': 3 }, svg);

  // Hilos verticales entre íconos de cada columna (se ven en los huecos)
  const TW = 292, TH = 190, GX = 21, GY = 24, TX0 = 142, TY0 = 285;
  const threads = L.el('g', { stroke: GREEN, 'stroke-width': 4, 'stroke-linecap': 'round' }, svg);
  const thr = [];
  for (let c = 0; c < 4; c++) thr.push(L.el('line', { x1: TX0 + c * (TW + GX) + 60, y1: TY0 + TH / 2, x2: TX0 + c * (TW + GX) + 60, y2: TY0 + 2 * (TH + GY) + TH / 2, pathLength: 100, 'stroke-dasharray': 100 }, threads));

  // Cabecera: isotipo + nombre
  const head = L.el('g', {}, svg);
  const iso = L.el('g', { transform: 'translate(176,162) scale(0.4)' }, head);
  L.el('g', { fill: 'none', stroke: NAVY, 'stroke-width': 13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, iso).innerHTML =
    '<polyline points="72,48 72,128 72,208"/><path d="M72,48 C140,48 182,58 182,82 C182,106 140,128 72,128 C146,128 192,146 192,170 C192,194 146,208 72,208"/>';
  [['72', '48', 21, NAVY], ['72', '208', 21, NAVY], ['182', '82', 21, GREEN], ['192', '170', 21, GREEN], ['72', '128', 25, GREEN]].forEach(([x, y, r, c]) => L.el('circle', { cx: x, cy: y, r, fill: c }, iso));
  const word = L.el('text', { x: 290, y: 238, 'font-family': HEAD, 'font-weight': 700, 'font-size': 66, fill: TITLE_NAVY, 'letter-spacing': -1 }, head);
  word.textContent = 'Bienestar';
  const pro = L.el('tspan', { fill: TGREEN }, word); pro.textContent = 'Pro';

  // Tiles de los once módulos
  const MODS = [
    { l: ['Administración'], i: 'admin-panel' },
    { l: ['Fichas por', 'jornada'], i: 'groups' },
    { l: ['Notificaciones'], i: 'notifications' },
    { l: ['Contactos de', 'emergencia'], i: 'contact-emergency' },
    { l: ['Noticias y', 'campañas'], i: 'campaign' },
    { l: ['Encuestas'], i: 'poll' },
    { l: ['Reuniones', 'y agenda'], i: 'event' },
    { l: ['Informes'], i: 'bar-chart' },
    { l: ['IA Local'], i: 'ai-local' },
    { l: ['Servicio de', 'alimentación'], i: 'article' },
    { l: ['Equipos', 'portátiles'], i: 'smartphone' },
  ];
  const tiles = MODS.map((m, k) => {
    const c = k % 4, r = Math.floor(k / 4);
    const x = TX0 + c * (TW + GX), y = TY0 + r * (TH + GY);
    const g = L.el('g', {}, svg);
    L.el('rect', { x, y, width: TW, height: TH, rx: 26, fill: SURFACE }, g);
    L.el('circle', { cx: x + 52, cy: y + TH / 2, r: 34, fill: DEEP }, g);
    L.icon(g, m.i, x + 52, y + TH / 2, 46, '#FFFFFF');
    m.l.forEach((ln, i) => {
      const yy = y + TH / 2 + (i - (m.l.length - 1) / 2) * 36 + 10;
      const t = L.text(g, ln, { x: x + 98, y: yy, 'font-family': HEAD, 'font-weight': 700, 'font-size': 24, fill: INK });
      L.fit(t, TW - 98 - 10, ln);
    });
    return g;
  });

  // ---------- Hojas dispersas ----------
  const KINDS = [
    { icon: 'table_chart', bg: '#E4F3DA', stroke: DEEP, fg: DEEP },
    { icon: 'description', bg: '#FFFFFF', stroke: NAVY, fg: NAVY },
    { icon: 'chat_bubble', bg: NAVY, stroke: NAVY, fg: '#FFFFFF' },
    { icon: 'sticky_note_2', bg: NOTE, stroke: '#46513F', fg: INK },
  ];
  const PILE = [
    [430, 520, -18, 0, 170], [700, 430, 12, 1, 150], [980, 560, -9, 2, 190], [560, 700, 22, 3, 160],
    [1080, 380, 16, 0, 140], [300, 720, -24, 1, 180], [780, 760, 8, 2, 150], [1160, 740, -14, 3, 170],
  ];
  const SLOT = (k) => [750 + (k - 1.5) * 260, 540];
  const items = PILE.map((p, i) => {
    const kd = KINDS[p[3]];
    const g = L.el('g', {}, svg);
    const sz = p[4];
    L.el('rect', { x: -sz / 2, y: -sz / 2, width: sz, height: sz, rx: sz * 0.18, fill: kd.bg, stroke: kd.stroke, 'stroke-width': 3 }, g);
    L.icon(g, kd.icon, 0, 0, sz * 0.62, kd.fg);
    return { g, p, dupe: i >= 4, slot: SLOT(p[3]), rot0: p[2] + (i % 2 ? 38 : -38), i };
  });
  const rowThread = L.el('g', { stroke: GREEN, 'stroke-width': 5, 'stroke-linecap': 'round' }, svg);
  const rt = [0, 1, 2].map((k) => L.el('line', { x1: SLOT(k)[0] + 80, y1: 540, x2: SLOT(k + 1)[0] - 80, y2: 540, pathLength: 100, 'stroke-dasharray': 100 }, rowThread));
  items.forEach((it) => svg.appendChild(it.g)); // hojas por encima del hilo

  window.render = function (t) {
    // Tablero
    const grow = L.seg(t, 3.3, 1.2, L.easeInOut);
    const cw = L.lerp(230, CARD.w, grow), ch = L.lerp(230, CARD.h, grow);
    const cx0 = 750, cy0 = CARD.y + CARD.h / 2;
    const ca = L.seg(t, 3.0, 0.4);
    L.set(card, { x: cx0 - cw / 2, y: cy0 - ch / 2, width: cw, height: ch, opacity: ca.toFixed(3) });
    L.set(head, { opacity: L.seg(t, 4.4, 0.5).toFixed(3) });
    tiles.forEach((g, k) => {
      const p = L.seg(t, 4.55 + 0.1 * k, 0.45);
      L.set(g, { opacity: p.toFixed(3), transform: `translate(0,${((1 - p) * 14).toFixed(2)})` });
    });
    thr.forEach((l, c) => L.set(l, { 'stroke-dashoffset': 100 * (1 - L.seg(t, 5.5 + 0.12 * c, 0.6, L.easeInOut)), opacity: L.seg(t, 5.5, 0.05) }));

    // Hojas: caída (0–1,3) -> caos -> alineación (1,7–2,9) -> convergencia (3,0–3,7)
    items.forEach((it) => {
      const [px, py, pr] = it.p;
      const fall = L.seg(t, 0.06 * it.i, 1.2);
      let x = px, y = L.lerp(py - 280, py, fall), rot = L.lerp(it.rot0, pr, fall), s = 1, op = 1;
      const al = L.seg(t, 1.7 + 0.04 * it.i, 1.0);
      x = L.lerp(x, it.slot[0], al); y = L.lerp(y, it.slot[1], al); rot = L.lerp(rot, 0, al);
      const target = it.dupe ? 1 - L.seg(t, 2.4, 0.5) : 1;
      if (it.dupe) op = target;
      const conv = L.seg(t, 3.0 + 0.08 * (it.p[3]), 0.7);
      x = L.lerp(x, 750, conv); y = L.lerp(y, cy0, conv); s = L.lerp(1, 0.35, conv);
      op *= 1 - L.seg(t, 3.45 + 0.08 * it.p[3], 0.3);
      // El primer fotograma ya es reconocible: opacidad plena desde t = 0
      L.set(it.g, { transform: `translate(${x.toFixed(2)},${y.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${s.toFixed(3)})`, opacity: op.toFixed(3) });
    });
    rt.forEach((l, k) => L.set(l, { 'stroke-dashoffset': 100 * (1 - L.seg(t, 2.5 + 0.12 * k, 0.4, L.easeInOut)), opacity: (L.seg(t, 2.5, 0.05) * (1 - L.seg(t, 3.0, 0.4))).toFixed(3) }));
  };
  window.render(0);
})();
