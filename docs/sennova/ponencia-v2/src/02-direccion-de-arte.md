# 02 — Dirección de arte y especificación de piezas

## 1. Concepto: "Del caos al sistema"

La historia visual de la ponencia es la **convergencia**: elementos dispersos (hojas, papeles, chats) se
conectan en una sola red ordenada, y de esa red nace una capa de inteligencia que corre localmente.

- **Motivo recurrente (uno solo):** *tarjeta redondeada + ícono en círculo + hilo de conexión*. Aparece en todos los
  paneles, en los videos y en el cierre. No usar barras de acento, subrayados bajo el título ni franjas laterales.
- **Ritmo:** todas las diapositivas de contenido comparten el mismo fondo claro con la onda de la plantilla. La IA Local **no** tiene
  fondo ni paleta propios (decisión de la líder del semillero, `03-ajustes-lider-semillero.md`): usa las mismas tarjetas y el mismo
  acento verde que el resto. Portada y cierre ya son de marca.
- **Tono:** institucional, cálido, tecnológico. Ni "startup" ni "informe".

## 2. Paleta (sale del tema de la plantilla; no inventar colores)

| Rol | Hex | Uso (peso visual) |
|---|---|---|
| Navy SENA (`dk2`) | `#00304D` (título: `#002C45`) | Títulos y **tarjetas de contraste** que ya existen (Técnica, Institucional, objetivo general, Limitaciones, Pregunta). Nunca como fondo de diapositiva |
| Verde SENA (`dk1`) | `#39A900` · profundo `#007832` · título `#029E0F` | **Único acento**: íconos, estados, numerales, hilos de conexión, segunda mitad del título |
| Superficie | `#FFFFFF` · `#F6F6F6` (`lt2`) | Fondos y tarjetas (≈ 25 %) |
| Ámbar (`accent4`) | `#FDC300` | Solo para estados «En curso» y «Por medir» (con ícono y palabra) |
| Morado SENA (`accent2`) | `#71127A` | Evitar; solo si un ícono lo necesita |
| Texto | `#202A19` sobre claro · `#FFFFFF` sobre navy/verde | Contraste mínimo **4,5 : 1** (WCAG AA) en todo texto |

El cian de la versión anterior **ya no existe en la paleta** (ni en paneles, ni en videos, ni en títulos). Verificar el contraste de cada par texto/fondo con un
cálculo (relación de luminancia), no a ojo: el build de los paneles lo mide en el DOM renderizado y regenera `src/panels/CONTRASTE.md`.

## 3. Tipografía

`DM Sans Bold` (títulos, cifras) y `Work Sans` (cuerpo): son las de la plantilla y ya están instaladas en esta máquina.
En PowerPoint del autor pueden no estar instaladas: por eso los **textos largos vivos** usan esas fuentes por nombre
(como hace la plantilla) y los **paneles rasterizados** llevan la fuente incrustada en la imagen. Tamaños mínimos en `01-guion`.

## 4. Imágenes

- **Ilustración vectorial plana**, trazo uniforme, esquinas redondeadas, 2 niveles de profundidad. Personas solo como
  siluetas o avatares geométricos. **Prohibido** usar fotografías de personas reconocibles (Ley 1581; D4).
- **Íconos:** Material Symbols vía MCP `google-design` (`icons_instructions` primero, luego `search_icons`); un solo estilo
  (redondeado, trazo 400, relleno 0), color heredado. Nunca emojis.
- **Capturas del sistema:** solo las listadas en `01-guion` (diap. 12), con marco de celular vectorial. Verificar por OCR.
- **Marca BienestarPro:** diseñar un isotipo sencillo (red de 4–5 nodos formando una "B" o un corazón de conexión), versión
  a color y versión blanca, en SVG y PNG de 1024 px. Alto máximo 0,99 in en la plantilla.

## 5. Piezas audiovisuales

| ID | Pieza | Diap. | Duración | Reproducción | Tamaño | Descripción de guion gráfico |
|---|---|---|---|---|---|---|
| V1 | Hero de portada | 1 | 8 s | bucle | 1500 × 990 px (≈ 5,0 × 3,3 in) | Nodos dispersos flotan, se conectan con hilos finos y forman el isotipo; pulso suave en tonos de verde SENA. Fondo transparente no es posible en MP4: usar fondo `#FFFFFF` |
| V2 | Del caos al sistema | 2 | 7 s | una vez | 1500 × 1080 px | Íconos (hoja de cálculo, formulario, chat, nota) caen desordenados; se alinean y entran a una tarjeta que se convierte en el tablero de BienestarPro. Termina en reposo legible |
| V3 | Arquitectura en flujo | 8 | 12 s | bucle | 1920 × 856 px | Diagrama de `01-guion` §8. Paquetes de luz recorren las flechas (verde SENA). Etiquetas legibles (≥ 24 px). Puede generarse con la skill `archify` y ajustarse a la paleta |
| V4 | Demo IA Local (simulación) | 10 | 16 s | una vez | 1360 × 856 px | Escenas de `01-guion` §10. Efecto de escritura, chips de cita, wifi tachado. Rótulo fijo "Simulación con datos sintéticos". Termina en la escena 3 en reposo |
| V5 | Cifras (contadores) | 13 | 6 s | una vez | 1920 × 500 px | Seis contadores suben de 0 a su cifra con *ease-out* escalonado; terminan en el estado final (que es el fotograma de póster) |
| V6 | Cierre | 17 | 6 s | bucle | 1920 × 1080 px | Red de nodos sutil sobre `#07AF06`/verde de la plantilla; deja la zona central libre para el texto "Gracias" |

