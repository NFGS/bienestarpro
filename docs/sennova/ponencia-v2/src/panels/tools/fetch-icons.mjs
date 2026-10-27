// Descarga Material Symbols Rounded (wght 400, FILL 0) desde google/material-design-icons.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../../build/assets/icons');
const map = JSON.parse(fs.readFileSync(path.join(here, 'icon-map.json'), 'utf8'));
const missing = [];
const rows = [];
for (const [name, [sym, meaning]] of Object.entries(map)) {
  const url = `https://raw.githubusercontent.com/google/material-design-icons/master/symbols/web/${sym}/materialsymbolsrounded/${sym}_24px.svg`;
  const res = await fetch(url);
  if (!res.ok) { missing.push(`${name} (${sym}) HTTP ${res.status}`); continue; }
  let svg = (await res.text()).trim();
  svg = svg.replace('<svg ', '<svg fill="currentColor" ').replace(/ height="24"/, '').replace(/ width="24"/, '');
  fs.writeFileSync(path.join(out, `${name}.svg`), svg + '\n');
  rows.push(`| \`${name}.svg\` | ${sym} | ${meaning} |`);
}
const index = `# Índice de íconos\n\nMaterial Symbols Rounded (Google), peso 400, relleno 0, \`viewBox="0 -960 960 960"\`, \`fill="currentColor"\` (hereda el color del contexto).\nFuente: google/material-design-icons (licencia Apache 2.0). Nombres de símbolo verificados con el MCP google-design (search_icons) y por descarga.\n\n| Archivo | Símbolo Material | Significado |\n|---|---|---|\n${rows.join('\n')}\n`;
fs.writeFileSync(path.join(out, 'INDEX.md'), index);
console.log(`${rows.length} ok; faltan: ${missing.length}`); missing.forEach(m => console.log(' -', m));
