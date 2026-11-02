#!/usr/bin/env python3
"""Genera build/video/INDEX.md con las medidas reales (ffprobe) y los textos alternativos (es-CO)."""
import subprocess, json, os
H = os.path.dirname(os.path.abspath(__file__)); V = os.path.abspath(os.path.join(H, '..', '..', 'build', 'video'))
meta = {
'V1': ('hero-portada', 'bucle', 'Diap. 1 · Portada',
 'Sobre fondo blanco flotan cinco nodos grandes (dos azul marino y tres verdes) y unas dieciséis esferas pequeñas en tonos de verde, unidos por hilos finos verdes. Los nodos se acercan, los hilos se convierten en un trazo grueso azul marino y la red forma el isotipo de BienestarPro: una letra B hecha de curvas con cinco nodos. Pulsos que van del verde al verde profundo se expanden desde los nodos y un destello verde recorre la B. Después la figura se deshace y vuelve a la red dispersa, en bucle. No contiene texto.'),
'V2': ('caos-a-sistema', 'una vez', 'Diap. 2 · Introducción',
 'Sobre fondo blanco caen y quedan desordenadas ocho hojas inclinadas: hojas de cálculo (verde claro), formularios (blanco con borde azul), burbujas de chat (azul marino) y notas adhesivas (gris claro). Se alinean en una fila de cuatro, unidas por un hilo verde, y entran a una tarjeta que crece hasta convertirse en el tablero de BienestarPro. El tablero muestra el isotipo y el nombre «BienestarPro» arriba y once mosaicos idénticos, con un ícono blanco en un círculo verde: Administración, Fichas por jornada, Notificaciones, Contactos de emergencia, Noticias y campañas, Encuestas, Reuniones y agenda, Informes e IA Local. Termina en reposo con ese tablero.'),
'V3': ('arquitectura-flujo', 'bucle', 'Diap. 9 · Arquitectura',
 'Diagrama de arquitectura sobre fondo blanco, con paquetes de luz que recorren las conexiones. Fila superior, de izquierda a derecha: «PWA, React 19» → «API modular, NestJS» → «PostgreSQL, RLS por centro» (arriba) y «Redis + BullMQ, colas» (en la fila central) → «Hub de notificaciones, outbox» → tres canales: «Correo, operativo» en trazo sólido, y «WhatsApp» y «Push», ambos en trazo punteado con la etiqueta «adaptador conectable». Abajo, dentro de un recuadro punteado azul marino llamado «Frontera local»: «Servicio de IA, Python · FastAPI», conectado en ambos sentidos con la API, con «Modelo local, Ollama» y con «pgvector, índice vectorial». Los hilos de gestión son azul marino con paquetes verdes; la consulta de IA va por un cable verde profundo. A la derecha, una leyenda: Gestión y notificaciones; Consulta de IA local; Operativo; Adaptador conectable.'),
'V4': ('ia-local-demo', 'una vez', 'Diap. 11 · Aplicación de IA Local',
 'Sobre un fondo claro con la onda sutil de la plantilla, una ventana de chat blanca de borde fino, con acentos verdes, titulada «Asistente de IA Local» y, siempre visible arriba a la izquierda, el rótulo «Simulación con datos sintéticos». Escena 1: la persona pregunta «¿Cómo convoco a una reunión con los voceros de ficha?» y el asistente responde escribiendo tres pasos: 1 «Abre Reuniones y agenda en el menú.», 2 «Crea la convocatoria y selecciona a los voceros.», 3 «Envía la convocatoria y revisa las confirmaciones.», cada uno con una etiqueta verde de cita «Manual · Reuniones y agenda». Escena 2, «Clasificar un mensaje»: el mensaje «No me llegó el aviso de la reunión» se analiza y recibe las etiquetas «Tema: Notificaciones» y «Tono: Queja». Escena 3: un ícono de wifi aparece tachado junto al texto «Funciona sin internet», y el asistente sigue respondiendo: «Sigo respondiendo con los manuales guardados en este equipo.» Termina en reposo en esta escena.'),
'V5': ('cifras', 'una vez', 'Diap. 14 · Resultados parciales',
 'Seis tarjetas grises en una fila que ocupa todo el ancho, cada una con un ícono en un círculo azul marino con aro verde, unidos por un hilo verde, y un contador grande que sube desde 0 hasta su cifra con su rótulo debajo: 11 módulos; 57 requisitos funcionales; 53 casos de uso; 57 historias de usuario; 14 requisitos no funcionales; 18 decisiones de arquitectura (ADR), donde la sigla ADR va en cursiva y los paréntesis en redonda. Termina en reposo con las seis cifras completas.'),
'V6': ('cierre', 'bucle', 'Diap. 18 · Gracias',
 'Diapositiva de cierre verde de la plantilla SENA, con su logo SENA arriba al centro, la palabra «GRACIAS» en el centro y el pie institucional (redes sociales, www.sena.edu.co y líneas de atención) abajo, todos intactos. Sobre el verde, en los bordes laterales y en la franja superior, una red de nodos y hilos blancos translúcidos, muy sutil, se mueve despacio. Los elementos de la plantilla no se tapan ni se alteran.'),
'V7': ('diagnostico-inicial', 'una vez', 'Diap. 8 · Diagnóstico inicial',
 'Sobre un fondo claro con la onda sutil de la plantilla, tres escenas ilustrativas. En la parte inferior se mantiene fijo el rótulo «Representación ilustrativa · elaboración propia a partir de la reunión con el área». Escena 1, «Proceso anterior»: tres siluetas geométricas sin rostro, rotuladas «Funcionarios», «Instructores» y «Aprendices», y entre ellas cuatro herramientas dispersas (una nota adhesiva, un chat, un formulario en papel y una hoja de cálculo) unidas a las siluetas por hilos que se cruzan. Escena 2, «Diagnóstico»: las herramientas se ordenan en una línea de cuatro tarjetas unidas por flechas verdes: «Reunión» (estado «Realizada»), «Entrevistas» y «Observación» (estado «Instrumento elaborado» en ambas) y «Línea base» (estado «Por medir», en ámbar); cada estado lleva ícono y palabra. Escena 3, «Hallazgos preliminares»: cuatro tarjetas, «Información dispersa», «Avisos tardíos», «Gestión manual» y «Conocimiento sin organizar», se encienden una a una en verde y sus hilos convergen en una tarjeta azul marino con el isotipo y el texto «Requisitos de BienestarPro». Termina en reposo con esa composición. No contiene voz, personas reconocibles, fotos, citas, cifras ni nombres.'),
}
rows = []
for v, (n, mode, diap, alt) in meta.items():
    f = f'{V}/{v}-{n}.mp4'
    j = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', f], capture_output=True, text=True).stdout)
    s = j['streams'][0]
    rows.append((v, n, mode, diap, alt, s['width'], s['height'], float(j['format']['duration']), int(j['format']['size']) / 1048576, s['codec_name'], s['pix_fmt'], len(j['streams'])))
