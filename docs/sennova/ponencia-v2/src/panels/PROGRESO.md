# PROGRESO — ajustes de la líder del semillero (03/04) sobre los paneles

Estado para poder retomar si el servicio vuelve a cortar la sesión. Se actualiza antes de cada paso largo.
Línea base (antes de esta tarea): paneles de la entrega "rejillas regulares" (11:29–11:30), ids de capa en `build/panels/<ID>/layers.json`.

| # | Paso | Estado |
|---|---|---|
| 0 | Revisar qué quedó en disco | HECHO: nada a medias; todo igual que la entrega anterior |
| 1 | Fuentes cursivas (DM Sans / Work Sans) y guionado `es` | HECHO: WorkSans-Italic.ttf copiada a ~/.local/share/fonts/worksans (fc-cache); Chromium usa cursiva real (CDP: WorkSans-Italic, DMSans-9ptItalic). Chromium `hyphens:auto` en es corta mal («arquit-ectura») → se usa `hyphen` (npm, instalado en tools/node_modules, patrones es) con U+00AD en el build y CSS `hyphens:manual` |
| 2 | Motor de build: filtro paréntesis→`<em>`, guionado, justificado, medición de ríos, sin cian, PNG RGBA | EN CURSO: tools/textfilter.mjs HECHO y probado (paréntesis, guionado `hyphen`, NBSP en «100 %»). FALTA integrarlo en build-panels.mjs + medición de ríos + generador P4 (ESPECIFICOS) |
| 3 | Paleta: quitar cian, P11/P10 claros, tarjeta IA igual a las demás (panel.css, 02-direccion-de-arte §2) | PENDIENTE |
| 4 | P4 (ESPECIFICOS=4, rejilla 2×2) | PENDIENTE |
| 5 | P5, P6, P9, P13, P14, P15 (textos literales, ids) | PENDIENTE |
| 6 | P7 nueva (guardar la anterior como P7-metodologia-dsr-ANTERIOR.html) | PENDIENTE |
| 7 | P8 nuevo (1056×1080) | PENDIENTE |
| 8 | P10, P11, P12 sin cian/navy | PENDIENTE |
| 9 | Verificaciones, ALT-TEXTOS, CONTRASTE, hoja de contacto, informe | PENDIENTE |

Copia de seguridad de los ids de capa previos: `tools/ids-previos.json` (se crea en el paso 2).

## Notas de diseño (decididas, no rehacer el análisis)
- Chromium hyphens:auto en es corta mal → CSS `hyphens: manual` + U+00AD (hyphen/es). Desviación a informar.
- P5: hileras 2 + 3 (Técnica y Social anchas arriba; Institucional/Investigativa/Económica abajo), cabecera ícono+título arriba del texto.
- P14: no cabe 3×2 igual con cuerpo ≥40 px (Académico = 7 líneas a 710 px). Bento 12 col: 4|8, 8|4, 8|4 con ícono a la izquierda; mismo alto por fila.
- P6: Marco legal (135 caracteres de fuentes) no cabe en tarjeta de 568 px: medir variantes en /tmp/lab antes de decidir.
- IDs previos de capa: copia en tools/ids-previos.json (crear antes de rehacer los paneles).

- tools/ids-previos.json GUARDADO (ids de capa de la entrega anterior).
- P6: con textos nuevos y cuerpo ≥40 px no cabe 7 ejes en 890 px; midiendo candidatos en /tmp/lab (resultado abajo).

## Hallazgos del 2.º intento (medidos en navegador, no repetir)
- P6 (alturas de tarjeta con cuerpo 40 px): 4+3 con spans 3,3,3,3 / 3,3,6 y etiquetas en renglón propio ≈ 899 px (no cabe en 890); en línea (run-in) ≈ 825 → cabe. Probar subgrid con padding menor antes de pasar a run-in.
- P14: 3×2 igual NO cabe (Académico 7 líneas a 710 px). Buscar spans de 12 col que minimicen la altura de fila.
- P5: hileras 3 + 2 (spans 4,4,4 / 6,6) caben (≈436 + 332 + gap).
- P4: 4 específicos en 2×2: tarjeta = ícono (80) a la izquierda + texto a la derecha (no ícono encima), así esp-2 cabe en 4 líneas.
- P8: 4 tarjetas con título 48 + texto 40 (2 líneas) + chip 30 NO caben apiladas en 890 px (150→1040); evaluar con medidas reales.

