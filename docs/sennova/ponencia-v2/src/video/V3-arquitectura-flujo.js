/* V3 · Arquitectura en flujo — 1920x856, 12 s, bucle, fondo blanco.
   Estructura estática + paquetes de luz. Paleta común: navy / verde / blanco / gris claro.
   Gestión = hilo navy con paquetes verdes; consulta de IA = cable verde profundo (#007832) dentro de la frontera local punteada navy. Todo periódico en 12 s. */
(function () {
  const W = 1920, H = 856, DUR = 12;
  window.META = { dur: DUR, loop: true, poster: 2.75 };

  const NAVY = '#00304D', DEEP = '#007832', GREEN = '#39A900', INK = '#202A19', SUB = '#46513F', SURFACE = '#F6F6F6';
  const svg = document.getElementById('stage');

  // ---------- Marco "Frontera local" ----------
  const fr = { x: 280, y: 556, w: 820, h: 280 };
  L.el('rect', { x: fr.x, y: fr.y, width: fr.w, height: fr.h, rx: 34, fill: NAVY, 'fill-opacity': 0.045, stroke: NAVY, 'stroke-width': 3.5, 'stroke-dasharray': '2 11', 'stroke-linecap': 'round' }, svg);

  // ---------- Cajas ----------
  const boxes = {};
  function box(key, x, y, w, h, o) {
    const ia = o.kind === 'ia';
    const g = L.el('g', {}, svg);
    L.el('rect', { x, y, width: w, height: h, rx: 24, fill: ia ? NAVY : SURFACE, stroke: NAVY, 'stroke-width': 3.5, 'stroke-dasharray': o.dashed ? '12 9' : 'none' }, g);
    const cx = x + 14 + 26, cy = y + h / 2;
    L.el('circle', { cx, cy, r: 26, fill: ia ? '#FFFFFF' : DEEP }, g);
    L.icon(g, o.icon, cx, cy, 36, ia ? NAVY : '#FFFFFF');
    const tx = x + 14 + 52 + 12, avail = w - (tx - x) - 8;
    const lines = o.lines; // [{t,s,b}]
    const total = lines.reduce((a, l) => a + l.s * 1.15, 0);
    let yy = cy - total / 2;
    lines.forEach((l) => {
      yy += l.s * 1.15;
      const t = L.text(g, l.t, {
        x: tx, y: yy - l.s * 0.22, 'font-size': l.s,
        'font-family': l.b ? "'DM Sans', sans-serif" : "'Work Sans', sans-serif",
        'font-weight': l.b ? 700 : 500,
        fill: ia ? (l.b ? '#FFFFFF' : '#D4E3EC') : (l.b ? INK : SUB),
      });
      L.fit(t, avail, l.t);
    });
    const pulse = L.el('rect', { x, y, width: w, height: h, rx: 24, fill: 'none', stroke: GREEN, 'stroke-width': 5, opacity: 0 }, svg);
    boxes[key] = { x, y, w, h, pulse, ia };
  }
  const B = (t) => ({ t, s: 32, b: true });
  const S = (t) => ({ t, s: 30, b: false });

  box('pwa', 30, 225, 240, 130, { icon: 'smartphone', lines: [B('PWA'), S('React 19')] });
  box('api', 330, 225, 310, 130, { icon: 'dns', lines: [B('API modular'), S('NestJS')] });
  box('pg', 710, 40, 350, 130, { icon: 'database', lines: [B('PostgreSQL'), S('RLS por centro')] });
  box('redis', 710, 225, 350, 130, { icon: 'schedule', lines: [B('Redis + BullMQ'), S('colas')] });
  box('hub', 1120, 205, 360, 170, { icon: 'hub', lines: [B('Hub de'), B('notificaciones'), S('outbox')] });
  box('correo', 1620, 82, 270, 128, { icon: 'mail', lines: [B('Correo'), S('operativo')] });
  box('wa', 1620, 226, 270, 128, { icon: 'chat_bubble', dashed: true, lines: [B('WhatsApp'), S('adaptador'), S('conectable')] });
  box('push', 1620, 370, 270, 128, { icon: 'notifications_active', dashed: true, lines: [B('Push'), S('adaptador'), S('conectable')] });
  box('ia', 310, 630, 350, 140, { kind: 'ia', icon: 'psychology', lines: [B('Servicio de IA'), S('Python · FastAPI')] });
  box('model', 720, 588, 350, 104, { kind: 'ia', icon: 'memory', lines: [B('Modelo local'), S('Ollama')] });
  box('vec', 720, 708, 350, 104, { kind: 'ia', icon: 'manage_search', lines: [B('pgvector'), S('índice vectorial')] });

  // Rótulo del marco (encima de la línea punteada)
  L.el('rect', { x: 720, y: fr.y - 24, width: 330, height: 48, rx: 24, fill: '#FFFFFF', stroke: NAVY, 'stroke-width': 3 }, svg);
  L.icon(svg, 'lock', 752, fr.y, 32, NAVY);
  const frLabel = L.text(svg, 'Frontera local', { x: 778, y: fr.y + 11, 'font-family': "'DM Sans', sans-serif", 'font-weight': 700, 'font-size': 32, fill: NAVY });
  L.fit(frLabel, 262, 'Frontera local');

  // ---------- Conexiones ----------
  const paths = {
    pwa_api: [[270, 290], [330, 290]],
    api_pg: [[640, 290], [675, 290], [675, 105], [710, 105]],
    api_redis: [[640, 290], [710, 290]],
    redis_hub: [[1060, 290], [1120, 290]],
    hub_correo: [[1480, 290], [1550, 290], [1550, 146], [1620, 146]],
    hub_wa: [[1480, 290], [1620, 290]],
    hub_push: [[1480, 290], [1550, 290], [1550, 434], [1620, 434]],
    api_ia: [[485, 355], [485, 630]],
    ia_model: [[660, 700], [690, 700], [690, 640], [720, 640]],
    ia_vec: [[660, 700], [690, 700], [690, 760], [720, 760]],
  };
  const MGMT = ['pwa_api', 'api_pg', 'api_redis', 'redis_hub', 'hub_correo', 'hub_wa', 'hub_push'];
  const IA = ['api_ia', 'ia_model', 'ia_vec'];
  const pathEl = {};
  const wires = L.el('g', {}, svg);
  function arrow(parent, x, y, dir, color) {
    const s = 11, a = { r: [[0, 0], [-2 * s, -s], [-2 * s, s]], l: [[0, 0], [2 * s, -s], [2 * s, s]], u: [[0, 0], [-s, 2 * s], [s, 2 * s]], d: [[0, 0], [-s, -2 * s], [s, -2 * s]] }[dir];
    L.el('polygon', { points: a.map(([px, py]) => `${x + px},${y + py}`).join(' '), fill: color }, parent);
  }
  const endDir = (pts) => { const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]]; return Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? (b[0] > a[0] ? 'r' : 'l') : (b[1] > a[1] ? 'd' : 'u'); };
  const startDir = (pts) => { const [a, b] = [pts[1], pts[0]]; return Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? (b[0] > a[0] ? 'r' : 'l') : (b[1] > a[1] ? 'd' : 'u'); };
  for (const k in paths) {
    const pts = paths[k];
    const d = L.roundedPath(pts, 22);
    const isIA = IA.includes(k) || k === 'ia_model' || k === 'ia_vec';
    if (isIA) {
      L.el('path', { d, fill: 'none', stroke: GREEN, 'stroke-opacity': 0.42, 'stroke-width': 11, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, wires);
      L.el('path', { d, fill: 'none', stroke: DEEP, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, wires);
    } else {
      L.el('path', { d, fill: 'none', stroke: NAVY, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': ['hub_wa', 'hub_push'].includes(k) ? '12 9' : 'none' }, wires);
    }
    const col = isIA ? DEEP : NAVY;
    arrow(wires, pts[pts.length - 1][0], pts[pts.length - 1][1], endDir(pts), col);
    if (isIA) arrow(wires, pts[0][0], pts[0][1], startDir(pts), col); // las rutas de IA son de ida y vuelta
    pathEl[k] = L.el('path', { d, fill: 'none', stroke: 'none' }, svg);
  }
  // Los cables de IA que salen de la API/servicio comparten el tronco: marcar el cruce de la frontera
  const lens = {};
  for (const k in pathEl) lens[k] = pathEl[k].getTotalLength();

  // ---------- Leyenda ----------
  const lg = { x: 1160, y: 588, w: 730, h: 248 };
  L.el('rect', { x: lg.x, y: lg.y, width: lg.w, height: lg.h, rx: 28, fill: SURFACE }, svg);
  const rows = [
    { y: 640, draw: (x, y) => { L.el('line', { x1: x, y1: y, x2: x + 90, y2: y, stroke: NAVY, 'stroke-width': 4, 'stroke-linecap': 'round' }, svg); arrow(svg, x + 100, y, 'r', NAVY); }, text: 'Gestión y notificaciones' },
    { y: 697, draw: (x, y) => { const d = `M${x} ${y} L${x + 90} ${y}`; L.el('path', { d, stroke: GREEN, 'stroke-opacity': 0.42, 'stroke-width': 11, 'stroke-linecap': 'round' }, svg); L.el('path', { d, stroke: DEEP, 'stroke-width': 4, 'stroke-linecap': 'round' }, svg); arrow(svg, x + 100, y, 'r', DEEP); }, text: 'Consulta de IA local' },
    { y: 754, draw: (x, y) => L.el('rect', { x, y: y - 17, width: 100, height: 34, rx: 12, fill: '#FFFFFF', stroke: NAVY, 'stroke-width': 3.5 }, svg), text: 'Operativo' },
    { y: 811, draw: (x, y) => L.el('rect', { x, y: y - 17, width: 100, height: 34, rx: 12, fill: '#FFFFFF', stroke: NAVY, 'stroke-width': 3.5, 'stroke-dasharray': '12 9' }, svg), text: 'Adaptador conectable' },
  ];
  rows.forEach((r) => {
    r.draw(lg.x + 36, r.y - 6);
    const t = L.text(svg, r.text, { x: lg.x + 170, y: r.y + 3, 'font-size': 30, 'font-weight': 500, fill: INK });
    L.fit(t, lg.w - 170 - 20, r.text);
  });

  // ---------- Paquetes ----------
  // [clave de ruta, inicio, duración, invertida, destino, color]  (periodo del patrón: 6 s)
  const G = 'g', C = 'c';
  const PATTERN = [
    ['pwa_api', 0.0, 0.7, false, 'api', G],
    ['api_redis', 0.7, 0.7, false, 'redis', G],
    ['api_pg', 0.7, 0.8, false, 'pg', G],
    ['redis_hub', 1.4, 0.7, false, 'hub', G],
    ['hub_correo', 2.1, 0.9, false, 'correo', G],
    ['hub_wa', 2.1, 0.9, false, 'wa', G],
    ['hub_push', 2.1, 0.9, false, 'push', G],
    // consulta de IA
    ['pwa_api', 2.8, 0.7, false, 'api', C],
    ['api_ia', 3.5, 1.0, false, 'ia', C],
    ['ia_model', 4.5, 0.7, false, 'model', C],
    ['ia_vec', 4.5, 0.7, false, 'vec', C],
    ['ia_model', 5.4, 0.7, true, 'ia', C],
    ['ia_vec', 5.4, 0.7, true, 'ia', C],
    ['api_ia', 6.1, 1.0, true, 'api', C],
    ['pwa_api', 7.1, 0.7, true, 'pwa', C],
  ];
  const events = [];
  [0, 6].forEach((o) => PATTERN.forEach((p) => events.push({ key: p[0], t0: p[1] + o, dur: p[2], rev: p[3], to: p[4], color: p[5] })));
  events.forEach((e) => {
    e.node = L.el('g', { opacity: 0 }, svg);
    L.el('circle', { r: 20, fill: GREEN, 'fill-opacity': 0.35 }, e.node);
    if (e.color === G) L.el('circle', { r: 10, fill: GREEN, stroke: NAVY, 'stroke-width': 3 }, e.node);
    else L.el('circle', { r: 11, fill: DEEP, stroke: '#FFFFFF', 'stroke-width': 3 }, e.node);
  });
  // Los marcos de pulso van encima de todo lo demás: mover al final
  Object.values(boxes).forEach((b) => svg.appendChild(b.pulse));

  window.render = function (t) {
    const pulses = {};
    for (const e of events) {
      let op = 0;
      for (const sh of [0, 12]) {
        const tt = t + sh;
        const u = (tt - e.t0) / e.dur;
        if (u >= 0 && u <= 1) {
          const p = e.rev ? 1 - u : u;
          const pt = pathEl[e.key].getPointAtLength(p * lens[e.key]);
          const fade = Math.min(1, u / 0.12, (1 - u) / 0.12);
          L.set(e.node, { transform: `translate(${pt.x.toFixed(2)},${pt.y.toFixed(2)})`, opacity: fade.toFixed(3) });
          op = 1;
        }
        const tau = tt - (e.t0 + e.dur);
        if (tau >= 0 && tau <= 0.7) {
          const v = tau / 0.7;
          const cur = pulses[e.to];
          if (!cur || v < cur.v) pulses[e.to] = { v };
        }
      }
      if (!op) e.node.setAttribute('opacity', 0);
    }
    for (const k in boxes) {
      const b = boxes[k], pu = pulses[k];
      if (!pu) { b.pulse.setAttribute('opacity', 0); continue; }
      const e = 3 + 14 * L.easeOut(pu.v);
      L.set(b.pulse, { x: b.x - e, y: b.y - e, width: b.w + 2 * e, height: b.h + 2 * e, rx: 24 + e, opacity: (0.85 * (1 - pu.v)).toFixed(3) });
    }
  };
  window.render(0);
})();
