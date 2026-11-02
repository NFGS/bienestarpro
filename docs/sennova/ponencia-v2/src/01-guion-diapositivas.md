# 01 — Guion de diapositivas (texto exacto, activos, animación y notas)

**Ponencia:** BienestarPro · **Formato:** SENA GC-F-004 · **Duración:** 15 min + 5 de preguntas · **Diapositivas:** 17
**Regla:** el texto de este archivo es el texto final. Los agentes de diseño no reescriben ni acortan contenido;
si algo no cabe, se rediseña el layout, no el mensaje. Cifras y alcance: ver `00-hechos-y-alcance.md`.

**Zonas de la plantilla (pulgadas, lienzo 13,333 × 7,5):**

| Zona | Dónde | Medidas |
|---|---|---|
| Cabecera "Clasificación de la información: Pública" | todas | (0,43; 0,32) — se conserva |
| Logo SENA en diapositivas con marco (1-3) | (11,16; 1,15) | 1,01 × 0,99 |
| Tarjeta blanca (1-3) | 0,82 → 12,50 × 0,81 → 6,69 | la franja de redes sociales ocupa su parte baja (≈ y 5,85 → 6,5) |
| Logo SENA en 4-17 | arriba a la derecha (viene del fondo de la plantilla) | reservar 1,4 × 1,0 desde (11,9; 0,3) |
| Título de 4-16 | texto vivo, DM Sans Bold 36 pt, "mitad azul `002C45` + mitad verde `029E0F`" | (0,6; 0,55) |
| **ZC** zona de contenido en 4-16 | x 0,60 · y 1,55 · **w 12,13 · h 5,40** | los paneles y videos de pantalla completa se exportan a **2426 × 1080 px** (paneles, PNG con transparencia) y **1920 × 856 px** (videos) |
| **ZM** zona de contenido en 1-3 | x 0,95 · y 1,45 · w 10,0 · h 4,30 | evitar las franjas de logo y redes |
| Marca externa (casilla "Nota: Espacio para logo…") | (10,05; 5,16) en 1-3 | se **elimina** el texto de la nota; en la portada va la marca BienestarPro (alto ≤ 0,99 in, igual que el logo SENA) |

**Tipografía viva:** títulos `DM Sans Bold`, cuerpo `Work Sans`. Pisos de tamaño: cuerpo ≥ 16 pt, rótulos ≥ 12 pt, bibliografía ≥ 10,5 pt.
En paneles rasterizados a 2426 px de ancho: cuerpo ≥ 30 px, rótulos ≥ 24 px, bibliografía no se rasteriza.

**Animación nativa (PowerPoint):** entrada por tarjeta, "con anterior/después de anterior", 0,35 s, fundido + desplazamiento de 12 px,
escalonado 0,12 s. Sin sonidos. Transición de diapositiva única y coherente (fundido 0,7 s); no usar *glitter*.
Los videos arrancan solos al entrar la diapositiva (autoplay), sin audio, con fotograma de póster.

---

## 1 · Portada  *(plantilla s1 · marco)*
- **Título (vivo, DM Sans Bold 54 → 48 pt):** `BienestarPro`
- **Subtítulo (vivo, Work Sans 20 pt):** `Plataforma web progresiva y multicanal para la gestión del área de Bienestar al Aprendiz, con aplicación de IA Local`
- **Autor (vivo, bold 16):** `Nelson Fabián Gallego Sánchez`
- **Datos (vivo, 14):** `Estudiante del Tecnólogo en Análisis y Desarrollo de Software (ADSO)` · `Semillero de investigación SENNOVA · Centro de Comercio y Turismo — SENA Regional Quindío (Armenia)` · `Encuentro Departamental de Semilleros de Investigación 2026 · Ponencia en curso`
- **Activo:** `V1` video hero (red de nodos que se conecta y forma la marca) en la mitad derecha de la tarjeta (≈ 5,0 × 3,3 in); marca BienestarPro en la casilla de marca externa.
- **Notas (0:30):** Saludo y presentación. Título completo. Mensaje: el sistema ya fue construido y entregado al área; hoy se evalúa su efecto.

