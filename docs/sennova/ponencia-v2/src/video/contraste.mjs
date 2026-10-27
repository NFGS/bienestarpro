// Calcula la relación de contraste WCAG 2.x de cada par usado en los videos y genera CONTRASTE.md
// Paleta única: navy #00304D / verdes #39A900 y #007832 / blanco / gris claro / ámbar #FDC300 (solo estados «en curso» y «por medir»).
import fs from 'node:fs';
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const T = 'texto', G = 'gráfico/ícono', D = 'decorativo';
// [pieza, elemento, fg, bg, tipo, umbral, nota]
const P = [
  // V5
  ['V5', 'Cifras (DM Sans 700, 150 px)', '#002C45', '#F6F6F6', T, 3, 'texto grande'],
  ['V5', 'Rótulos (Work Sans 600, 38 px), incluida la cursiva de «ADR»', '#202A19', '#F6F6F6', T, 4.5],
  ['V5', 'Ícono blanco sobre círculo navy', '#FFFFFF', '#00304D', G, 3],
  ['V5', 'Anillo de progreso (verde profundo) sobre tarjeta', '#007832', '#F6F6F6', G, 3],
  // V3
  ['V3', 'Título de caja (DM Sans 700, 32 px)', '#202A19', '#F6F6F6', T, 4.5],
  ['V3', 'Subtítulo de caja (Work Sans 500, 30 px)', '#46513F', '#F6F6F6', T, 4.5],
  ['V3', 'Título en caja de IA (blanco sobre navy)', '#FFFFFF', '#00304D', T, 4.5],
  ['V3', 'Subtítulo en caja de IA', '#D4E3EC', '#00304D', T, 4.5],
  ['V3', 'Rótulo «Frontera local» (navy sobre blanco)', '#00304D', '#FFFFFF', T, 4.5],
  ['V3', 'Leyenda (Work Sans 500, 30 px)', '#202A19', '#F6F6F6', T, 4.5],
  ['V3', 'Ícono blanco sobre círculo verde profundo', '#FFFFFF', '#007832', G, 3],
  ['V3', 'Ícono navy sobre círculo blanco (cajas de IA)', '#00304D', '#FFFFFF', G, 3],
  ['V3', 'Borde y conectores de gestión (navy) sobre blanco', '#00304D', '#FFFFFF', G, 3],
  ['V3', 'Núcleo del cable de IA (verde profundo) sobre blanco', '#007832', '#FFFFFF', G, 3],
  ['V3', 'Paquete de IA (verde profundo) sobre blanco', '#007832', '#FFFFFF', G, 3],
  ['V3', 'Marco punteado «Frontera local» (navy) sobre blanco', '#00304D', '#FFFFFF', G, 3],
  // V4
  ['V4', 'Rótulo permanente (blanco sobre navy, DM Sans 700, 30 px)', '#FFFFFF', '#00304D', T, 4.5],
  ['V4', 'Pregunta (blanco sobre burbuja navy)', '#FFFFFF', '#00304D', T, 4.5],
  ['V4', 'Pasos y respuesta (tinta sobre burbuja clara)', '#202A19', '#EEF3F0', T, 4.5],
  ['V4', 'Chips de cita y de clasificación (blanco sobre verde profundo)', '#FFFFFF', '#007832', T, 4.5],
  ['V4', 'Ícono blanco sobre círculo verde profundo', '#FFFFFF', '#007832', G, 3],
  ['V4', 'Títulos de escena (navy sobre blanco)', '#00304D', '#FFFFFF', T, 4.5],
  ['V4', '«Mensaje recibido» (gris tinta sobre blanco)', '#46513F', '#FFFFFF', T, 4.5],
  ['V4', 'Tachado de wifi (navy) sobre círculo claro', '#00304D', '#EEF3F0', G, 3],
  ['V4', 'Hilos de conexión (verde profundo) sobre blanco', '#007832', '#FFFFFF', G, 3],
  ['V4', 'Borde de la ventana de chat sobre el fondo de la plantilla', '#C9D3CC', '#FFFFFF', D, 1, 'borde sutil; la ventana es blanca y no transmite información por su borde'],
  // V2
  ['V2', 'Etiquetas de módulo (DM Sans 700, 30 px)', '#202A19', '#F6F6F6', T, 4.5],
  ['V2', '«Bienestar» (DM Sans 700, 66 px)', '#002C45', '#FFFFFF', T, 3, 'texto grande'],
  ['V2', '«Pro» (verde de título, DM Sans 700, 66 px)', '#029E0F', '#FFFFFF', T, 3, 'texto grande'],
  ['V2', 'Ícono blanco sobre círculo verde profundo (los nueve mosaicos, iguales)', '#FFFFFF', '#007832', G, 3],
  ['V2', 'Hoja de cálculo: ícono verde profundo sobre verde claro', '#007832', '#E4F3DA', G, 3],
  ['V2', 'Formulario: ícono navy sobre blanco', '#00304D', '#FFFFFF', G, 3],
  ['V2', 'Chat: ícono blanco sobre navy', '#FFFFFF', '#00304D', G, 3],
  ['V2', 'Nota: ícono tinta sobre gris claro', '#202A19', '#E8ECE6', G, 3],
  ['V2', 'Borde de la tarjeta del tablero', '#C9D1C8', '#FFFFFF', D, 1, 'decorativo, sin información'],
  // V7
  ['V7', 'Encabezados de escena (DM Sans 700, 54 px)', '#002C45', '#FFFFFF', T, 3, 'texto grande'],
  ['V7', 'Rótulo fijo (blanco sobre navy, DM Sans 700, 26 px)', '#FFFFFF', '#00304D', T, 4.5],
  ['V7', 'Siluetas y etiquetas de actor (navy sobre blanco)', '#00304D', '#FFFFFF', T, 4.5],
  ['V7', 'Silueta de instructores (verde profundo) sobre blanco', '#007832', '#FFFFFF', G, 3],
  ['V7', 'Silueta de aprendices (verde) sobre blanco', '#39A900', '#FFFFFF', G, 3],
  ['V7', 'Títulos de nodo (DM Sans 700, 36 px)', '#00304D', '#FFFFFF', T, 4.5],
  ['V7', 'Chip «Realizada» (blanco sobre verde profundo, 27 px)', '#FFFFFF', '#007832', T, 4.5],
  ['V7', 'Chip «Instrumento elaborado» (tinta sobre verde claro, 27 px)', '#202A19', '#E4F3DA', T, 4.5],
  ['V7', 'Chip «Por medir» (tinta sobre ámbar, 27 px)', '#202A19', '#FDC300', T, 4.5],
  ['V7', 'Hallazgos encendidos (DM Sans 700, 33 px, navy sobre blanco)', '#00304D', '#FFFFFF', T, 4.5],
  ['V7', 'Hallazgos apagados (tinta atenuada sobre gris claro, transición)', '#46513F', '#F6F6F6', T, 4.5],
  ['V7', 'Tarjeta final (blanco sobre navy, DM Sans 700, 50 px)', '#FFFFFF', '#00304D', T, 3, 'texto grande'],
  ['V7', 'Ícono blanco sobre círculo verde profundo', '#FFFFFF', '#007832', G, 3],
  ['V7', 'Hilos entre nodos y hallazgos (verde profundo) sobre blanco', '#007832', '#FFFFFF', G, 3],
  ['V7', 'Borde de tarjetas', '#C9D3CC', '#FFFFFF', D, 1, 'decorativo; el contenido va en el texto'],
  ['V7', 'Hilos de la escena 1 (un solo color, verde profundo aclarado) sobre blanco', '#4F9B73', '#FFFFFF', G, 3],
  ['V7', 'Herramienta «chat»: ícono blanco sobre verde #39A900 (antes del cambio a verde profundo)', '#FFFFFF', '#39A900', G, 3],
  ['V7', 'Silueta de aprendices y hallazgos: borde verde profundo de herramientas sobre blanco', '#007832', '#FFFFFF', G, 3],
  // V6 / V1
  ['V6', 'Texto «GRACIAS» de la plantilla (blanco sobre #00AD00, texto grande)', '#FFFFFF', '#00AD00', T, 3, 'viene de image5.png'],
  ['V1', 'Sin texto. Nodos navy sobre blanco', '#00304D', '#FFFFFF', G, 3],
  ['V1', 'Nodos y pulsos verdes (#39A900) sobre blanco', '#39A900', '#FFFFFF', G, 3],
  ['V1', 'Pulsos y trazos en verde profundo sobre blanco', '#007832', '#FFFFFF', G, 3],
];
let md = `# Contraste (WCAG 2.1 AA) de los videos de la ponencia\n\nGenerado por \`contraste.mjs\` (relación de luminancia relativa). Umbrales: texto normal 4,5:1; texto grande (≥ 24 px, o ≥ 18,66 px en negrita) 3:1; gráficos e íconos con significado 3:1; elementos decorativos sin información: sin umbral.\n\n| Pieza | Elemento | Primer plano | Fondo | Relación | Umbral | Resultado |\n|---|---|---|---|---|---|---|\n`;
let fails = 0;
for (const [v, e, fg, bg, k, th, note] of P) {
  const r = cr(fg, bg); const ok = r >= th; if (!ok) fails++;
  md += `| ${v} | ${e}${note ? ` (${note})` : ''} | \`${fg}\` | \`${bg}\` | ${r.toFixed(2)}:1 | ${th}:1 | ${ok ? 'Cumple' : '**NO CUMPLE**'} |\n`;
}
md += `\n**Pares evaluados: ${P.length}. Incumplimientos: ${fails}.**\n\n## Notas\n\n- Paleta única en todos los videos: navy \`#00304D\`, verdes \`#39A900\` y \`#007832\`, blanco, gris claro (\`#F6F6F6\`, \`#EEF3F0\`, \`#E8ECE6\`) y ámbar \`#FDC300\` solo para estados («Por medir» en V7).\n- V4 y V7 llevan de fondo un recorte exacto de \`image4.png\` (la onda de las diapositivas de contenido); el texto sobre ese fondo va siempre dentro de tarjetas o directamente sobre blanco.\n- V1 no lleva texto. V6 usa la plantilla (\`image5.png\`) intacta como base: su «GRACIAS», logo y pie no se modificaron; los nodos blancos translúcidos que se añaden son decorativos, solo ocupan zonas libres y no transmiten información.\n- V6: la relación blanco / \`#00AD00\` es la de la propia plantilla (3,01:1, justo sobre el umbral de texto grande). El texto institucional pequeño del pie de la plantilla sobre ese verde **no** alcanza 4,5:1: es un hallazgo de la plantilla, no del video, y no se modificó.\n- Ningún significado se transmite solo por color: WhatsApp y push llevan trazo punteado **y** la etiqueta «adaptador conectable»; correo lleva la etiqueta «operativo»; los estados de V7 llevan ícono y palabra.\n- Tamaños mínimos de texto: V3 30 px (títulos 32 px; lienzo 1920 px); V4 26 px (1360 px); V5 38 px (cifras 150 px; lienzo 2426 px); V2 30 px (1500 px); V7 26 px (1320 px).\n`;
fs.writeFileSync(new URL('./CONTRASTE.md', import.meta.url), md);
console.log(md.split('\n').filter((l) => l.includes('NO CUMPLE')).join('\n') || 'sin incumplimientos', '\nfails=', fails, ' pares=', P.length);