## Decisiones P8 (medidas en navegador)
- Títulos 48 px: 457/725/480/613 px; chips 30 px (texto): 143/341/145; pie 30 px: 767; textos 40 px en 1 línea: 1520/1279/1067/1281 px.
- Cuatro tarjetas apiladas caben solo si: ícono (64) en la fila del título, texto a ancho completo en 2 líneas y el chip de estado a la derecha de la 2.ª línea (absolute, bottom-right, verificando que no solape). Bloque desde y=150; pie al final.

## Plan de ejecución (orden) — marcar al terminar cada ítem
0. [x] íconos nuevos descargados (voice-chat, visibility, monitoring, autorenew) y P7-metodologia-dsr-ANTERIOR.html guardado
1. [x] panel.css nuevo HECHO (sin cian; .ic.on-amber; .status.soft; justificado; font-synthesis:none)
2. [x] build-panels.mjs REESCRITO (processHtml, P8 origin [1370,0], todo RGBA, ríos por Range/getClientRects, contraste DOM, cursiva real CDP, chip-avoid P8). Sin probar aún con los HTML nuevos
3. [x] P4 HECHO (gen-p4.mjs; ríos 1.69× tras guionado minLeft=2 + afinador de ancho). Falta ver 5.º objetivo con --probar5
4. [ ] P5, P6 (3,3,3,3 / 3,3,6), P9 (tarjeta 9 igual), P13, P14 (6,6 / 3,3,3,3), P15 (hitos de ancho desigual)
5. [ ] P7 nueva (guardar vieja como P7-metodologia-dsr-ANTERIOR.html ANTES de sobrescribir)
6. [ ] P8 nueva
7. [ ] P10, P11, P12
8. [ ] expected.json/notes.json/alt.py/contrast.py/verify.py/ocr-check.py/contact.py/layers-check.py/geometry.mjs actualizados
9. [ ] 02-direccion-de-arte.md §2 sin cian
10. [ ] verificaciones + _contacto.jpg vista + informe
Decisiones: Institucional de P5 queda literal «(SENA, 2026)» (03 dice «Resto sin cambio») → avisar incoherencia con P6 «PETIC SENA (2023-2026)». P4 banda general y P15 «Limitaciones» siguen navy (tarjetas de contraste ya existentes) → avisar. Hito 1 de P15 deja el ámbar (solo «En curso»/«Por medir»).

## Estado 2.º intento (guardado)
- build-panels.mjs ya mide: justificado (peor caso), contraste DOM, cursiva real, paréntesis. Comando: `node build-panels.mjs P4` etc.
- Si un panel falla por «justificado» → ajustar guionado (tools/textfilter.mjs minLeft/minRight) o afinador de ancho (padding-right por párrafo, ≤ 96 px) sin recortar texto.
- Orden pendiente: P5, P6, P9, P13, P14, P15 → P7 → P8 → P10, P11, P12 → tools de verificación → docs.

- [x] P4 y P5 HECHOS con el motor nuevo (P4 ríos 1.69×, P5 2.01×). Afinador de justificado = padding-right ≤160 px, interletrado ±1.6 %, espacio entre palabras hasta −8 % (sin añadir líneas).
- Siguiente: P6 (spans 3,3,3,3 / 3,3,6; subgrid; ia-rag clara) → P9 → P13 → P14 (3|5|4 en ambas hileras, alturas 476/390) → P15 → P7 → P8 → P10/P11/P12.