## 2 · Introducción  *(plantilla s2 · marco)*
- **Título:** `Introducción`
- **Tres bloques (vivos, 16 pt, con ícono):**
  1. **Quiénes:** `El área de Bienestar al Aprendiz del Centro de Comercio y Turismo acompaña a una población numerosa de aprendices con noticias, encuestas, reuniones y contactos de emergencia.`
  2. **Cómo se operaba:** `La operación dependía de hojas de cálculo, formularios en papel y mensajería dispersa: la información quedaba fragmentada y los avisos llegaban tarde.`
  3. **Qué propusimos:** `BienestarPro: una plataforma web progresiva (PWA) y multicanal que centraliza esa operación e incorpora una aplicación de IA Local para consultar el conocimiento del área sin sacar datos del equipo.`
- **Frase de cierre (vivo, bold, verde):** `El sistema fue construido, probado y entregado al área de Bienestar.`
- **Activo:** `V2` "Del caos al sistema" (7 s, una sola vez): íconos dispersos (hoja de cálculo, formulario, burbuja de chat, nota adhesiva) convergen en una tarjeta que se convierte en el tablero de BienestarPro.
- **Notas (0:45):** De lo disperso a lo centralizado. Insistir en que la IA Local es una pieza nueva del sistema y no un adorno.

## 3 · Problema de investigación  *(plantilla s3 · marco)*
- **Título:** `Problema de investigación`
- **Introducción (vivo):** `La gestión del área se apoyaba en herramientas dispersas y manuales, con cuatro cuellos de botella:`
- **Cuatro tarjetas (ícono + título + frase):**
  1. `Información dispersa` — `Hojas de cálculo, papel y chats, sin trazabilidad.`
  2. `Avisos tardíos` — `Canales informales y consultas repetitivas.`
  3. `Gestión manual` — `Registros duplicados y reprocesos.`
  4. `Conocimiento sin organizar` — `Las respuestas dependían de la memoria de una persona.`
- **Condicionante (banda):** `Usuarios con baja alfabetización digital: la interfaz debe ser simple y accesible.`
- **Pregunta (tarjeta destacada, navy con texto blanco):** `¿En qué medida una plataforma web progresiva (PWA), multicanal y con IA Local mejora la gestión operativa y la comunicación del área de Bienestar al Aprendiz del Centro de Comercio y Turismo del SENA, frente al proceso manual anterior?`
- **Notas (1:00):** Recorrer las cuatro tarjetas. Leer la pregunta completa. (La pregunta debe alinearse luego en protocolo, póster y proyecto.)

## 4 · Objetivos  *(plantilla s4)*  — panel `P4` (ver ref-objetivos.jpeg)
- **Título:** `Objetivos`
- **Objetivo general (columna azul):** `Desarrollar y entregar una plataforma web progresiva y multicanal que centralice la gestión del área de Bienestar al Aprendiz del Centro de Comercio y Turismo, incorporando una aplicación de IA Local para consultar su conocimiento institucional.`
- **Objetivos específicos (columna verde, 6, con ícono en círculo):**
  1. `Diagnosticar el proceso actual con entrevistas, observación y una línea base de indicadores.`
  2. `Diseñar la arquitectura y la experiencia de usuario para baja alfabetización digital.`
  3. `Desarrollar los módulos de gestión, notificaciones, contactos, noticias, encuestas, reuniones e informes.`
  4. `Integrar una aplicación de IA Local basada en RAG, con datos que no salen del equipo.`
  5. `Validar con el área: pruebas de usabilidad (SUS) y comparación pre/post de indicadores.`
  6. `Entregar el sistema con capacitación, documentación y plan de apropiación social.`
- **Franja de 4 chips al pie:** `Información centralizada` · `Avisos oportunos` · `Conocimiento accesible` · `Datos protegidos`
- **Notas (0:45):** Leer solo el general; los seis específicos son las fases del cronograma.

