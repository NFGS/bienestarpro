/* V1 · Hero de portada — 1500x990, 8 s, bucle, fondo blanco.
   Los nodos flotan, se conectan con hilos finos y forman el isotipo de BienestarPro (build/assets/brand/isotipo.svg). */
(function () {
  const W = 1500, H = 990, DUR = 8;
  window.META = { dur: DUR, loop: true, poster: 4.7 };
  const NAVY = '#00304D', GREEN = '#39A900', DEEP = '#007832';
  const svg = document.getElementById('stage');
  const TAU = Math.PI * 2;

  // Geometría del isotipo (caja 256) -> lienzo: escala 3 centrada en (750, 495)
  const S = 3, OX = 750 - 132 * S, OY = 495 - 130 * S;
  const NODES = [
    { x: 72, y: 48, r: 21, c: NAVY, home: [330, 200], k: 1, ph: 0.05 },
    { x: 72, y: 208, r: 21, c: NAVY, home: [370, 790], k: 1, ph: 0.45 },
    { x: 182, y: 82, r: 21, c: GREEN, home: [1140, 230], k: 2, ph: 0.2 },
    { x: 192, y: 170, r: 21, c: GREEN, home: [1170, 730], k: 1, ph: 0.7 },
    { x: 72, y: 128, r: 25, c: GREEN, home: [740, 880], k: 2, ph: 0.9 },
  ];
  const TARGET = NODES.map((n) => [OX + n.x * S, OY + n.y * S]);
  const EDGES = [[0, 4], [4, 1], [0, 2], [2, 4], [4, 3], [3, 1]];

  // Hilos finos (capa inferior)
  const threads = L.el('g', { stroke: GREEN, 'stroke-linecap': 'round' }, svg);
  const maxLines = 60;
  const lines = Array.from({ length: maxLines }, () => L.el('line', { 'stroke-width': 2.2, opacity: 0 }, threads));

  // Nodos ambientales
  const rnd = L.rng(20261026);
  const amb = [];
  while (amb.length < 16) {
    const x = 60 + rnd() * (W - 120), y = 60 + rnd() * (H - 120);
    if (Math.pow((x - 750) / 400, 2) + Math.pow((y - 495) / 420, 2) < 1) continue;
    amb.push({ x, y, r: 6 + rnd() * 6, k: 1 + Math.floor(rnd() * 2), ph: rnd(), rad: 14 + rnd() * 26, tone: rnd() });
  }
  const ambEls = amb.map((a) => L.el('circle', { r: a.r, fill: L.mix(GREEN, DEEP, a.tone) }, svg));

  // Isotipo: trazo real
  const grp = L.el('g', { transform: `translate(${OX},${OY}) scale(${S})` }, svg);
  const D = 'M72,48 C140,48 182,58 182,82 C182,106 140,128 72,128 C146,128 192,146 192,170 C192,194 146,208 72,208';
  const spine = L.el('polyline', { points: '72,48 72,128 72,208', fill: 'none', stroke: NAVY, 'stroke-width': 13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 100, 'stroke-dasharray': 100 }, grp);
  const curve = L.el('path', { d: D, fill: 'none', stroke: NAVY, 'stroke-width': 13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 100, 'stroke-dasharray': 100 }, grp);
  const curveLen = curve.getTotalLength();

  // Pulsos y nodos (en coordenadas de lienzo)
  const halos = NODES.map(() => L.el('circle', { fill: 'none', 'stroke-width': 5, opacity: 0 }, svg));
  const dots = NODES.map((n) => L.el('circle', { fill: n.c }, svg));
  const runner = L.el('g', { opacity: 0 }, svg);
  L.el('circle', { r: 30, fill: GREEN, 'fill-opacity': 0.35 }, runner);
  L.el('circle', { r: 13, fill: GREEN, stroke: DEEP, 'stroke-width': 4 }, runner);

  const orbit = (home, k, ph, rad, t) => [home[0] + rad * Math.cos(TAU * (k * t / DUR + ph)), home[1] + rad * Math.sin(TAU * (k * t / DUR + ph))];

  window.render = function (t) {
    // Factor de formación: 0 disperso, 1 isotipo
    const f = L.seg(t, 1.3, 2.2, L.easeInOut) * (1 - L.seg(t, 5.9, 1.9, L.easeInOut));
    const draw = L.seg(t, 2.6, 1.5, L.easeInOut) * (1 - L.seg(t, 5.7, 1.2, L.easeInOut));
    const pos = NODES.map((n, i) => {
      const o = orbit(n.home, n.k, n.ph, 40, t);
      return [L.lerp(o[0], TARGET[i][0], f), L.lerp(o[1], TARGET[i][1], f)];
    });
    const apos = amb.map((a) => orbit([a.x, a.y], a.k, a.ph, a.rad, t));

    // Hilos: red base entre nodos + ambientales cercanos
    let n = 0;
    const put = (p, q, op) => {
      if (n >= maxLines || op < 0.02) return;
      L.set(lines[n++], { x1: p[0].toFixed(1), y1: p[1].toFixed(1), x2: q[0].toFixed(1), y2: q[1].toFixed(1), opacity: op.toFixed(3) });
    };
    EDGES.forEach(([i, j]) => put(pos[i], pos[j], 0.5 * (1 - draw)));
    apos.forEach((p, ai) => {
      const near = pos.map((q, i) => [Math.hypot(p[0] - q[0], p[1] - q[1]), i]).sort((a, b) => a[0] - b[0]).slice(0, 2);
      near.forEach(([d, i]) => put(p, pos[i], Math.max(0, 1 - d / 520) * 0.4 * (1 - 0.9 * f)));
      const fo = apos.map((q, bi) => [Math.hypot(p[0] - q[0], p[1] - q[1]), bi]).filter((e) => e[1] > ai && e[0] < 300).slice(0, 1);
      fo.forEach(([d, bi]) => put(p, apos[bi], Math.max(0, 1 - d / 300) * 0.35 * (1 - 0.6 * f)));
    });
    for (let i = n; i < maxLines; i++) lines[i].setAttribute('opacity', 0);

    amb.forEach((a, i) => L.set(ambEls[i], { cx: apos[i][0].toFixed(1), cy: apos[i][1].toFixed(1), opacity: (0.7 - 0.4 * f).toFixed(3) }));

    // Trazo del isotipo
    const sw = 13 * L.lerp(0.35, 1, draw);
    const vis = draw > 0.002 ? 1 : 0;
    L.set(spine, { 'stroke-dashoffset': 100 * (1 - draw), 'stroke-width': sw, opacity: vis });
    L.set(curve, { 'stroke-dashoffset': 100 * (1 - draw), 'stroke-width': sw, opacity: vis });

    // Nodos y pulsos verde -> verde profundo
    NODES.forEach((nd, i) => {
      const r = nd.r * L.lerp(0.9, S, f);
      L.set(dots[i], { cx: pos[i][0].toFixed(1), cy: pos[i][1].toFixed(1), r: r.toFixed(1) });
      const u = ((t * 0.5 + i * 0.2) % 1 + 1) % 1; // periodo 2 s
      const hv = L.seg(t, 3.6, 0.8) * (1 - L.seg(t, 5.9, 0.8));
      L.set(halos[i], { cx: pos[i][0].toFixed(1), cy: pos[i][1].toFixed(1), r: (r + 6 + 46 * L.easeOut(u)).toFixed(1), stroke: L.mix(GREEN, DEEP, u), opacity: (0.75 * (1 - u) * hv).toFixed(3) });
    });
    // Destello que recorre la "B" (periodo 4 s)
    const rp = ((t / 4) % 1);
    const pt = curve.getPointAtLength(rp * curveLen);
    const rv = L.seg(t, 4.1, 0.6) * (1 - L.seg(t, 5.7, 0.5));
    L.set(runner, { transform: `translate(${(OX + pt.x * S).toFixed(1)},${(OY + pt.y * S).toFixed(1)})`, opacity: rv.toFixed(3) });
  };
  window.render(0);
})();
