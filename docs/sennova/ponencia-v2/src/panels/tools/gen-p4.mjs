// Genera P4-objetivos.html. Para añadir el 5.º objetivo específico (decisión pendiente del autor) basta con agregar
// un elemento más al arreglo ESPECIFICOS: la rejilla pasa sola de 2×2 (4) a 3 + 2 (5).
// Uso: node tools/gen-p4.mjs            -> escribe ../P4-objetivos.html
//      node tools/gen-p4.mjs --con5   -> escribe ../_P4-prueba-5.html (5 tarjetas, solo para revisar la rejilla; no se compila)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

const GENERAL = 'Desarrollar una plataforma web progresiva y multicanal que centralice la gestión del área de Bienestar al Aprendiz del Centro de Comercio y Turismo, incorporando una aplicación de IA Local que permita la consulta y conocimiento institucional.';

const ESPECIFICOS = [
  { icon: 'troubleshoot', text: 'Diagnosticar el proceso actual con entrevistas, observación y una línea base de indicadores.' },
  { icon: 'design', text: 'Diseñar y desarrollar la arquitectura, la experiencia de usuario para baja alfabetización digital y los módulos de gestión, notificaciones, contactos, noticias, encuestas, reuniones e informes.' },
  { icon: 'ai-local', text: 'Integrar una aplicación de IA Local basada en RAG, con datos que no salen del equipo.' },
  { icon: 'fact-check', text: 'Validar con el área: pruebas de usabilidad (SUS) y comparación pre/post de indicadores.' },
];
// El 5.º objetivo es el del piloto: el autor pidió «solo 5 objetivos específicos», unificar 2 y 3 y eliminar el 6
// («Entregar el sistema…»). Unificar 2+3 y borrar el 6 deja 4, así que el quinto es el piloto, coherente con el resto
// de sus cambios (la plataforma sigue en desarrollo y el piloto de 1–2 fichas aún no ha empezado).
//   node tools/gen-p4.mjs          -> ../P4-objetivos.html con 5 objetivos (3+3 arriba, 2+2+2 abajo)   [compilado]
//   node tools/gen-p4.mjs --con4   -> ../_P4-prueba-4.html con 4 objetivos (2x2)   [solo revisión; no se compila]
ESPECIFICOS.push({ icon: 'science', text: 'Aplicar la solución en el piloto de 1\u20132 fichas con la información representativa entregada por el área.' });

const CHIPS = [['hub', 'Información centralizada', 'centralizada'], ['notifications', 'Avisos oportunos', 'avisos'], ['menu-book', 'Conocimiento accesible', 'conocimiento'], ['shield-lock', 'Datos protegidos', 'datos']];
const N = ESPECIFICOS.length;
if (N !== 4 && N !== 5) throw new Error('ESPECIFICOS debe tener 4 o 5 elementos');