**Reglas de movimiento:** 30 fps; curva *ease-out cúbica* (0,2–0,6 s por elemento), sin rebotes; sin parpadeos > 3 Hz;
bucles sin salto visible; el primer fotograma de los videos de "una vez" ya muestra un estado reconocible.
**Códec:** H.264 High, `yuv420p`, `+faststart`, **sin pista de audio**, ancho/alto pares; ≤ 6 MB cada video.
**Fotograma de póster:** un PNG por video (estado final representativo), porque LibreOffice y la versión impresa muestran solo el póster.

**Cómo producirlos (sugerido, sin imponer):** HTML + CSS/Canvas con una función `render(t)` determinista, captura cuadro a cuadro con
Playwright (`playwright@1.64` está en el `node_modules` del repo y Chromium en `~/.cache/ms-playwright`) y ensamblado con
`ffmpeg` (`libx264`). Así el resultado es reproducible y el código queda en `src/`.

## 6. Paneles estáticos

PNG con **transparencia** (el fondo claro con onda lo aporta la diapositiva), a 200 ppi, colocados en la zona de contenido (ZC: x 0,60 in · y 1,55 in).
Un panel por diapositiva: P4, P5, P6, P7, P9, P11, P12, P13, P14, P15 (2426 × 1080 px), **P8** (1056 × 1080 px, se coloca en x = 1370 px de la ZC)
y **P10** (1040 × 1080 px, en x = 1386 px). Los paneles son composiciones de tarjetas con el motivo común; **no** son tablas copiadas.

Reglas vigentes (v3):

- **Alto completo:** el contenido ocupa de y ≈ 12 a y ≈ 1068 px (el margen solo da cabida a la sombra). **No hay «esquina libre del logo»**: el logo
  SENA termina en y ≈ 1,25 in y la ZC arranca en y = 1,55 in, no colisionan. Márgenes laterales de 40 px. Única excepción: P13 deja libre la franja
  superior de 500 px (la ocupa el video V5).
- **Rejillas regulares:** bordes superior e inferior de cada hilera coinciden, `gap` idéntico en ambos ejes (24 px), columnas alineadas entre hileras o
  repartidas con spans claros. Sin huecos mayores que un `gap`.
- **Tipografía:** cuerpo ≥ 40 px, títulos de tarjeta ≥ 48 px, rótulos y chips de una o dos palabras ≥ 30 px, cifras y palabras clave ≥ 64 px
  (a 2426 px de ancho; 40 px = 14,4 pt). Los pisos se miden en el DOM renderizado (tamaño computado), no a ojo.
- **Texto corrido justificado** (`text-align: justify; text-align-last: left; text-justify: inter-word`) con guionado en español: el build inserta guiones
  suaves con patrones TeX (paquete `hyphen`) porque el guionado automático de Chromium corta mal («arquit-ectura»); `hyphens: manual`. Límites:
  palabra ≥ 7 letras y ≥ 3 a cada lado del corte (preferencia: ≥ 4 a la izquierda); última línea ≥ 8 caracteres; la última palabra no se guiona;
  espacio entre palabras ≤ 2,2 × el natural. Los rótulos de una o dos líneas (hitos, pasos de P11) se alinean a la izquierda.
- **Cursiva en lo que va entre paréntesis:** el contenido en cursiva real (Work Sans Italic / DM Sans Italic) y los paréntesis en redonda:
  `(<em>RLS</em>)`. El build lo aplica por filtro y falla si queda un paréntesis sin envolver.
- **Capas animables:** cada tarjeta lleva `data-layer` (orden narrativo) y `data-id` (estable, lo usan las animaciones del autor). El build exporta
  `build/panels/<ID>/` con una capa PNG por elemento, `<ID>-base.png` y `layers.json`.
- Ejemplos de referencia (`build/assets/ref-*.jpeg`) → qué imitar: encabezado ilustrado, columnas con jerarquía clara, ícono en círculo por ítem,
  franja de síntesis al pie. Qué evitar: texto diminuto, logos aliados saturados, bloques de relleno.

## 7. Accesibilidad y entrega

- Cada imagen, panel y video lleva **texto alternativo** (`descr`) con el contenido completo.
- Todo el texto de un panel rasterizado debe estar **también** en las notas del orador.
- Orden de lectura lógico; sin información transmitida solo por color.
- Metadatos: título `BienestarPro — Ponencia (SENA GC-F-004 v2)`, autor `Nelson Fabián Gallego Sánchez`, idioma `es-CO`.
- Tamaño final del `.pptx` ≤ 60 MB.

## 8. Puertas de calidad (todas obligatorias)

1. `python scripts/office/validate.py <pptx> --original <plantilla>` sin errores nuevos.
2. Renderizado completo (`soffice` → PDF → PNG) y **revisión de las 17 imágenes**; sin desbordes, solapes ni texto cortado.
   Si las imágenes no son legibles por el visor, verificar con OCR (`tesseract -l spa`) y con comprobaciones geométricas por código.
3. Barrido de **términos prohibidos** (`00-hechos-y-alcance.md` §2) en: texto de diapositivas, notas, texto alternativo, OCR de cada
   panel y de cada fotograma de póster y cuadros muestreados de cada video. Resultado esperado: 0 coincidencias.
4. Coherencia de cifras: las cifras del texto, de V5, de P13 y de las notas coinciden con `00-hechos-y-alcance.md` §4.
5. Contraste AA calculado para cada par texto/fondo.
6. Cada referencia de la bibliografía está citada; cada cita está en la bibliografía.
7. `npx impeccable detect` sobre los HTML fuente de paneles/videos: 0 hallazgos (o hallazgos justificados por escrito).
8. Se abre sin reparación: validar con `python-pptx` y `soffice`. Videos incrustados con `autoplay` y `p:timing` correctos.
