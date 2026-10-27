// Laboratorio: para un texto y un tamaño de fuente, mide (líneas, espaciado máx/mín) en distintos anchos.
// Uso: node tools/lab-width.mjs
import { chromium } from './pw.mjs';
import { processHtml } from './textfilter.mjs';

const TEXTS = {
  'P4 esp-2': 'Diseñar y desarrollar la arquitectura, la experiencia de usuario para baja alfabetización digital y los módulos de gestión, notificaciones, contactos, noticias, encuestas, reuniones e informes.',
  'P4 esp-5': 'Aplicar la solución en el piloto de 1-2 fichas con la información representativa entregada por el área.',
  'P5 tecnica': 'Arquitectura modular y multi-tenant, con aislamiento de datos (RLS) si se llega a aplicar a otros centros de formación y automatización 100 % en código.',
  'P5 investig': 'Design Science Research (Hevner et al., 2004): un artefacto evaluado con evidencia, replicable en otros centros.',
  'P5 economica': 'Costo directo mínimo en el piloto: capas gratuitas, componentes de código abierto e IA local sin cobro por consulta.',
  'P5 institucional': 'Trazabilidad, indicadores y cumplimiento de la Ley 1581 de 2012; alineada con el PETIC (SENA, 2026).',
  'P6 legal': 'Ley 1581 de 2012; Decreto 1377 de 2013; Reglamento del Aprendiz SENA (Acuerdo 9 de 2024); PETIC SENA (2023-2026); CONPES 4144 de 2025',
  'P6 dsr': 'Ciclo de diseñar, construir y evaluar',
  'P7 paso1': 'Reuniones con el área de Bienestar al Aprendiz: procesos, usuarios y necesidades.',
  'P7 paso3': 'Análisis descriptivo y temático; trazabilidad de requisitos a casos de uso y historias.',
  'P14 academico': 'El proyecto se desarrolla para dar solución a una problemática interna del Centro de Comercio y Turismo (CCYT), de acuerdo con lo visto en el programa de formación y con el uso de herramientas tecnológicas innovadoras.',
  'P14 social': 'Información oportuna, canales claros e interfaces simples, con formación en alfabetización digital al equipo de trabajo del área y a los aprendices, que da valor agregado a toda la comunidad SENA.',
  'P15 hito4': 'Mejora continua según los requerimientos y necesidades de funcionarios, instructores y aprendices',
  'P13 sistema': 'Interfaz simple y accesible, diseñada con y para funcionarios, instructores y aprendices con baja alfabetización digital: texto base de 18 px, botones de 48 px y una acción principal por pantalla.',
};
const which = process.argv[2] ? process.argv.slice(2) : Object.keys(TEXTS);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 2000, height: 800 } });
for (const name of which) {
  const t = TEXTS[name];
  const rows = [];
  for (const w of [380, 420, 460, 500, 540, 580, 620, 660, 700, 740, 780, 820, 900, 980, 1060, 1140, 1220, 1300, 1400, 1500]) {
    const html = processHtml(`<html lang="es"><body style="margin:0"><p id=t style="width:${w}px;font:400 40px/1.3 'Work Sans';text-align:justify;text-align-last:left;hyphens:manual;margin:0">${t}</p></body></html>`).html;
    await p.setContent(html); await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => {
      const el = document.getElementById('t');
      const ys = [...el.querySelectorAll('span.y')], ss = [...el.querySelectorAll('span.s')];
      const rect = e => { const q = e.getClientRects(); return q.length ? q[0] : e.getBoundingClientRect(); };
      const lh = parseFloat(getComputedStyle(el).lineHeight);
      const tops = [...new Set(ys.map(y => Math.round(rect(y).top)))].sort((a, c) => a - c);
      const line = r => { for (let i = 0; i < tops.length; i++) if (Math.abs(tops[i] - r.top) < lh / 2) return i; return 0; };
      const box = document.createElement('span'); box.style.cssText = 'position:absolute;left:-9999px;white-space:pre;font:400 40px "Work Sans"'; box.textContent = 'a a'; document.body.appendChild(box);
      const sp = (box.getBoundingClientRect().width - (() => { box.textContent = 'aa'; return box.getBoundingClientRect().width; })()) / 2; box.remove();
      let mx = 0, mn = 99;
      for (let li = 0; li < tops.length - 1; li++) {
        const L = ys.filter(y => line(rect(y)) === li), S = ss.filter(s => line(rect(s)) === li);
        const last = Math.max(...L.map(y => rect(y).right));
        for (const s of S) { const q = rect(s); if (q.left >= last - 0.5) continue; const rr = q.width / sp; if (rr > mx) mx = rr; if (rr < mn) mn = rr; }
      }
      return { lines: tops.length, max: +mx.toFixed(2), min: +mn.toFixed(2) };
    });
    rows.push(`${w}:${r.lines}L ${r.max}/${r.min}`);
  }
  console.log(name.padEnd(16), rows.join('  '));
}
await b.close();
