/* V6 · Cierre — 1920x1080, 6 s, bucle.
   BASE: image5.png de la plantilla escalada a 1920x1080 (assets/base-1920x1080.png, sin tocar su texto ni su logo).
   ENCIMA: red de nodos recortada por assets/mask-allowed.png (la máscara de zonas excluidas, dilatada 24 px,
   se calcula en prep-v6.py por análisis de la imagen). Dentro de lo excluido el video es idéntico a la plantilla. */
(function () {
  const W = 1920, H = 1080, DUR = 6, TAU = Math.PI * 2;
  window.META = { dur: DUR, loop: true, poster: 2.0 };
  const svg = document.getElementById('stage');
  const XL = 'http://www.w3.org/1999/xlink';

  // Base 1:1
  const base = L.el('image', { x: 0, y: 0, width: W, height: H }, svg);
  base.setAttributeNS(XL, 'href', 'assets/base-1920x1080.png');
  base.setAttribute('href', 'assets/base-1920x1080.png');

  // Máscara de recorte: blanco = se puede dibujar
  const defs = L.el('defs', {}, svg);
  const mask = L.el('mask', { id: 'allowed', maskUnits: 'userSpaceOnUse', maskContentUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H, style: 'mask-type:luminance' }, defs);
  const mi = L.el('image', { x: 0, y: 0, width: W, height: H }, mask);
  mi.setAttributeNS(XL, 'href', 'assets/mask-allowed.png');
  mi.setAttribute('href', 'assets/mask-allowed.png');
  const net = L.el('g', { mask: 'url(#allowed)' }, svg);

  // Rejilla de exclusión (para no colocar nodos ni hilos donde luego se recortarían)
  const M = window.MASK;
  const excluded = (x, y) => {
    const cx = Math.floor(x / M.cell), cy = Math.floor(y / M.cell);
    if (cx < 0 || cy < 0 || cx >= M.w || cy >= M.h) return true;
    return (parseInt(M.rows[cy][Math.floor(cx / 4)], 16) >> (3 - (cx % 4))) & 1;
  };

  // Nodos: bordes laterales y franja superior
  const rnd = L.rng(1701);
  const regions = [
    { n: 15, x: [40, 420], y: [40, 700] },
    { n: 14, x: [1500, 1880], y: [380, 1040] },
    { n: 10, x: [430, 1230], y: [30, 130] },
    { n: 6, x: [1500, 1880], y: [20, 330] },
  ];
  const mk = () => ({ k: 1 + Math.floor(rnd() * 3), ph: rnd(), rad: 8 + rnd() * 16, r: 4 + rnd() * 5 });
  const posAt = (n, t) => [n.x + n.rad * Math.cos(TAU * (n.k * t / DUR + n.ph)), n.y + n.rad * Math.sin(TAU * (n.k * t / DUR + n.ph))];
  const clear = (n) => { for (let t = 0; t < DUR; t += 0.25) { const [x, y] = posAt(n, t); if (excluded(x, y) || excluded(x + n.r, y) || excluded(x - n.r, y)) return false; } return true; };
  const nodes = [];
  regions.forEach((rg) => {
    let got = 0, tries = 0;
    while (got < rg.n && tries++ < 4000) {
      const n = Object.assign(mk(), { x: rg.x[0] + rnd() * (rg.x[1] - rg.x[0]), y: rg.y[0] + rnd() * (rg.y[1] - rg.y[0]) });
      if (clear(n)) { nodes.push(n); got++; }
    }
  });
  const edges = [];
  nodes.forEach((a, i) => {
    nodes.map((b, j) => ({ j, d: Math.hypot(a.x - b.x, a.y - b.y) })).filter((e) => e.j > i && e.d < 240)
      .sort((p, q) => p.d - q.d).slice(0, 2).forEach((e) => {
        const b = nodes[e.j];
        for (let s = 0; s <= 1; s += 0.05) if (excluded(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s)) return;
        edges.push([i, e.j, e.d]);
      });
  });

  const lineG = L.el('g', { stroke: '#FFFFFF', 'stroke-width': 2, 'stroke-linecap': 'round' }, net);
  const lines = edges.map(() => L.el('line', {}, lineG));
  const dots = nodes.map((n) => L.el('circle', { r: n.r, fill: '#FFFFFF', 'fill-opacity': 0.4 }, net));
  const packets = edges.map((e, i) => (i % 3 === 0 ? L.el('circle', { r: 5, fill: '#FFFFFF', 'fill-opacity': 0.75 }, net) : null));

  window.render = function (t) {
    const P = nodes.map((n) => posAt(n, t));
    nodes.forEach((n, i) => L.set(dots[i], { cx: P[i][0].toFixed(1), cy: P[i][1].toFixed(1) }));
    edges.forEach(([i, j, d], k) => {
      L.set(lines[k], { x1: P[i][0].toFixed(1), y1: P[i][1].toFixed(1), x2: P[j][0].toFixed(1), y2: P[j][1].toFixed(1), 'stroke-opacity': (0.16 + 0.24 * (1 - d / 240)).toFixed(3) });
      if (packets[k]) {
        const u = (((t / (DUR / (1 + (k % 2)))) + k * 0.137) % 1 + 1) % 1; // periodo 6 s o 3 s
        const fade = Math.min(1, u / 0.15, (1 - u) / 0.15);
        L.set(packets[k], { cx: (P[i][0] + (P[j][0] - P[i][0]) * u).toFixed(1), cy: (P[i][1] + (P[j][1] - P[i][1]) * u).toFixed(1), opacity: fade.toFixed(3) });
      }
    });
  };
  window.__info = { nodes: nodes.length, edges: edges.length };
  window.render(0);
})();