- P6: con subgrid alineado (header|fuentes|sistema) 4+3 mide ~996 px > 890. Lab de partición de hileras: /tmp/lab6b.mjs (mide pistas por ancho y busca spans). Etiquetas en renglón propio descartadas; usar run-in (rótulo al inicio del párrafo).
- OJO regla de seguridad: no escribir `.keys(` (coincide con *.key*) en comandos bash; usar Array.from.
- P6 DECIDIDO (lab6d): rejilla 3+2+2 con spans 4,4,4 / 6,6 / 4,8 (870 px alineado). Etiquetas run-in. Orden: dsr, requisitos, usabilidad / pwa, recordatorios / ia-rag, legal.
- [x] P6 HECHO (3+2+2, spans 4,4,4/6,6/4,8; justificado 1.76×; geometría OK). Siguiente: P9 → P13 → P14 → P15 → P7 → P8 → P10/P11/P12.
- [x] P9 HECHO (tarjeta 9 idéntica, 1.82×). P13 escrito y compilado (falta mirarlo). Siguiente: P14 (3|5|4, hileras 476/390) → P15 → P7 → P8 → P10/P11/P12 → tools de verificación/docs.
- BUG a evitar: en contenedores flex (.chip, .hd) el texto + <em> se separan por `gap`; envolver el texto del chip en <span class=tx>. P13 corregido (sin hilo punteado: solo asomaba en las rendijas).
- textfilter: minRight=4 y la última palabra del párrafo no se guiona. P14 escrito (spans 3·5·4 en ambas hileras, alturas 480/386) y OK. Siguiente: P15 → P7 → P8 → P10/P11/P12.
- [x] P15 HECHO (hito 4 id hito-4-mejora, ic autorenew; hitos con columnas 1fr 1.5fr 1fr 2.4fr 1fr). Siguiente: P7 nueva → P8 → P10/P11/P12 → tools → docs.
- [x] P15 reajustado y mirado. Siguiente: P7 nueva (atrib x3 / título+cita Hurtado / 3 pasos con flechas / Muestra; subgrid de pasos) → P8 → P10/P11/P12 → tools → docs.
- P7 nueva escrita (P7-metodologia.html) y compila; medido: atributos 291 px (3 líneas en Mixto) → total 914 > 890. Corrigiendo: ícono en la fila del rótulo, contenedor flex space-between.
- [x] P7 nueva compila (atributos 258, título 64, pasos 351, muestra 136; space-between en .col). Falta mirarla. Siguiente: P8 → P10/P11/P12 → tools → docs.
- textfilter: las dos últimas palabras de cada <p> se unen con NBSP (sin viudas). P7 mirada OK. Siguiente: P8 → P10/P11/P12 → tools → docs.

## v3b — REANUDACIÓN (instrucciones nuevas del autor; este bloque manda sobre lo anterior)
Regla nueva: el contenido arranca en y≈12 y llena los 1080 px (la «esquina libre del logo» se ELIMINA: el logo termina en y≈1,25 in y la ZC arranca en 1,55 in).
Lados: se mantienen 40 px. P13 sigue sin tocar la franja superior de 500 px (video V5).
Viudas: última línea de párrafo justificado ≥ 8 caracteres; ningún corte de palabra con fragmento < 3 letras (preferencia: izquierda ≥ 4); `hyphenate-limit-chars: 7 4 3`.
Backup de v2 hecho por el autor: build/panels_v2_backup_20261027/. ids previos: tools/ids-previos.json.
Orden de trabajo (marcar al terminar):
 [x] a. HECHO: textfilter 7·3·3, build mide viudas/fragmentos/estados; afinador con ensanche negativo y ws hasta −12 %
 [x] b. P4 HECHO (12→1068, 1.74×, viudas OK)
 [x] c. P5 DECIDIDO 2+3 (tools/gen-p5.mjs 23, cuerpo 42 px): 3+2 dejaba Técnica en 5 líneas con 2.24× (> 2.2) y «oportunay»; 2+3 → 1.95×, min 0.85×, 4 líneas máx. Orden de capas intacto.
 [~] d. P6 OK; P9/P14/P13/P15/P7 a alto completo ya aplicados (falta P7: «Reuniones…» 2.5× por medición defectuosa).
 [x] e. P8 HECHO (estados en su propia línea, 241 px por tarjeta, gap 14, pie al final)
 [x] f. P10, P11, P12 HECHOS y mirados (claros, RGBA, sin cian/navy; ids/orders previos)
 [x] g. HECHO: expected.json, notes.json, alt.py, contrast.py, verify.py, geometry.mjs, ids-diff.py. (pendiente de ejecutar) tools: expected.json, notes.json, alt.py, contrast.py (desde report JSON), verify.py, ocr-check.py, geometry.mjs, layers-check.py, contact.py (posición real), cian
 [~] h. 02-direccion-de-arte.md HECHO (sin cian, §6 reglas v3); falta ALT-TEXTOS.md + CONTRASTE.md (se regeneran con tools)
 [ ] i. verificación completa + _contacto.jpg mirada + informe