## 5 · Justificación  *(plantilla s5)*  — panel `P5`
- **Título:** `Justificación`
- **Cinco tarjetas:**
  - **Técnica:** `Arquitectura modular y multi-tenant, con aislamiento de datos por centro (RLS) y automatización 100 % en código.`
  - **Social:** `Información oportuna y canales claros, con interfaces simples para baja alfabetización digital.`
  - **Institucional:** `Trazabilidad, indicadores y cumplimiento de la Ley 1581 de 2012; alineada con el PETIC (SENA, 2026).`
  - **Investigativa:** `Design Science Research (Hevner et al., 2004): un artefacto evaluado con evidencia, replicable en otros centros.`
  - **Económica:** `Costo directo mínimo en el piloto: capas gratuitas, componentes de código abierto e IA local sin cobro por consulta.`
- **Notas (0:45).**

## 6 · Marco teórico y legal  *(nueva, sobre layout s5)*  — panel `P6` (ver ref-marco-legal.jpeg)
- **Título:** `Marco teórico y legal`
- **Tabla en tarjetas: Eje · Fuentes · Qué aporta · Dónde se ve en el sistema**

| Eje | Fuentes | Aporta | En el sistema |
|---|---|---|---|
| Ciencia de Diseño (DSR) | Hevner et al. (2004); Peffers et al. (2007) | Construir y evaluar un artefacto | Las seis fases del proyecto |
| Requisitos | Genero Bocco et al. (2014); Valacich y George (2024) | Especificar con trazabilidad | RF ↔ CU ↔ HU |
| Usabilidad y UX | Brooke (1996); Weichbroth (2020); Nudelman (2025) | Medir la facilidad de uso y diseñar con IA | Escala SUS; interfaz simple |
| PWA y transformación digital | Charland y Leroux (2011); Rivas (2026) | Una sola aplicación instalable | Frontend PWA |
| Recordatorios por mensajería | Moran et al. (2018); Kamaleswari (2024) | Los recordatorios favorecen la asistencia y la adherencia | Hub de notificaciones y reuniones |
| IA Local y RAG | Lewis et al. (2020) | Responder desde documentos propios, con citas | Asistente de IA Local |
| Marco legal | Ley 1581 de 2012; Decreto 1377 de 2013; SENA (2022); SENA (2026) | Protección de datos, propiedad intelectual y transformación digital | Consentimientos, RLS, auditoría |

- **Notas (1:00):** Siete ejes; cada uno se conecta con una decisión real del sistema.

## 7 · Metodología  *(plantilla s6)*  — panel `P7` (línea de tiempo)
- **Título:** `Metodología`
- **Encabezado (vivo):** `Investigación proyectiva (Hurtado de Barrera, 2015) · enfoque mixto · estudio de caso único (Jiménez Becerra, 2024; Genero Bocco et al., 2014)`
- **Seis fases DSR (Peffers et al., 2007), con chip de estado:**
  1. `Identificación del problema` — `Levantamiento y línea base` — **Ejecutada**
  2. `Definición de objetivos` — `Requisitos, casos de uso e historias trazables` — **Ejecutada**
  3. `Diseño y desarrollo` — `Arquitectura, ADR, UX, módulos e IA Local` — **Ejecutada**
  4. `Demostración` — `Entrega del sistema al área; piloto con 1–2 fichas` — **Ejecutada**
  5. `Evaluación` — `SUS y comparación pre/post` — **En curso**
  6. `Comunicación` — `Ponencia, artículo y apropiación social` — **En curso**
- **Tres datos al pie:** `Población: aprendices, instructores y funcionarios de Bienestar del Centro de Comercio y Turismo.` · `Instrumentos: entrevistas semiestructuradas, observación, encuesta, métricas operativas y escala SUS (Brooke, 1996).` · `Análisis: estadística descriptiva pre/post (Quezada Lucio, 2019) y análisis temático. Ley 1581: consentimiento informado, minimización y anonimización.`
- **Notas (1:00).**

