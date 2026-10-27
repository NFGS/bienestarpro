// Lista TODOS los cortes de palabra de los paneles renderizados (con las letras a la izquierda y a la derecha de cada corte)
// y marca los que violan la regla: menos de 4 letras a la derecha o menos de 3 a la izquierda.
// Uso: node tools/cuts.mjs            (lee _dist/*.report.json, generado por build-panels.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '../_dist');
const files = fs.readdirSync(dist).filter(f => f.endsWith('.report.json')).sort((a, b) => (+a.match(/P(\d+)/)[1]) - (+b.match(/P(\d+)/)[1]));
let bad = 0, total = 0;
console.log('panel | corte (letras izq/der) | usado en el render');
for (const f of files) {
  const r = JSON.parse(fs.readFileSync(path.join(dist, f), 'utf8'));
  const k = f.replace('.report.json', '');
  const seen = new Map();
  for (const s of r.stats || []) {
    for (const c of s.cutList || []) {
      const key = c.word + c.left + '/' + c.right;
      const prev = seen.get(key) || { ...c, used: false };
      prev.used = prev.used || !!c.used;
      seen.set(key, prev);
    }
  }
  for (const c of seen.values()) {
    total++;
    const viol = c.right < 4 || c.left < 3;
    if (viol) bad++;
    console.log(`  ${k} | ${c.word} (${c.left}/${c.right})${viol ? '  ✗' : ''}${c.used ? '  [usado en el render]' : ''}`);
  }
}
console.log(`\nTotal de cortes: ${total} | cortes que violan la regla (≥4 a la derecha, ≥3 a la izquierda): ${bad}`);
process.exit(bad ? 1 : 0);