- build: justificado ahora se mide contra el espacio NATURAL de la fuente y rechaza espacios cerrados < 0.8× (bug visto: «oportunay»). Afinador: ws hasta −9 %.

## HALLAZGO IMPORTANTE (instrumento) — no repetir
- `Range.getClientRects()` por carácter está DESPLAZADO tras un guion de fin de línea (hyphens:manual + U+00AD): 'e' sale con el rect del guion y todo lo siguiente va corrido. Captura /tmp/dbg7-render.png confirma el render real.
- Solución en curso: textfilter envuelve cada sílaba en <span class="y"> y cada espacio (incl. NBSP) en <span class="s">; build-panels mide con getBoundingClientRect de esos spans (exacto).
- P7 «Reuniones con el área de Bien-/estar al Aprendiz: procesos,/usuarios…»: línea 2 realmente suelta (~4×) → hay que corregirla con medición correcta.
- Medición por spans (y/s) implementada y probada en P7 (1.67×). Siguiente: reconstruir TODOS con la medición nueva (P4,P5,P6,P9,P13,P14,P15), luego P8 (chips), P10, P11, P12.
- OJO seguridad: tampoco escribir `process.env` en bash (coincide con *.env*). gen-p5 ahora toma el cuerpo como 3.er argumento: `node tools/gen-p5.mjs 23 40`.
- P8 reescrito (estados en su propia línea, alto completo). Siguiente: mirar P8 → P10, P11 (gen-p11.mjs), P12 → tools → docs.
- DEFECTO visto en P8: el afinador estrechaba párrafos hasta 232 px → bordes derechos desiguales. Nueva estrategia: candidatos ordenados por «intervención» (|pad|≤24 primero), duras: ratio≤2.0, min≥0.85, última≥8, fragmentos≥3; blanda: izq≥4; luego escalar. Registrar pad usado por párrafo (informe).
- [x] P14 DECIDIDO: cuadrícula 3×2 de tercios IGUALES (se probaron 3·5·4, 4·4·4, 3·4·5, 4·5·3, 2·5·5; solo 4·4·4 cumple todo: 2.06×). Afinador por intervención mínima (pad 0 en la mayoría). Siguiente: P10, P11 (gen-p11.mjs), P12.
- DEFECTOS vistos en P14 (captura del autor): (1) sombra de tarjeta recortada en el borde inferior del lienzo → sombras compactas `0 2px 10px` (caben en 12 px de margen); (2) contenido centrado verticalmente desalineaba títulos en una misma hilera → alinear ARRIBA en P7 (.atr), P9 (.mod), P14 (.im). Pendiente tras eso: P10, P11 (gen-p11), P12.
- [x] P14 FINAL: 3×2 de tercios iguales, alineado arriba, sombras compactas (2px/10px), 2.06×. Siguiente: P10 → P11 (gen-p11.mjs) → P12 → tools → docs → verificación.
- [x] P10 HECHO y mirado (claro, verde, 1.96×, ids intactos; pilares 206 px en y=386/616/846). Siguiente: P11 (gen-p11.mjs), P12.
- [~] P11 reescrito y compila (19 ids/orders). HALLAZGOS al mirarlo: (a) tools/preview.py, contact.py, verify.py, ocr-check.py, layers-check.py aún pintan P10/P11 sobre NAVY → corregir a blanco/onda; (b) «frag-/mentos» sin guion visible (¿guion no se dibuja con spans <span class=y> + SHY? probar con y sin text-wrap:balance); (c) flecha-3-4 tapada por la tarjeta 4 → mover el <span class=elbowar> después del 2.º <ol>.
- CAUSA hallada del guion invisible («frag/mentos»): `text-wrap: balance` anula el guion dibujado y estira la línea (prueba /tmp/hy-vis.png). NO usar text-wrap:balance en ningún panel. P11: quitado; flecha-3-4 movida tras la 2.ª fila y girada 90°.