## 8 · Arquitectura  *(nueva, sobre layout s5)*  — video `V3`
- **Título:** `Arquitectura de la solución`
- **Video V3 (12 s, bucle) en ZC:** PWA (React 19) → API modular (NestJS) → PostgreSQL con RLS por centro · Redis + BullMQ → Hub de notificaciones (outbox) → correo · WhatsApp · push. En paralelo: API ↔ Servicio de IA (Python · FastAPI) ↔ modelo local (Ollama) + pgvector, dentro de un recuadro "Frontera local".
- **Pie (vivo, 14 pt):** `Monolito modular por dominios · multi-tenant · automatización 100 % en código · 18 decisiones documentadas (ADR)`
- **Notas (1:00):** Flujo de una notificación y flujo de una consulta de IA. Qué decisiones son reversibles (adaptadores).

## 9 · Módulos del sistema  *(nueva)*  — panel `P9`
- **Título:** `Once módulos, una sola plataforma`
- **Once tarjetas numeradas (ícono + nombre + una línea):** ver tabla de módulos en `00-hechos-y-alcance.md` §3. IA Local se destaca (cian `50E5F9` sobre navy) con la etiqueta `Nuevo`; M1 y M3 llevan la etiqueta `Opcional por centro`.
- **Leyenda:** `9 módulos del MVP + dos módulos activables por centro`
- **Notas (0:45):** El producto tiene once módulos; el piloto y la evaluación cubren los nueve del MVP. No atribuir resultados de evaluación a M1 ni a M3.

## 10 · Aplicación de IA Local  *(nueva · fondo navy)*  — video `V4`
- **Título (blanco + cian):** `Aplicación de IA Local`
- **Video V4 (16 s, una vez) en el 60 % izquierdo:** conversación simulada. Pregunta: `¿Cómo convoco a una reunión con los voceros de ficha?` → respuesta en 3 pasos con chips de cita `Manual · Reuniones y agenda`. Segunda escena: clasificación de un mensaje (`No me llegó el aviso de la reunión` → `Tema: Notificaciones · Tono: Queja`). Tercera escena: ícono de wifi tachado y el asistente sigue respondiendo.
- **Rótulo permanente sobre el video (12 pt):** `Simulación con datos sintéticos`
- **Tres pilares (40 % derecho, con ícono):** `Tus datos no salen del equipo` · `Sin cobro por consulta` · `Funciona sin internet`
- **Qué hace:** `Responde preguntas sobre manuales y normativa del área, con citas a la fuente.` · `Clasifica mensajes por tema y tono.`
- **Notas (1:30; lámina central):** Qué es IA local y por qué importa en nuestra región. La persona revisa y decide: la IA propone, no decide.

## 11 · IA Local por dentro (RAG)  *(nueva · fondo navy)*  — panel `P11`
- **Título:** `Cómo responde la IA Local`
- **Pipeline de 6 pasos con flechas:** `1 Documentos del área` → `2 Fragmentos y embeddings locales` → `3 Índice en pgvector` → `4 Pregunta de la persona` → `5 Recuperación de los fragmentos más relevantes` → `6 Modelo local (Ollama) redacta con citas`. Franja translúcida bajo todo: `Todo ocurre dentro de la infraestructura del área`.
- **Principios (4 chips):** `Cita su fuente` · `Una persona revisa` · `Sin datos personales en el índice` · `Se declara que es IA`
- **Cita al pie (12 pt):** `RAG: Lewis et al. (2020)`
- **Notas (1:00).**

## 12 · Experiencia de usuario  *(nueva)*  — panel `P12`
- **Título:** `Interfaz pensada para todos`
- **Cuatro capturas reales en marcos de celular** (de `docs/04-construccion/evidencias/`: fichas, preferencias, noticias, encuestas o reuniones; **excluir** `rebanada-3-*`; verificar por OCR que no aparezcan los términos prohibidos), con datos sintéticos.
- **Cinco chips de principios:** `Texto base de 18 px` · `Botones de 48 px` · `Una acción principal por pantalla` · `Accesibilidad WCAG 2.1 AA` · `Colores de la marca SENA`
- **Notas (0:45):** Por qué la simplicidad es un requisito (baja alfabetización digital) y cómo se valida (SUS).