md = '''# Índice de piezas audiovisuales — Ponencia v2

Medidas con `ffprobe` sobre los MP4 generados. Todos: H.264 High, `yuv420p`, 30 fps, `+faststart`, **sin pista de audio** (`crf 20`; V4 y V7 con `crf 14` para que la costura con el fondo de la plantilla sea más fiel).
Cada video tiene su póster PNG del mismo tamaño (`<ID>-<nombre>-poster.png`): en las piezas «una vez» es el último fotograma (estado final completo); en los bucles es un fotograma representativo.
**Paleta única** (ajuste de la líder del semillero): navy `#00304D`, verdes `#39A900` y `#007832`, blanco, gris claro y ámbar `#FDC300` solo para estados («Por medir»). Ningún video usa colores fuera de esa paleta.

| ID | Archivo | Póster | Duración (ffprobe) | Tamaño | Resolución | Reproducción | Diapositiva |
|---|---|---|---|---|---|---|---|
'''
for r in rows:
    md += f'| {r[0]} | `{r[0]}-{r[1]}.mp4` | `{r[0]}-{r[1]}-poster.png` | {r[7]:.3f} s | {r[8]:.2f} MB | {r[5]} × {r[6]} | {r[2]} | {r[3]} |\n'
md += '\n## Texto alternativo (es-CO)\n'
for r in rows:
    md += f'\n### {r[0]} · {r[1]} ({r[2]}, {r[5]} × {r[6]} px)\n\n{r[4]}\n'
