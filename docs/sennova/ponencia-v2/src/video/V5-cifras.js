/* V5 · Cifras — 2426x500 (ancho de la zona de contenido a 200 ppi), 6 s, una vez, fondo blanco. */
(function () {
  const W = 2426, H = 500;
  window.META = { dur: 6, loop: false, poster: 6 };

  const NAVY = '#00304D', TITLE_NAVY = '#002C45', GREEN = '#39A900', DEEP = '#007832', INK = '#202A19', SURFACE = '#F6F6F6';
  const DATA = [
    { n: 11, lines: ['módulos'],                              icon: 'widgets' },
    { n: 57, lines: ['requisitos', 'funcionales'],            icon: 'checklist' },
    { n: 53, lines: ['casos de uso'],                         icon: 'account_tree' },
    { n: 57, lines: ['historias', 'de usuario'],              icon: 'menu_book' },
    { n: 14, lines: ['requisitos no', 'funcionales'],         icon: 'shield' },
    { n: 18, lines: ['decisiones de', 'arquitectura', '(ADR)'], icon: 'architecture' },
  ];

  const svg = document.getElementById('stage');
  const MARGIN = 48, GAP = 26;
  const CW = (W - 2 * MARGIN - 5 * GAP) / 6; // ≈ 366
  const CY = 22, CH = 456, ICY = 96, R = 48;

  // Hilo de conexión: atraviesa los seis círculos de ícono
  const x0 = MARGIN + CW / 2, x1 = MARGIN + 5 * (CW + GAP) + CW / 2;
  const thread = L.el('line', { x1: x0, y1: ICY, x2: x1, y2: ICY, stroke: GREEN, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-opacity': 0.9, pathLength: 100, 'stroke-dasharray': 100 }, null);

  const cards = DATA.map((d, i) => {
    const cx = MARGIN + i * (CW + GAP) + CW / 2;
    const g = L.el('g', {}, svg);
    L.el('rect', { x: cx - CW / 2, y: CY, width: CW, height: CH, rx: 32, fill: SURFACE }, g);
    const ring = L.el('circle', { cx, cy: ICY, r: R + 12, fill: 'none', stroke: DEEP, 'stroke-width': 7, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': 100, 'stroke-dashoffset': 100, transform: `rotate(-90 ${cx} ${ICY})` }, g);
    return { g, cx, ring };
  });
  svg.appendChild(thread); // el hilo va sobre las tarjetas y bajo los círculos
  DATA.forEach((d, i) => {
    const c = cards[i];
    c.circle = L.el('circle', { cx: c.cx, cy: ICY, r: R, fill: NAVY }, svg);
    c.ico = L.icon(svg, d.icon, c.cx, ICY, 66, '#FFFFFF');
    c.num = L.text(svg, '0', { x: c.cx, y: 288, 'text-anchor': 'middle', 'font-family': "'DM Sans', sans-serif", 'font-weight': 700, 'font-size': 150, fill: TITLE_NAVY, 'font-variant-numeric': 'tabular-nums' });
    c.labels = d.lines.map((ln, k) => {
      const t = L.textP(svg, ln, { x: c.cx, y: 344 + k * 44, 'text-anchor': 'middle', 'font-weight': 600, 'font-size': 38, fill: INK });
      L.fit(t, CW - 24, ln);
      return t;
    });
  });

  window.render = function (t) {
    L.set(thread, { 'stroke-dashoffset': 100 * (1 - L.seg(t, 0.2, 3.4, L.easeInOut)) });
    DATA.forEach((d, i) => {
      const c = cards[i];
      const p = L.seg(t, 0.35 + 0.32 * i, 2.3);
      L.set(c.num, {});
      c.num.textContent = String(Math.min(d.n, Math.round(d.n * p)));
      L.set(c.ring, { 'stroke-dashoffset': 100 * (1 - p) });
    });
  };
  window.render(0);
})();
