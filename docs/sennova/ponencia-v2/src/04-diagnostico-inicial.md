# 04 — Diapositiva 8 · Diagnóstico inicial

## Qué pidió el autor y qué se puede hacer con honestidad

El autor necesita justificar esta diapositiva: en la reunión con el área **no le compartieron fotos ni documentos** de cómo se hace hoy el
proceso, y el objetivo específico 1 habla de «entrevistas, observación y una línea base de indicadores». Sugirió «un video interactivo muy
general de Bienestar al Aprendiz hablando sobre este tema».

**Límite que se respeta:** no se crea ningún video, voz, avatar ni cita que haga parecer que personal de Bienestar al Aprendiz dijo algo que no
dijo. Eso sería un testimonio fabricado de una dependencia real; la líder del semillero o un jurado pueden preguntar por él y no habría origen
que mostrar. Tampoco se inventan cifras, fotos ni documentos del área.

**Lo que sí justifica la diapositiva (todo verificable en el repositorio o en lo que el autor afirmó):**

1. Un **video animado (V7)** de motion graphics, en voz del autor, que muestra **cómo se hizo el diagnóstico** y a qué hallazgos preliminares llevó.
   Rotulado de forma permanente: «Representación ilustrativa · elaboración propia a partir de la reunión con el área». Sin personas, sin voz.
2. Cuatro **tarjetas con los instrumentos del diagnóstico** y su estado real, que aparecen con clic (el patrón de animación del autor).
3. Los **hallazgos preliminares** son los cuatro cuellos de botella que el autor ya expone en la diapositiva 3; aquí se muestran como resultado
   del diagnóstico, sin cifras.

## Texto (literal)

**Título (texto vivo, mismo estilo que los demás):** `Diagnóstico inicial` (el autor dejó «Diagnostico»: se corrige la tilde).

**Subtítulo de contexto (texto vivo, 16 pt, justificado, debajo del título):**
«Objetivo específico 1: diagnosticar el proceso actual con entrevistas, observación y una línea base de indicadores.»

**Panel P8 (columna derecha, 4 tarjetas con ícono, título, texto y chip de estado):**

| # | Título | Texto | Chip |
|---|---|---|---|
| 1 | Reunión con el área | Levantamiento de procesos, usuarios y necesidades de Bienestar al Aprendiz. | Realizada |
| 2 | Entrevistas semiestructuradas | Guion por actor: funcionarios, instructores, voceros y aprendices. | Instrumento elaborado |
| 3 | Observación directa | Ficha para registrar cómo opera el área en el día a día. | Instrumento elaborado |
| 4 | Línea base de indicadores | Comunicación, población y satisfacción; se mide antes del piloto. | Por medir |

Chips: «Realizada» verde · «Instrumento elaborado» verde claro con ícono de documento · «Por medir» ámbar. Todos con ícono y palabra (no solo color).
Pie del panel (rótulo de 30 px): «Elaboración propia a partir de la reunión con el área».

**Verificación en el repositorio:** `docs/00-discovery/01-guion-entrevistas.md` (guion por actor) · `02-plantilla-observacion.md` (ficha) ·
`05-baseline-metricas.md` (indicadores: comunicación C1–C4, población P1–P3, satisfacción S2 se conservan; los de refrigerios y portátiles se retiran) ·
`09-consentimiento-informado.md`.
**Aviso para el autor:** el guion de entrevistas y la ficha de observación **aún contienen secciones de los módulos retirados**
(refrigerios, cafetería, portería). Hay que recortarlos antes de aplicarlos; la diapositiva dice «elaborado», no «listo para aplicar».

## Video V7 «Del proceso anterior a los hallazgos» (1320 × 990 px, ≈ 6,6 × 4,95 in, 18 s, una vez)

Fondo: recorte exacto de `image6.png` de la plantilla en la posición donde se coloca el video (costura invisible), como se hizo con V6.
Paleta: la común (navy, verde, blanco, ámbar solo para «Por medir»). **Sin cian.** Rótulo fijo y legible (≥ 24 px) durante todo el video:
«Representación ilustrativa · elaboración propia a partir de la reunión con el área».

- **Escena 1 (0–6 s) · El proceso anterior.** Tres siluetas geométricas (funcionarios, instructores, aprendices) y, entre ellas, íconos de hoja de cálculo,
  formulario en papel, chat y nota adhesiva unidos por hilos que se cruzan. Rótulo de escena: «Proceso anterior».
- **Escena 2 (6–12 s) · Cómo se hizo el diagnóstico.** Los hilos se ordenan en una línea de cuatro nodos: Reunión → Entrevistas → Observación → Línea base,
  con los mismos íconos que las tarjetas. Rótulo: «Diagnóstico».
- **Escena 3 (12–18 s) · Hallazgos preliminares.** Cuatro tarjetas pequeñas se encienden una a una: Información dispersa · Avisos tardíos · Gestión manual ·
  Conocimiento sin organizar, y convergen en una tarjeta final: «Requisitos de BienestarPro». Termina en reposo con esa composición.

Prohibido en V7: voz, rostros, fotos, citas atribuidas, cifras, logos de terceros, nombres de personas, y los términos prohibidos de `00-hechos-y-alcance.md` §2
(no mostrar refrigerios, cafetería ni portería en ningún ícono ni rótulo).

## Composición de la diapositiva (zona ZC: x 0,60 · y 1,55 · 12,13 × 5,40 in)

- Subtítulo vivo: x 0,60 · y 1,40 · w 11,0 · h 0,50 (16 pt, justificado, Work Sans). Reservar el logo SENA arriba a la derecha.
- Video V7: x 0,60 · y 2,00 · 6,60 × 4,95 (relación 4:3).
- Panel P8 (1056 × 1080 px a 200 ppi = 5,28 × 5,40 in): x 7,45 · y 1,55; cuatro capas animables (`inst-1-reunion`, `inst-2-entrevistas`, `inst-3-observacion`, `inst-4-linea-base`) más `pie`.
- Animación (patrón del autor: Fundido, preset 10, 600 ms, «al hacer clic»): clic 1 → tarjeta 1; clic 2 → tarjeta 2; clic 3 → tarjeta 3; clic 4 → tarjeta 4 y pie (con anterior).
  El video se inicia con un clic sobre él (igual que los demás videos de la presentación del autor).

## Notas del orador (≈ 1:00)

«Este es el diagnóstico inicial del objetivo específico 1. Parte de una reunión con el área de Bienestar al Aprendiz para levantar procesos, usuarios y
necesidades. Con esa información se elaboraron tres instrumentos: un guion de entrevistas semiestructuradas por actor, una ficha de observación y una línea
base de indicadores de comunicación, población y satisfacción, que se mide antes del piloto. El video resume el recorrido: del proceso anterior, con herramientas
dispersas, a los cuatro hallazgos preliminares que ya vimos en el problema y que dan origen a los requisitos de la plataforma. Es una representación ilustrativa
elaborada por mí a partir de la reunión.»

**Si preguntan por evidencia del proceso actual:** «El área describió el proceso en la reunión. La evidencia gráfica y la línea base se levantan con el área antes del
piloto; los instrumentos ya están elaborados.» No afirmar que se hicieron entrevistas u observaciones que no se hicieron.