md += '''
## V7 · Del proceso anterior a los hallazgos (nuevo)

- **Posición en la diapositiva 8:** x 0,60 in, y 2,00 in, 6,60 × 4,95 in (1320 × 990 px a 200 ppi). El fondo del video es el recorte exacto de `image4.png` de la plantilla en esa posición (2880 × 1620 px = 13,333 × 7,5 in, es decir 216 px/in: caja de origen 129,6 → 1555,2 × 432,0 → 1501,2 px, remuestreada a 1320 × 990). El fondo de la diapositiva 8 del archivo del autor (`image6.png`) es idéntico a `image4.png` (diferencia 0). Reproducible con `python3 src/video/prep-bg.py`.
- **Escenas:** 0–6 s «Proceso anterior» · 6–12 s «Diagnóstico» · 12–18 s «Hallazgos preliminares». El último fotograma (18 s) es el póster.
- **Estados de la escena 2** (igual que los chips del panel P8): «Realizada», «Instrumento elaborado» (×2), «Por medir». Se incluyen para no sugerir que ya se aplicaron entrevistas u observaciones. Si el autor prefiere quitarlos, basta `SHOW_STATUS = false` en `V7-diagnostico-inicial.js`.
- **Íconos de los nodos** (Material Symbols, mismo set que `build/assets/icons/`): Reunión = groups · Entrevistas = forum · Observación = document_search · Línea base = bar_chart. El panel P8 aún no existía al producir el video: si usa otros íconos, se cambia el nombre en `TOOLS[].nicon`.
- **Rótulo fijo** de 26 px, visible los 18 s. No hay voz, rostros, fotos, citas atribuidas, cifras, nombres de personas ni logos de terceros.

## Notas para el ensamblado

- **V4 y V5** no llevan marca de agua ni nombres de modelo, tiempos ni porcentajes. V4 es una simulación rotulada; V5 usa solo las cifras de `00-hechos-y-alcance.md` §4.
- **V4** mide 1360 × 856 px y va en x 0,60 in, y 1,95 in (6,80 × 4,28 in) de la diapositiva 11. Su fondo es el recorte exacto de `image4.png` en esa posición, de modo que la costura con el fondo claro de la diapositiva es invisible (ver la verificación de costura en el informe). Las escenas duran 7,4 s, 4,6 s y 4 s. Los tres pasos de la respuesta y la frase «Sigo respondiendo con los manuales guardados en este equipo.» son contenido de simulación pendiente de revisión por el autor.
- **Cursiva y justificado en los videos:** el único texto con paréntesis es el rótulo de V5 «decisiones de arquitectura (*ADR*)»: contenido en cursiva real (Work Sans Italic), paréntesis en redonda. Los dos únicos textos de varias líneas con aspecto de párrafo (la pregunta de V4 y la respuesta final de V4) van justificados con la última línea a la izquierda. Los rótulos cortos apilados (V2, V3, V5) son etiquetas, no párrafos.
- **V5** mide 2426 × 500 px (ancho de la zona de contenido a 200 ppi): cifras de 150 px y rótulos de 38 px.
- **V3** mide 1920 × 856 px: títulos de caja de 32 px y etiquetas de 30 px (≈ 14 pt al colocarlo a 12,13 in de ancho).
- **V6** reproduce la imagen `image5.png` de la plantilla escalada a 1920 × 1080 como base. Dentro de la máscara de exclusión (texto «GRACIAS», logo SENA y toda la franja del pie desde y = 776, con contenido dilatado 24 px; 34,8 % del cuadro) los PNG renderizados son idénticos a la plantilla (diferencia media 0 en los 180 cuadros). En el MP4 la compresión H.264 introduce una diferencia media de ≈ 4 (sobre 255) y un corrimiento del verde plano de 2 a 3 niveles; no se aprecia. Puede colocarse a pantalla completa como fondo de la diapositiva 18 y **no** debe llevar encima otra copia de «GRACIAS», logo o pie. El fondo de la diapositiva 18 del archivo del autor (`image128.png`) es idéntico a `image5.png` (diferencia 0), así que V6 puede sustituirlo tal cual.
- **Bucles** (V1, V3, V6): configurar «repetir hasta detener». **Una vez** (V2, V4, V5, V7): sin repetir; el último fotograma queda en pantalla.
- `V6-cierre_v1-opaco.mp4` y su póster son una versión anterior de V6 (fondo verde liso, sin plantilla). Quedó sustituida; no usar.
- Reproducibles con `python3 src/video/prep-bg.py` (fondos de V4 y V7), `python3 src/video/prep-v6.py 60` (base y máscara de V6) y `node src/video/build-video.mjs V1 … V7` (o `all`); verificación con `python3 src/video/verify.py`, `python3 src/video/verify-v6.py`, `python3 src/video/verify-extra.py` (costura, color y texto) y `node src/video/contraste.mjs`; este índice con `python3 src/video/gen-index.py`.
'''
open(f'{V}/INDEX.md', 'w', encoding='utf8').write(md)
for r in rows: print(r[0], r[9], r[10], f'{r[5]}x{r[6]}', f'{r[7]:.3f}s', f'{r[8]:.2f}MB', 'streams=', r[11])