// 4 -> 2 columnas (span 3 de 6); 5 -> fila 1: tres tarjetas (span 2), fila 2: dos tarjetas (span 3)
const spanOf = i => (N === 4 ? 6 : (i === 0 ? 5 : i === 1 ? 7 : 4));   // 5 -> 5+7 arriba (1 y 2) + 4+4+4 abajo (3, 4 y 5); 4 -> 6+6 / 6+6
const items = ESPECIFICOS.map((e, i) => `    <li class="it s${spanOf(i)}" data-layer="${3 + i}" data-id="esp-${i + 1}"><span class="num"><span class="ic">{{i:${e.icon}}}</span><span class="nb" data-min="30">${i + 1}</span></span><p>${e.text}</p></li>`).join('\n');
const chips = CHIPS.map(([ic, t, id]) => `      <div class="chip" data-layer="${3 + N}" data-id="chip-${id}"><span class="ic solid">{{i:${ic}}}</span>${t}</div>`).join('\n');

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>P4 Objetivos</title>
<link rel="stylesheet" href="{{css}}">
<style>
/* Generado por tools/gen-p4.mjs (no editar a mano). Banda del objetivo general a todo el ancho; el panel usa el alto completo (12 → 1068 px). */
.card.gen { position:absolute; left:40px; top:12px; width:2346px; height:262px; padding:16px 36px 16px 24px; display:flex; align-items:center; gap:28px; }
.gen .art { flex:none; width:330px; height:220px; }
.gen .tx { flex:1; }
.gen .hd { display:flex; align-items:center; gap:18px; margin-bottom:6px; }
.gen .hd .ic { --s:64px; }
.gen h2 { font-size:50px; color:var(--white); }
.gen p { font-size:40px; line-height:1.3; font-weight:500; }
.esp-bg { position:absolute; left:40px; top:296px; width:2346px; height:672px; padding:16px 20px; }
.esp-bg .hd { display:flex; align-items:center; gap:20px; height:64px; }
.esp-bg .hd .ic { --s:60px; }
.esp-bg h2 { font-size:50px; color:var(--white); }
.rej { position:absolute; left:60px; top:388px; width:2306px; height:564px; display:grid; grid-template-columns:repeat(12,1fr); grid-template-rows:1fr 1fr; gap:12px; }
.it { background:var(--white); color:var(--ink); border-radius:var(--r); border:2px solid var(--hair); padding:12px 22px 12px 14px; display:flex; align-items:center; gap:16px; }
.it.s3 { grid-column:span 3; } .it.s2 { grid-column:span 2; } .it.s5 { grid-column:span 5; } .it.s7 { grid-column:span 7; } .it.s4 { grid-column:span 4; } .it.s6 { grid-column:span 6; }
.it .num { position:relative; flex:none; width:80px; height:80px; }
.it .ic { --s:80px; }
.it .nb { position:absolute; right:-10px; bottom:-8px; width:40px; height:40px; border-radius:50%; background:var(--green-deep); color:var(--white); font:700 30px/40px "DM Sans",sans-serif; text-align:center; box-shadow:0 0 0 4px var(--white); }
.it p { font-size:40px; line-height:1.3; }
.strip { position:absolute; left:40px; top:988px; width:2346px; height:80px; }
.strip .wire { position:absolute; left:60px; top:36px; width:2226px; height:8px; }
.strip .row { position:absolute; inset:0; display:grid; grid-template-columns:repeat(4,1fr); gap:24px; }
.strip .chip { background:var(--white); height:80px; padding:8px 24px 8px 8px; font-size:36px; }
.strip .chip .ic { --s:64px; }
</style></head><body>
<main class="panel">
  <section class="card navy gen" data-layer="1" data-id="obj-general" aria-label="Objetivo general">
    <svg class="art" viewBox="0 0 330 220" aria-hidden="true">
      <g fill="none" stroke="rgba(255,255,255,.5)" stroke-width="4" stroke-linecap="round">
        <path d="M54 44 C 100 60, 130 90, 165 110"/><path d="M165 28 C 165 60, 165 85, 165 110"/><path d="M278 50 C 240 66, 200 90, 165 110"/>
        <path d="M40 160 C 80 150, 120 130, 165 110"/><path d="M290 168 C 250 160, 205 135, 165 110"/>
      </g>
      <g fill="#00304D" stroke="rgba(255,255,255,.65)" stroke-width="3">
        <circle cx="54" cy="44" r="30"/><circle cx="165" cy="28" r="26"/><circle cx="278" cy="50" r="30"/><circle cx="40" cy="160" r="28"/><circle cx="290" cy="168" r="30"/>
      </g>
      <g fill="#fff">
        <svg x="34" y="24" width="40" height="40" viewBox="0 -960 960 960">{{p:description}}</svg>
        <svg x="147" y="10" width="36" height="36" viewBox="0 -960 960 960">{{p:chat}}</svg>
        <svg x="258" y="30" width="40" height="40" viewBox="0 -960 960 960">{{p:event}}</svg>
        <svg x="22" y="142" width="36" height="36" viewBox="0 -960 960 960">{{p:contact-emergency}}</svg>
        <svg x="270" y="148" width="40" height="40" viewBox="0 -960 960 960">{{p:notifications}}</svg>
      </g>
      <circle cx="165" cy="110" r="56" fill="#39A900" stroke="#fff" stroke-width="4"/>
      <svg x="132" y="77" width="66" height="66" viewBox="0 -960 960 960" fill="#fff">{{p:hub}}</svg>
    </svg>
    <div class="tx">
      <div class="hd"><span class="ic on-dark">{{i:flag}}</span><h2>Objetivo general</h2></div>
      <p>${GENERAL}</p>
    </div>
  </section>

  <section class="card deep esp-bg" data-layer="2" data-id="obj-especificos" aria-label="Objetivos específicos">
    <div class="hd"><span class="ic on-dark">{{i:checklist}}</span><h2>Objetivos específicos</h2></div>
  </section>
  <ol class="rej">
${items}
  </ol>

  <div class="strip" aria-label="Resultados esperados">
    <svg class="wire" viewBox="0 0 2226 8" aria-hidden="true"><line x1="4" y1="4" x2="2222" y2="4" stroke="#007832" stroke-opacity=".5" stroke-width="4" stroke-dasharray="1 12" stroke-linecap="round"/></svg>
    <div class="row" data-min="34">
${chips}
    </div>
  </div>
</main></body></html>
`;
const out = process.argv.includes('--con4') ? '_P4-prueba-4.html' : 'P4-objetivos.html';   // la variante de 5 NUNCA sobrescribe el panel
fs.writeFileSync(path.join(here, '..', out), html);
console.log(`escrito ${out} con ${N} objetivos específicos`);