## 13 · Resultados  *(plantilla s7)*  — video `V5` + panel `P13`
- **Título:** `Resultados`
- **Seis cifras (contador animado 6 s):** `11` módulos · `57` requisitos funcionales · `53` casos de uso · `57` historias de usuario · `14` requisitos no funcionales · `18` decisiones de arquitectura (ADR)
- **Tres entregables (tarjetas):** `Sistema entregado y en operación en el área` · `IA Local operativa sobre manuales y normativa` · `Documentación técnica y de usuario`
- **Chip de estado (ámbar):** `Evaluación en curso: SUS y comparación pre/post (1–2 fichas)`
- **Notas (1:00; lámina central):** Cifras = trazabilidad y alcance, no efecto. El efecto lo mide la evaluación en curso. No inventar resultados.

## 14 · Impactos  *(plantilla s8)*  — panel `P14`
- **Título:** `Impactos esperados`
- **Seis tarjetas con ícono grande:**
  - **Institucional:** `Gestión centralizada, con trazabilidad e indicadores para decidir.`
  - **Académico:** `Producto formativo ADSO y producto de investigación SENNOVA, con medio de verificación.`
  - **Social:** `Información oportuna, canales claros e interfaces simples.`
  - **Económico:** `Menos reprocesos y operación de costo directo mínimo.`
  - **Técnico:** `Arquitectura modular, multi-tenant y documentada en ADR, diseñada para escalar.`
  - **Ambiental:** `Menos papel en formularios y avisos.`
- **Notas (0:45).**

## 15 · Conclusiones  *(plantilla s9; se descarta s10 duplicada)*  — panel `P15`
- **Título:** `Conclusiones`
- **Tres conclusiones (numeradas):**
  1. `La plataforma reemplaza hojas de cálculo y formularios en papel por un sistema único, con trazabilidad.`
  2. `La IA Local permite consultar el conocimiento del área con citas, sin sacar datos del equipo.`
  3. `La Ciencia de Diseño permitió llevar un problema real hasta un artefacto entregado al área.`
- **Limitaciones (tarjeta):** `Caso único · 1–2 fichas · sin grupo de control · resultados descriptivos`
- **Próximos pasos (línea de 5 hitos):** `Completar SUS y pre/post` → `Ampliar la base de conocimiento de la IA` → `Capacitar al personal` → `Registrar el software (DNDA)` → `Replicar en otros centros`
- **Notas (1:00).**

## 16 · Bibliografía  *(plantilla s11)*
- **Título:** `Bibliografía`
- Texto vivo en dos columnas, ≥ 10,5 pt, sangría francesa, orden alfabético, APA 7 en español, **todas citadas en el texto** (mapa en `00-hechos-y-alcance.md` §7). Partir de `build/assets/version-previa-14-diapositivas.md` (diapositiva 13) y aplicar las correcciones de §7: Nudelman (2025) como autor único; sin "&"; Valacich y George (2024) sin confirmar.
- **Notas (0:05):** No leer. Disponible para preguntas.

## 17 · Gracias  *(plantilla s12 · verde)*  — video `V6`
- **Texto (vivo, blanco, DM Sans Bold):** `Gracias` · `¿Preguntas?`
- **Línea (14 pt):** `BienestarPro · Semillero de investigación SENNOVA · SENA Centro de Comercio y Turismo — Armenia, Quindío`
- Conservar el pie institucional de la plantilla (redes, `www.sena.edu.co`, líneas de atención). **No** poner correo ni teléfono personales.
- **Activo:** `V6` bucle de 6 s con la red de nodos de la portada en versión sutil sobre el verde.
- **Notas (0:15).**

---

**Tiempo total de las notas:** 14 min 35 s + 5 min de preguntas.