## Pendiente tras paneles (g, h, i)
 - g. tools: expected.json (textos literales 03/04), notes.json, alt.py, contrast.py (desde _dist/*.report.json), verify.py (alfa top/bottom, P13 franja 500, OCR, prohibidos, cian píxeles+CSS), geometry.mjs (selectores por panel + P8 + P4), layers-check.py (ya sirve)
 - h. 02-direccion-de-arte.md §1/§2/§5 (cian, navy IA, regla esquina) ; ALT-TEXTOS.md ; CONTRASTE.md
 - i. build completo, verificaciones, _contacto.jpg (mirar), tabla de ids vs backup build/panels_v2_backup_20261027, informe
- [x] g (parcial): expected.json, notes.json, alt.py ESCRITOS. Falta: contrast.py (desde _dist/*.report.json), verify.py completo, geometry.mjs (selectores), ids-diff.py, ocr-check.py (saltar claves '_'), luego build completo + verificación + contacto + informe.
- AHORA: build completo `node build-panels.mjs` → `node tools/geometry.mjs` → `python3 tools/verify.py` → `python3 tools/contrast.py` → `python3 tools/alt.py` → `python3 tools/layers-check.py` → `python3 tools/ids-diff.py` → `python3 tools/contact.py` (mirar) → detect → informe.
- Build completo OK (12 paneles). geometry.mjs OK (7 paneles), layers-check OK (<0.05/255). contrast.py arreglado (sample SVG). Siguiente: contrast → alt → verify → ids-diff → contact → detect → informe.
- contrast 63/63 OK; alt.py OK (12 paneles); ids-diff vs respaldo del autor: 0 cambios en los 12 paneles. Siguiente: verify.py → contact → detect → ids vs baseline v2 previo (ids-previos.json) → informe.

## Estado de la verificación (primera pasada completa)
- verify.py: TODO OK salvo 2 fallos: (1) P10 contenido arranca en y=21 (>16) → subir contenido 8 px; (2) P12 «píxeles cian» = franjas de suavizado de subpíxel de las capturas reales (colores 94,175,226 etc., NO cian de paleta) → copias limpias en build/assets/capturas/ (tools/clean-captures.py: desatura los píxeles de matiz fuera de 70–180°); originales intactos. P11 acaba en y=1039 → bajar chips/cita ~25 px.
- Resultados clave: DOM 100 % literal en 12 paneles; OCR global 97.2 %; prohibidos 0; cian en archivos 0; paréntesis 29=29; capas <0.11/255; geometría OK; contraste 63/63; ids = respaldo del autor.
- Capturas limpias creadas (build/assets/capturas/, tools/clean-captures.py) y P12 las usa vía {{cap:}}. P10 .que top 4; P11 shell 814, chips 858, cita 1002. Siguiente: rebuild P10 P11 P12 → verify → contact → detect → informe.
- build: comprobación DOM de márgenes verticales relajada a ±8 px del lienzo (cuadro en línea > glifos); el control real es el alfa (verify.py: arranque y ≤ 16, P13 ≥ 500).
- verify.py: TODO OK (12 paneles; P12 con capturas limpias → 0 px cian; P10 arranca y=13). Siguiente: contrast/alt finales → contact.py → MIRAR → detect → ids vs baseline v2 previo → informe.

## Observaciones al MIRAR _contacto.jpg (miniatura) — pendientes de pulir
- Zonas vacías dentro de tarjetas: P5 fila superior (Técnica/Social), P7 tarjetas de atributos, P14 fila inferior, P15 Limitaciones, P11 centro de los pasos.
- Plan: P5 hileras .78fr/1fr; P7 valores clave a 72 px (Aplicada/Inductivo/Mixto) y hileras flex; P14 ícono 124/h3 68; P15 Limitaciones 58 px; P11 ícono 116 y numeral 76.
- Detect: 0 hallazgos + 1 aviso P7 (jerarquía tipográfica plana) → se resuelve con los valores clave a 72 px.
- DECISIÓN P5: cuerpo 42 px, hileras .78fr/1fr (node tools/gen-p5.mjs 23 42). Aplicando pulido de vacíos: P7 palabra clave 72 px (Aplicada/Inductivo/Mixto), P14 ic 120/h3 66, P15 Limitaciones 58 px, P11 ic 104/numeral 72, P13 títulos 54 y hilera 408. Luego rebuild completo + verify + contact (mirar).
- Pulido aplicado (build completo OK) salvo P14: ic 120/h3 66 desborda Académico/Social → calibrar (ic 108, h3 62, padding 22).
- P14 calibrado (ic 108, h3 62; geometría OK). SIGUE: ids-diff con 2 líneas base → build final → geometry/layers/verify/contrast/alt/contact → MIRAR → detect → informe.
- BUILD FINAL OK (12/12, geometría OK). Ahora: layers-check → verify → contrast → alt → ids-diff → contact (MIRAR) → detect → informe.
- verify.py TODO OK con build final (12 paneles; OCR 96.3 %; paréntesis 29=29; 0 prohibidos; 0 cian). Falta: contact.py → MIRAR → ids-diff (2 líneas base) → detect → informe final.

## Defectos vistos en la hoja de contacto FINAL (miniatura) — corregir y repetir verificación
 1. P13: h3 de tarjetas b/c a 54 px = 5 líneas, «normativa» pegada al borde inferior → 50 px (mi chequeo 'sobresale-de-tarjeta' no lo detectó: revisar por qué).
 2. P9: hilera 2: «Contactos de emergencia» en 2 líneas desalinea su texto → .mod .hd min-height 108.
 3. P14: hileras .. top 1.15fr / bottom .85fr (Académico justo arriba, vacío abajo).
- CAUSA P13: tarjeta ia-local crece a 465 px (>408) → cardBottom 1029 > chip top 984 = SOLAPE real. Arreglos en curso: P13 h3 50 px + grid-template-rows 408px; P9 badge numérico absoluto (título de 1 línea siempre); P14 hileras 1.1fr/.9fr; NUEVO chequeo en build: solape entre elementos [data-layer] (salvo contención y ids flecha/hilo).
- tools/overflow.mjs (permanente): ningún texto puede salirse de su tarjeta (tol. 2 px) + aviso de texto «pegado» al borde (<10 px). Integrado en build-panels.mjs (falla el build) y standalone: `node tools/overflow.mjs`.
- P13: rejilla 7/3/2 (fila 540–960, chip ámbar 984); P15: hitos 330/480/300/800/340, .cons 600, .nxt 636, .steps 740. Build sin PROBLEMAS; overflow 0.

## v3c — corrección de los 2 defectos (P13 y P15) y verificación final
- P13: rejilla 7/3/2 (sistema 7 col, ia-local 3, documentacion 2), fila de y=540 a 960, chip ámbar a 984; h3 48 px, cuerpo 40 px. Cajas: sistema x0 w1447 · ia-local x1374 w665 · documentacion x1967 w459 (y=492 h=516 con margen).
- P15: hitos con anchos desiguales 330/480/300/800/340 (x = 0/346/850/1174/1998, y=692, h=362): el hito 4 ocupa 3 líneas dentro de su columna y no alcanza al 5. .cons 600, .nxt 636, .steps 740.
- Herramienta nueva permanente: tools/overflow.mjs (texto fuera de su tarjeta, tol. 2 px + aviso de texto a <10 px del borde) integrada en build-panels.mjs; 12/12 paneles sin desbordamiento.
- HALLAZGO: gen-p4.mjs y expected.json habían sido editados fuera de esta sesión para poner 5 objetivos por defecto (el 5.º, «Aplicar la solución en el piloto…», NO está en el guion literal 03-ajustes §Diap. 4). Puesto el default en 4 (encargo vigente) y el 5.º queda como variante opt-in (--con5 → _P4-prueba-5.html, nunca compila) y anotado en expected.json como _variante_P4_cinco.
- Verificación final: build 12/12 sin PROBLEMAS · overflow 0/0 en 12 · capas <0.11/255 · ids = respaldo del autor (0 cambios) · contraste 63/63 · prohibidos 0 · cian 0 · paréntesis 29=29 · OCR 97.1 % · geometry OK · detect 0 hallazgos.
- build: el afinador ahora penaliza los párrafos de más de 3 líneas (×8 por línea) y prueba interletrados hasta −0,024 em → el cuerpo de «sistema» (P13) pasa a 3 líneas sin cambiar de ancho.


## v3d — corrección de los 2 defectos de estilo (cortes de palabra) · ESTADO FINAL
- Regla de guionado endurecida: `hyphenate-limit-chars: 7 6 5` (≥ 6 letras a la izquierda, ≥ 5 a la derecha) en tools/textfilter.mjs + panel.css.
  Con 5/4 seguían apareciendo «herra-/miento» y «solu-/ción» (3 a la derecha). Ahora: «herram-/iento», «instruc-/tores», «solución» intacta.
- Rejillas reajustadas para que el texto siga entrando (sin bajar de 40 px ni recortar):
  · P4: 12 columnas → 5+7 arriba (objetivos 1 y 2) + 4+4+4 abajo (3, 4 y 5) [el guion (§Diap. 4) ya fija 5 objetivos].
  · P5: bento de 3 hileras (Técnica a todo el ancho + Social/Institucional + Investigativa/Económica), orden narrativo intacto.
  · P14: bento de 3 hileras en zigzag 4·8 / 8·4 / 4·8 → Académico y Social en 3 líneas.
  · P15: hitos 330/480/300/860/280 px + 28 px de margen derecho en el texto → 52 px de aire entre el hito 4 y el 5.
- Build: «justificado adaptativo»: si un párrafo no baja de 2,0× tras el ajuste, se alinea a la izquierda (nada de ríos) y se registra.
  Alineados a la izquierda por decisión propia: 4 (P4 esp-5, P9 dos descripciones, P15 hito 2). Con clase .cap (rótulos/valores): P6 (7 pastillas), P7 (3 pasos), P11 (3 rótulos de paso), P15 (3 rótulos de hito).
- Herramienta nueva: tools/cuts.mjs (lista TODOS los cortes con letras a cada lado y marca los que violan la regla).
- RESULTADO: build 12/12 sin PROBLEMAS · desbordamiento 0/0 en 12 · cortes 43, ninguno viola la regla (los 5 que se ven en el render son 6/8, 6/5, 7/5, 7/6, 7/5) · peor espaciado 1,96× · contraste 63/63 · OCR 99,1 % · capas < 0,11/255 · geometría OK · detect 0 hallazgos.
- IDs: no se cambió ningún id existente; P4 suma `esp-5` porque 03-ajustes §Diap. 4 ya define 5 objetivos (decisión del autor, 09:00) y el generador lo reflejaba. Los chips pasan de order 7 a 8.
