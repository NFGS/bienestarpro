// Genera P5-justificacion.html en dos variantes de rejilla para compararlas con el alto completo (12 → 1068 px):
//   node tools/gen-p5.mjs 32   -> 3 tarjetas arriba + 2 abajo (diseño previo del autor)
//   node tools/gen-p5.mjs 23   -> 2 tarjetas arriba (Técnica y Social anchas) + 3 abajo
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const variant = process.argv[2] === '23' ? '23' : '32';
const C = [
  { id: 'tecnica', t: 'Técnica', ic: 'deployed-code', cls: 'navy', on: 'on-dark', p: 'Arquitectura modular y multi-tenant, con aislamiento de datos (RLS) si se llega a aplicar a otros centros de formación y automatización 100 % en código.' },
  { id: 'social', t: 'Social', ic: 'diversity', cls: '', on: '', p: 'Información oportuna y canales claros, con interfaces simples para baja alfabetización digital.' },
  { id: 'institucional', t: 'Institucional', ic: 'account-balance', cls: '', on: '', p: 'Trazabilidad, indicadores y cumplimiento de la Ley 1581 de 2012; alineada con el PETIC (SENA, 2026).' },
  { id: 'investigativa', t: 'Investigativa', ic: 'science', cls: '', on: '', p: 'Design Science Research (Hevner et al., 2004): un artefacto evaluado con evidencia, replicable en otros centros.' },
  { id: 'economica', t: 'Económica', ic: 'savings', cls: 'deep', on: 'on-dark', p: 'Costo directo mínimo en el piloto: capas gratuitas, componentes de código abierto e IA local sin cobro por consulta.' },
];
const spans = variant === '32' ? [2, 2, 2, 3, 3] : [12, 6, 6, 6, 6];   // bento 3 hileras: 1 + 2 + 2 (orden narrativo intacto)
const cards = C.map((c, i) => `    <article class="card ${c.cls} j s${spans[i]}" data-layer="${i + 1}" data-id="${c.id}"><div class="hd"><span class="ic ${c.on}">{{i:${c.ic}}}</span><h3>${c.t}</h3></div><p>${c.p}</p></article>`).join('\n');
const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>P5 Justificación</title>
<link rel="stylesheet" href="{{css}}">
<style>
/* Generado por tools/gen-p5.mjs (variante ${variant === '32' ? '3 + 2' : '2 + 3'}). Rejilla de 6 columnas, gap 24 en ambos ejes, alto completo del panel (12 → 1068 px). */
.rej { position:absolute; left:40px; top:12px; width:2346px; height:1056px; display:grid; grid-template-columns:repeat(12,1fr); grid-template-rows:minmax(0,1fr) minmax(0,1fr) minmax(0,1.15fr); gap:24px; }
.j { padding:26px 40px; display:flex; flex-direction:column; gap:16px; justify-content:center; }
.j.s2 { grid-column:span 2; } .j.s3 { grid-column:span 3; } .j.s6 { grid-column:span 6; } .j.s12 { grid-column:span 12; }
.j .hd { display:flex; align-items:center; gap:24px; }
.j .ic { --s:112px; }
.j h3 { font-size:64px; }
.j p { font-size:${process.argv[3] || 40}px; line-height:1.3; }
.j.navy h3, .j.deep h3 { color:var(--white); }
</style></head><body>
<main class="panel">
  <div class="rej">
${cards}
  </div>
</main></body></html>
`;
fs.writeFileSync(path.join(here, '..', 'P5-justificacion.html'), html);
console.log('P5 variante', variant);
