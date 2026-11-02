> **Documento histórico.** Auditoría del corte anterior a la ponencia v4. Las cifras de 9 módulos, 8 de 9 implementados y 13 ADR ya no describen el estado actual; se conserva como evidencia del proceso.

# Auditoría de la ponencia — Encuentro Departamental de Semilleros de Investigación 2026

**Proyecto:** BienestarPro · **Ponente:** Nelson Fabián Gallego Sánchez · **Modalidad:** Ponencia en curso
**Fecha de la auditoría:** 2026-10-21 (1.ª ronda) · **2.ª ronda:** 2026-10-23 (ver §12) · **Documento auditado:** `Ponencia - Encuentro de Investigación 2026 | BienestarPro.pptx` (modificado el 2026-10-15)
**Entregable corregido:** `Ponencia - Encuentro de Investigación 2026 | BienestarPro (corregida).pptx` (el original no se tocó). En la 2.ª ronda se reconstruyó con la plantilla oficial del encuentro: **11 diapositivas** (las 10 del formato "en curso" + Conclusiones parciales).

> **Aviso:** el repositorio `NFGS/bienestarpro` es **público**. Este informe es de trabajo para la sustentación con la líder SENNOVA; revíselo antes de hacer `git commit`.

---

## 1. Resumen en un minuto

**Veredicto.** La ponencia tenía una buena estructura, pero **presentaba como logrado lo que el propio repositorio documenta como pendiente**. Con la líder SENNOVA eso es el mayor riesgo: una sola pregunta ("¿cuáles son las cifras de la línea base?") lo desarmaba. La versión corregida conserva su estructura y la plantilla del encuentro, pero afirma solo lo que se puede demostrar y convierte lo pendiente en plan.

**Cinco hallazgos que pesan más** (detalle en §2):

1. **Línea base "medida" que no existe.** Resultados y Conclusiones decían que se cuantificó la problemática con indicadores; el AS-IS, la línea base y el acta de hallazgos están en blanco (plantillas) y ninguna sesión de campo está registrada.
2. **Plataforma "integral" con módulos que no están.** Incluía "informes de gestión" (el módulo M5 solo tiene un archivo DTO sin versionar), "notificaciones por WhatsApp" (el adaptador lanza un error: trámite Meta sin iniciar) y "PWA" (la aplicación web no tiene manifest, service worker ni cola offline).
3. **Alcance inflado.** La ponencia decía "SENA Regional Quindío (tres centros)"; el cliente, el caso y el piloto son el **Centro de Comercio y Turismo**, como dicen el protocolo, el proyecto y el póster.
4. **Pregunta de investigación sin comparador.** Perdió "en comparación con el proceso manual actual" y el contexto exacto, justo lo que hace verificable el diseño pre/post.
5. **Referencias huérfanas.** 8 de las 12 referencias no se citaban en ninguna diapositiva y faltaba Hevner et al. (2004), que sí está en el póster y en el proyecto.

**Lo que ya es sólido** (y ahora está mejor dicho): arquitectura multi-tenant con RLS, hub de notificaciones con *outbox*, 8 de 9 módulos con 50 pruebas de API y 15 web en verde, CI, trazabilidad RF→CU→HU, 13 ADR y una metodología DSR bien mapeada.

---

## 2. Hallazgos

Severidad: **Crítico** = afirmación sin respaldo o contradicha por otros documentos · **Mayor** = incoherencia metodológica o editorial visible para un evaluador · **Menor** = forma.

### 2.1 Críticos

| ID | Diapositiva | Decía | Evidencia en el repositorio / fuentes | Corrección aplicada |
|---|---|---|---|---|
| C-01 | 3, 7, 9 | "cuellos de botella **documentados** en el levantamiento inicial"; "el proceso investigativo permitió caracterizar… **cuantificar con una línea base**"; "se **midieron** sus principales dificultades" | `docs/00-discovery/04-as-is-refrigerios.md`, `05-baseline-metricas.md`, `06-acta-hallazgos.md` son **plantillas vacías**; `10-plan-contactos-y-reuniones.md` tiene la tabla de agendamiento vacía; el README dice "sesiones de campo pendientes"; la nota de Open Notebook decía "línea base *instrumentada*" y "pendiente: captura de línea base"; el proyecto (.docx) y el póster dicen "Pendiente: … línea base" | "diagnóstico preliminar"; "se cuantificarán en la línea base, antes del piloto"; Resultados enumera los **instrumentos listos** |
| C-02 | 7 | "derivar requisitos… **del proceso investigativo**" | `docs/01-requisitos/01-ers-borrador-v0.1.md`: los 42 RF figuran "Por confirmar en Fase 0" y se derivaron de `SPEC.md` v0.1; la matriz de trazabilidad (regla de oro: "un requisito sin evidencia se elimina") está vacía | "requisitos trazables (42 RF, 12 RNF, 36 CU, 39 HU), **pendientes de validar con el área**" |
| C-03 | 7, 9 | La plataforma "centraliza… **e informes de gestión**" | `apps/api/src/reports/` contiene solo `dto/reports.dto.ts` (1,4 KB), sin commit; README: "siguiente: M5 Informes"; proyecto/póster: "Pendiente: informes" | "8 de 9 módulos"; Informes figura como pendiente |
| C-04 | 2, 7 | "notificaciones multicanal (**correo y WhatsApp**)" como resultado | `apps/api/src/notifications/adapters.ts`: `WhatsAppAdapter.send()` y `PushAdapter.send()` **lanzan error** ("no configurado"); `docs/00-discovery/08-checklist-meta-whatsapp.md` sin una casilla marcada; ADR-0001 (WhatsApp) pendiente | "cascada push → WhatsApp → correo implementada; **solo el adaptador de correo (SMTP) está operativo**; WhatsApp y push dependen del trámite con Meta y de VAPID" |
| C-05 | 1–9 | "PWA" como producto desarrollado y validado | `apps/web`: sin `vite-plugin-pwa`, sin manifest, sin service worker, sin lógica offline (búsqueda en `src/`); el plan decía "Workbox entra con la rebanada 3" y esa rebanada cerró sin Workbox; ADR-0008 y RNF-02/RNF-12 sin verificar | La PWA se mantiene como **objetivo de diseño** (título, pregunta, objetivos) y "capa PWA offline" aparece como **pendiente** en Resultados y Conclusiones |
| C-06 | 2, 4, 6, 8 | Caso y objetivo general en "**SENA Regional Quindío**", "tanto en el Centro de Comercio y Turismo como en sus otros dos centros" | `AGENTS.md`, `SPEC.md`, protocolo §1.4, proyecto (.docx) y póster: cliente, caso y piloto = **Centro de Comercio y Turismo**. La Regional sí tiene 3 centros (fuentes web), pero eso no es el alcance del estudio | Caso = Centro de Comercio y Turismo; "multicentro" queda como **potencial de replicación**. *Si el área de Bienestar realmente atiende a los tres centros, hay que documentarlo (acta del cliente) y actualizar protocolo, proyecto y póster; hasta entonces no se afirma.* |
| C-07 | 3 | Pregunta: "…optimiza la gestión… del SENA Regional Quindío?" | Protocolo §1.3, proyecto y póster: "…del Centro de Comercio y Turismo del SENA, **en comparación con el proceso manual actual**". Jiménez Becerra (2024, cap. 2): la pregunta debe contener **proceso, objeto y contexto** | Se restituyeron el contexto y el comparador |
| C-08 | 5, 8, 9 | "reducirá filas…", "disminuirá la sobreproducción", "**garantiza** replicabilidad y control total", "**lista para escalar**", "lo que **permitirá llevar** la solución a otros centros a nivel nacional" | Son efectos que el piloto debe **medir** (si ya se supieran, la investigación no tendría sentido); no hay pruebas de carga y RNF-05 está "aún sin medir" | "se espera reducir…", "facilita", "diseñada para escalar", "potencialmente replicable"; Conclusiones declara los beneficios como **hipótesis** |

### 2.2 Mayores

| ID | Diapositiva | Hallazgo | Corrección |
|---|---|---|---|
| M-01 | 4 | **5 objetivos específicos** en la ponencia frente a **6** en el protocolo, la ficha de registro SENNOVA, el proyecto y el póster. El 5.º ("evaluar el impacto operativo, social e institucional… replicación") no tiene instrumento ni producto, y desapareció lo que SENNOVA exige: **apropiación social** y **documentar productos con medios de verificación** | Se alinearon a los 6 documentados, con la redacción más académica de la ponencia (p. ej., el 3.º conserva usabilidad y protección de datos) |
| M-02 | 10 | **8 de 12 referencias sin cita en el texto**; faltaba Hevner et al. (2004); **PETIC fechado "2023–2026"** (es la versión 4 de **2026**); ley sin título; autor SENA escrito de dos formas; `&` en vez de `y` (la guía APA 7 cargada en Open Notebook usa "y"); viñetas en vez de sangría francesa; autor equivocado en UX for AI (el autor es Greg Nudelman; Daria Kempka figura como editora colaboradora) | Las 12 referencias ahora se **citan en el texto** (ver §9); se agregó Hevner; se retiró Nudelman y Kempka (la IA es Fase 5 y no se usa en la ponencia); formato APA 7 en español |
| M-03 | 7 y 9 | Conclusiones **repetía casi literal** Resultados y hablaba en futuro ("será validada", "culminará"); sin limitaciones | "Conclusiones parciales": artefacto en avance, beneficios como hipótesis, **limitaciones** (caso único, 1–2 fichas, sin grupo de control) y siguientes pasos |
| M-04 | 6 | Metodología sin **estado actual** ni tipo de investigación sustentado ("aplicada" a secas) | "Investigación aplicada de tipo proyectivo" (Hurtado de Barrera, 2015, p. 123: "los estudios de informática en los que hay que crear un programa"), estudio de caso único (Jiménez Becerra, 2024; Genero Bocco et al., 2014); el estado actual se expone en Resultados |
| M-05 | 5 y 1 | "semillero **SENNOVA**": SENNOVA es el sistema de I+D+i del SENA, no el nombre de un semillero. La portada no tiene institución, semillero, grupo ni tutor | Se agregó institución y programa. **Pendiente (usted):** nombre real del semillero, grupo, línea y tutor |
| M-06 | 5 | "costo casi nulo" sin matiz: el protocolo estima < USD 5/mes de mensajería y el tiempo del semillerista es "en especie"; WhatsApp y los *free tiers* no son código abierto | "costo directo mínimo en el piloto (capas gratuitas y código abierto)"; el *stack* es de código abierto, el alojamiento no |

### 2.3 Menores (forma)

| ID | Hallazgo | Corrección |
|---|---|---|
| m-01 | Todo el texto estaba marcado con idioma **en-US**: en PowerPoint se veía subrayado como error ortográfico | `es-CO` |
| m-02 | Metadatos de plantilla: título "PLANTILLA PONENCIA-…", autor vacío | Título, autor y asunto reales |
| m-03 | Archivo de **34 MB** por dos fuentes **Noto Sans CJK** incrustadas (31,6 MB) y no usadas | **2,2 MB**; mismas tipografías visibles (Arial) |
| m-04 | Texto rozando la franja de logos (diapositivas 4, 6, 7, 10) y centrado vertical distinto en cada diapositiva | Alineación superior uniforme y margen libre sobre los logos |
| m-05 | Sin notas del orador | Notas por diapositiva con tiempos (~10 min) |
| m-06 | La diapositiva 10 dispara una transición *glitter* y un **aplauso** (viene de la plantilla del encuentro) | **Aplauso retirado** en la versión corregida (2.ª ronda); la transición *glitter* se conserva |
| m-07 | Mezcla "multicentro / multi-centro" | "multicentro" (funcional) y "multi-tenant" (técnico) |

---

## 3. Qué dice ahora cada diapositiva (antes → después)

> **Actualización (2.ª ronda, 2026-10-23):** la estructura final cambió a **11 diapositivas** alineadas con la plantilla oficial "en curso" del encuentro (Marco Teórico en la 5; Conclusiones parciales en la 10; Referencias en la 11). Detalle en §12. Esta tabla describe la primera corrección.

| # | Antes (resumen) | Ahora |
|---|---|---|
| 1 | Autor y título | + institución/programa, subtítulo y caso (CCT) |
| 2 | "cientos de aprendices"; "Regional… otros dos centros"; "a partir del levantamiento (AS-IS)" | "población numerosa"; CCT; "según el diagnóstico preliminar… se cuantificarán en la línea base" |
| 3 | Cuellos de botella "documentados"; pregunta sin comparador | Diagnóstico preliminar + línea base por hacer; **pregunta restituida** |
| 4 | 5 objetivos | **6 objetivos** alineados con protocolo/póster/proyecto |
| 5 | "garantiza", "reducirá", PETIC sin precisar | "facilita", "se espera"; PETIC v4 (2026): automatización de procesos, inclusión digital, "SENA para SENA"; Rivas (2026) sobre gestión del cambio; Hevner/Peffers/Brooke |
| 6 | "estudio de caso en la Regional" | Tipo proyectivo, caso único, CCT, citas; análisis descriptivo pre/post |
| 7 | "Resultados": todo logrado | **"Resultados preliminares"**: instrumentos, 42/12/36/39, 8 de 9 módulos, 21 migraciones, 50+15 pruebas, estado real de canales y lista de pendientes |
| 8 | "Impactos" | **"Impactos esperados"** con verbos de expectativa |
| 9 | "Conclusiones" repetidas | **"Conclusiones parciales"**: hipótesis, limitaciones, siguientes pasos y registro DNDA |
| 10 | 12 referencias (8 sin cita) | 12 referencias **todas citadas**, APA 7 en español |

---

## 4. Qué puede y qué no puede decir (guía rápida)

| Tema | Puede decir (respaldo) | No diga |
|---|---|---|
| Línea base | "Los 19 indicadores y su formato están definidos; se capturarán con el área antes del piloto" (`05-baseline-metricas.md`) | "Ya medimos…", "los datos muestran…" |
| Requisitos | "42 RF trazables a casos de uso e historias; pendientes de validar con el área" | "Salieron del levantamiento" |
| Construcción | "8 de 9 módulos con 50 pruebas de API y 15 web en verde; CI en GitHub Actions" | "Plataforma terminada" / "informes listos" |
| WhatsApp | "El hub y la cascada existen; el canal espera el trámite con Meta" | "Envía WhatsApp" |
| PWA | "Es el objetivo de diseño (ADR-0008); hoy es una aplicación web React; la capa offline está planificada" | "Funciona sin conexión" |
| Impacto | "Es hipótesis; el piloto lo medirá" | "Reduce el desperdicio en X %" |
| Licencia | "Se define con la UPI/SAPI (ADR-0010)" | "Es código abierto" (el *stack* sí; el proyecto no tiene licencia aún) |
| Alcance | "Caso y piloto: Centro de Comercio y Turismo; la arquitectura permite replicarlo" | "Cubre los tres centros" |

---

## 5. Hallazgos del proyecto (fuera de la ponencia)

| ID | Hallazgo | Estado |
|---|---|---|
| P-01 | **Prueba con fecha fija** (`events.integration.spec.ts` usaba `2026-10-20`): desde el 21-oct fallaban 4 de 50 pruebas y el CI quedaba rojo, haciendo falsa la afirmación "50 pruebas en verde" | **Corregido** (fecha dinámica). Verificado: lint, tipos, build y **50/50 + 15/15**. **Falta hacer `git commit`** para que el CI vuelva a verde |
| P-02 | "**14 ADRs**" en póster, proyecto y nota de Open Notebook; hay **13 redactados** (10 del producto + 3 del motor de investigación) y 4 pendientes/diferidos (0001, 0009, 0010, 0012) | **Cerrado (2.ª ronda):** nota y README de ADR corregidos; póster dice "13 ADR redactados" y proyecto "13 ADR redactados" |
| P-03 | **Repositorio público sin licencia**, con titularidad por definir: la Guía de PI SENNOVA (GIC-G-008 v02, §8.3.1.2) dice que los derechos **patrimoniales** de obras de aprendices en semillero/proyecto SENNOVA o con capacidad instalada del centro **corresponden al SENA** (los morales siguen siendo suyos). ADR-0010 sigue bloqueado | **Decisión suya** con la UPI/SAPI; no se cambió nada |
| P-04 | `ProyectoInvestigaciónEQUID-Qvenly.docx` (raíz, sin versionar) contiene cédulas, correos y teléfonos de **cuatro personas ajenas**; los dos .pptx pesan 34 y 37 MB | Moverlos fuera del repositorio o ignorarlos antes de `git add .` (AGENTS.md regla 1; Ley 1581) |
| P-05 | `docs/04-construccion/00-plan-construccion.md`: fechas incoherentes (rebanada 2 "2026-10-14", rebanada 6 "2026-10-18", pero todos los commits son del 13-oct), faltan los estados de las rebanadas 3, 4 y 5, y la tabla de gates dice "Jest (api)" cuando se usa Vitest | **Cerrado (2.ª ronda):** fechas unificadas a 2026-10-13, gates oxlint/Vitest, registro v0.2 |
| P-06 | Métricas de línea base: el plan dice "17", `05-baseline-metricas.md` define **19** (R1–R7, C1–C4, P1–P3, T1–T3, S1–S2) y el proyecto lista 14 (R, C, P) | **Cerrado (2.ª ronda):** plan de discovery y proyecto unificados en 19 (16 aplican al piloto; T1–T3 son de Fase 5); el proyecto ahora lista "(R1–R7, C1–C4, P1–P3, S1–S2; T1–T3 en Fase 5)" |
| P-07 | `RNF-06` ("los datos personales no salen de la infraestructura del SENA sin base jurídica") frente a ADR-0007 (capas gratuitas en proveedores extranjeros) | Tensión reconocida en el ADR; falta decisión de autorización (Ley 1581, art. 26) antes de usar datos reales |
| P-08 | Fugas de texto en documentos: "documento de toddlers… estáveis" (matriz de trazabilidad), "dos/three bases de código" (ADR-0008), "normalize el riesgo" (ADR-0013), "-Equipo de una sola persona" (ADR-0014); `apps/web/README.md` es el de la plantilla de Vite | **Cerrado (2.ª ronda, parcial):** matriz, ficha de sesión, plan de discovery y ADR-0008/0013/0014 corregidos. **Pendiente:** `apps/web/README.md` (plantilla de Vite) |
| P-09 | `SPEC.md` aún "borrador de Fase 0… 13 ADRs planificadas"; `README` Fase 1/2 "borrador" mientras el plan va en Fase 4 | **Cerrado (2.ª ronda):** SPEC v0.2 (2026-10-21) y README sincronizados con el estado real |
| P-10 | Fuentes `[SEN]` 2–5 de Open Notebook son capturas de página del repositorio (el portal SENNOVA está vacío) | Sustituir por los PDF completos si se van a citar |
| P-11 | Sin secretos versionados (búsqueda de patrones en archivos e historial: solo `.env.example`); contraseñas de pruebas y de la semilla de desarrollo (`Demo1234*`) son sintéticas | OK; no usar la semilla fuera de desarrollo |

---

## 6. Open Notebook y MCP

**Estado inicial:** chat en Gemini y embeddings en Ollama **local** (contra su decisión); **OpenCode Go roto**; sin credenciales de NVIDIA/Kiro; **MCP con tres defectos**; dos notas con datos erróneos.

**Hecho** (decisión y evidencia: [ADR-0017](../adr/ADR-0017-open-notebook-proveedores-en-la-nube.md) y §11 de [`11-verificacion-paso-05-open-notebook.md`](../00-discovery/11-verificacion-paso-05-open-notebook.md)):

- Valores por defecto **sin modelos locales**, en NVIDIA NIM: `nemotron-3-ultra-550b-a55b` (chat, herramientas, contexto largo), `gpt-oss-20b` (transformaciones) y `nemotron-3-embed-1b` (embeddings de 2048 dimensiones). Pruebas reales contra la API: respuesta en español con citas, ~100 000 tokens de contexto y llamadas a herramientas y, una vez vaciada la cola, `ask_simple` por el MCP corregido respondió bien sobre la Guía de PI (con la fuente citada) y a medias sobre la Ley 1581 (ver el punto 4).
- **MCP reparado** con un envoltorio versionado (timeout 300 s, error claro, `ask_*` sin IDs obligatorios) y configurado en `opencode.jsonc` (**reinicie opencode** para aplicarlo; respaldo `.bak-20261021`).
- Script reproducible `infra/scripts/open-notebook-providers.py`; dos notas corregidas (originales respaldados en `~/open-notebook/notes-backup-20261021/`).

**Pendiente / necesita su decisión:**

1. **OpenCode Go.** La cuota mensual está **agotada en todos los modelos de pago**; solo responden los gratuitos. Además exige `x-opencode-session` y un *User-Agent* propio, que Open Notebook no puede enviar: se dejó lista una **pasarela local opcional** (solo loopback, sin claves) que además mejora la búsqueda semántica (embeddings con `input_type`). Activarla añade un servicio que se reinicia siempre; **no se activó** sin su autorización. Tenga en cuenta que Go está pensado para agentes de programación.
2. **Kiro.** La clave `ksk_` solo tiene uso oficial con `kiro-cli` en modo headless; no hay API compatible con OpenAI/Anthropic. El plugin de opencode la traduce a un protocolo propietario y **su README advierte riesgo de suspensión de la cuenta**: no se integró.
3. **Embeddings en la nube:** el texto del corpus (incluidas obras con licencia) viaja a NVIDIA. Revise sus términos.
4. **Calidad de la búsqueda con el modelo de embeddings actual.** Medida con 6 consultas en español: acierta 3 de 6 (el modelo que exige `input_type` acierta 6 de 6). **La mejora ya está implementada y probada** en la pasarela opcional (vectores idénticos a la llamada directa); falta su autorización para activarla y reconstruir los vectores. Con la Ley 1581 devolvió una respuesta con citas que mezclaba artículos. **Verifique siempre la cita contra la fuente antes de usarla.** Para la sustentación, use el texto de las fuentes directamente, no solo la respuesta del RAG.
5. **Cobertura:** 41 de las 74 fuentes del cuaderno BienestarPro **nunca tuvieron embeddings**, entre ellas los libros que cita la ponencia (Hurtado, Jiménez Becerra, Quezada, Genero Bocco, Rivas): hoy el RAG no los "ve". Y hay ≈ 11 500 fragmentos huérfanos de fuentes ya borradas. Ambas cosas necesitan su decisión (envían más obras con licencia a NVIDIA / borran datos).
6. La reconstrucción terminó (≈ 25 min); 66 fuentes quedaron al 100 % en el modelo nuevo (incluidas las 38 de AgroConnect) y 5 se relanzaron una a una tras conflictos de escritura.

---

## 7. Preguntas probables de la líder SENNOVA (y cómo responderlas)

1. **¿Cuáles son las cifras de la línea base?** Aún no existen; los instrumentos están listos (19 indicadores, guiones, ficha de observación, consentimiento). Se capturarán con el área en una semana típica y una pico antes del piloto. *Pida apoyo para formalizar las sesiones (el brief SENNOVA ya lo solicita).*
2. **¿De dónde salen los requisitos si no hay discovery?** De `SPEC.md` y de las decisiones del cliente interno (ADR-0013); todos están marcados "por confirmar", y el discovery puede añadir, cambiar o eliminar. Peffers et al. (2007, p. 56) aceptan que el proceso "se puede iniciar en casi cualquier actividad": aquí se partió del **objetivo** (necesidad del área) y de un artefacto, y el problema se cuantifica **antes del piloto**.
3. **¿Por qué construyeron antes de medir?** Por el orden del ADR-0013: el piloto solo se habilita al cerrar M5; la línea base debe estar antes. Construir por rebanadas verticales con evidencia reduce el riesgo de lo que se llevará al piloto. (Es un riesgo real: si el discovery contradice un requisito, se corrige el módulo.)
4. **¿Qué tan PWA es hoy?** Hoy es una aplicación web React sin manifest, service worker ni cola offline; ADR-0008 y RNF-02/RNF-12 definen lo que falta y cómo se verificará (prueba offline sin pérdida ni duplicados, auditoría de instalabilidad). Es prerrequisito del piloto en el punto de entrega.
5. **¿Funciona WhatsApp?** El hub y la cascada están implementados y probados con correo; el adaptador de WhatsApp aguarda el trámite con Meta (checklist 08, ADR-0001 pendiente). Mientras tanto: correo y, después, push; Meta permite un número de prueba con 5 destinatarios.
6. **¿Cómo medirán que "optimiza"?** Pre/post sobre R1–R7 (planillas, desperdicio, reprocesos), C1–C4 (consultas repetitivas) y satisfacción; usabilidad con SUS (umbral propuesto ≥ 70 y ≥ 80 % de tareas sin ayuda, RNF-01). Las metas numéricas se fijan **con la línea base** (hoy son propuestas). *Sugerencia:* "optimiza" es fuerte y la pregunta "¿de qué manera…?" es descriptiva, mientras el diseño es de comparación pre/post; "¿en qué medida mejora…?" calza mejor con una pregunta de diferencia (Jiménez Becerra, 2024, cap. 2). Si lo cambia, hágalo igual en protocolo, proyecto y póster.
7. **¿Validez de un pre/post sin grupo de control?** Es una limitación declarada: maduración, historia y efecto de novedad. Mitigación: semana típica y pico, mismas métricas y evaluador, triangulación con entrevistas; los resultados serán descriptivos y no generalizables.
8. **¿Tamaño de muestra?** Pendiente: 2–3 grupos focales, encuesta por conveniencia y 1–2 fichas en el piloto; se fija con P1–P3 de la línea base. No se harán inferencias estadísticas con muestras tan pequeñas.
9. **¿Quién es el titular del software y qué licencia tendrá?** Según la Guía de PI SENNOVA (GIC-G-008 v02, §8.3.1.2) los derechos patrimoniales de obras de aprendices en semillero/proyecto SENNOVA o con capacidad instalada del centro corresponden al SENA; los morales son suyos (la dirección o guía no da calidad de autor). La licencia se define con la UPI/SAPI (ADR-0010) y el registro ante la DNDA sigue el Anexo 2 de la guía. *Sea consciente de que hoy el repositorio es público y sin licencia.*
10. **¿Datos de menores y datos personales?** Ley 1581 (art. 7: "queda proscrito el tratamiento de datos de niños, niñas y adolescentes, salvo los de naturaleza pública"; el encabezado de la ley remite a la sentencia C-748 de 2011 y al Decreto 1377 de 2013, que admiten el tratamiento bajo requisitos especiales — **confirme el alcance con el asesor jurídico antes de usar datos reales de menores**); consentimientos versionados y revocables (M9), contactos de emergencia con acceso restringido y lecturas auditadas (M10, ADR-0011), datos sintéticos en desarrollo. Para el piloto en proveedores extranjeros, autorización expresa (art. 26) y evaluación ética antes de usar datos reales (ADR-0007 D3).
11. **¿Y el uso de IA en el desarrollo y la redacción?** Responda con transparencia sobre qué herramientas usó y que la responsabilidad del contenido, las pruebas y las decisiones es suya; el repositorio deja rastro (AGENTS.md, ADR, CI, commits).
12. **¿Cuál es la novedad?** Aplicar DSR a procesos de bienestar institucional del SENA, con anonimato por diseño en encuestas, hub multicanal con cascada y trazabilidad completa; evaluado con evidencia pre/post. Productos: software (DNDA), ponencia, artículo, capacitaciones y cartilla.
13. **¿Costo real?** Directo mínimo en el piloto: capas gratuitas con límites (arranques en frío, conexiones) y mensajería estimada en < USD 5/mes (protocolo §10); el tiempo del semillerista es contrapartida en especie.
14. **¿Quién avala el proyecto?** Falta: grupo, línea, director y tutor figuran "por confirmar" (ficha de registro); es parte de lo que solicita al reunirse con ella.
15. **¿Por qué "multicentro"?** Es capacidad técnica (aislamiento por centro con RLS); la Regional Quindío tiene tres centros, pero el estudio es de caso único en el CCT.

---

## 8. Antes de presentar (lista de comprobación)

- [ ] Completar **nombre del semillero, grupo, línea, tutor y su correo** (ficha del proyecto y portada); correo, documento, teléfono y semestre del ponente.
- [ ] Decidir si el **alcance** es el CCT (como queda) o la Regional (necesita acta del cliente y cambiar protocolo, proyecto y póster).
- [x] Alinear **póster y proyecto (.docx)** con la ponencia (2.ª ronda, ver §12): "13 ADR redactados"; "informes" y PWA como pendientes; "Semillero de investigación SENNOVA"; sin correo personal en el póster; referencias consistentes con lo citado.
- [ ] Verificar el **año de Valacich y George (10.ª ed., ISBN 9780138180072)** en la página legal del libro (no se pudo confirmar en línea).
- [ ] Hacer `git commit` de la **corrección de la prueba** (y revisar el resto del árbol de trabajo) para que el CI vuelva a verde.
- [ ] Mover o ignorar los archivos con datos de terceros y los .pptx/.docx antes de `git add .`.
- [ ] **Reiniciar opencode** (MCP: `timeout: 300000` ya configurado en `opencode.jsonc`) y ensayar con el cronómetro (~12–15 min con la estructura de 11 diapositivas).
- [ ] **Confirmar con la líder el evento y la fecha objetivo**: la plantilla y la rúbrica descargadas son del XIX Encuentro Departamental RREDSI Nodo Quindío (13–14 de mayo de 2026); verificar si la ponencia apunta a ese evento o al encuentro de investigación del centro y ajustar fechas/tiempos.
- [ ] Llevar impreso: este informe, `docs/00-discovery/05-baseline-metricas.md`, `docs/sennova/00-brief-reunion-sennova.md` y las capturas de `docs/04-construccion/evidencias/`.

## 9. Plan para cerrar las brechas (propuesta)

| Prioridad | Acción | Evidencia que produce |
|---|---|---|
| 1 | Reunión con la líder SENNOVA: aval, línea, formatos, ruta de PI (brief ya redactado) | Acta de aval; formatos |
| 2 | Agendar y ejecutar las 9 sesiones del discovery (`10-plan-contactos-y-reuniones.md`) con ficha por sesión (`12`) | Fichas, notas, AS-IS (`04`) |
| 3 | Capturar la línea base (semana típica y pico) y consolidar el acta (`06`) | `05` diligenciado; acta firmada |
| 4 | Validar los 42 RF con el área; cerrar "por confirmar" de la matriz | Matriz de trazabilidad actualizada |
| 5 | Iniciar el trámite de WhatsApp (Meta) y configurar VAPID; capa PWA con Workbox y cola offline | ADR-0001; pruebas offline; auditoría de instalabilidad |
| 6 | Módulo M5 Informes; sesión de validación del prototipo con 3–5 aprendices (SUS ≥ 70) | Evidencias de rebanada 9 y `04-instrumento-validacion.md` |
| 7 | Piloto en 1–2 fichas con indicadores pre/post y SUS | Informe de evaluación; artículo |

## 10. Anexo A — verificación de las referencias

| Referencia | Cómo se verificó | Resultado |
|---|---|---|
| Brooke (1996) | Datos estándar de la obra | Correcta |
| Genero Bocco et al. (2014) | Libro cargado en Open Notebook: edición electrónica de RA-MA, septiembre de 2014; capítulo 4 "Estudios de caso" | Correcta |
| Hevner et al. (2004) | Datos estándar; DOI 10.2307/25148625 | Agregada (faltaba) |
| Hurtado de Barrera (2015) | Libro cargado: 8.ª ed., Caracas 2015, Ediciones Quirón–Sypal; p. 123 define la **investigación proyectiva** | Correcta; se añadió el subtítulo |
| Jiménez Becerra (2024) | Libro cargado y búsqueda web: **Isabel** Jiménez Becerra, 2.ª ed., Ediciones de la U, marzo de 2024, ISBN 978-958-792-693-4; cap. 2: pregunta = proceso–objeto–contexto | Correcta |
| Ley 1581 de 2012 | Texto cargado (Función Pública): "Por la cual se dictan disposiciones generales para la protección de datos personales", 17 de octubre de 2012; DO n.º 48.587 (dato estándar) | Formato corregido (guía APA cargada) |
| Peffers et al. (2007) | Texto completo descargado; p. 56 describe los puntos de entrada alternativos | Correcta |
| Quezada Lucio (2019) | Libro cargado: 1.ª ed. Macro (Lima), octubre de 2019 (la copia cargada es la edición Marcombo 2021) | Correcta |
| Rivas (2026) | Libro cargado: RA-MA 2026, *Transformación digital en la empresa: Gestión y aplicación práctica* | Correcta; se añadió el subtítulo y se citó (digitalizar ≠ transformación digital) |
| SENA (2022) Guía de PI | Texto cargado: GIC-G-008, versión 02, junio de 2022 | Correcta; se añadió el código |
| SENA (2026) PETIC | PDF descargado desde la URL: "PETIC 2023-2026, **Versión 4**, Oficina de Sistemas, **2026**" | Año corregido (era "2023–2026") |
| Valacich y George (2024) | ISBN 9780138180072 (Pearson, 10.ª ed.) | **Año no confirmado: verificar en el libro** |
| Nudelman y Kempka (2025) | Libro cargado: *UX for AI* es de Greg Nudelman, con Daria Kempka como editora colaboradora | **Retirada**: no se usa en la ponencia (IA es Fase 5) |

## 11. Anexo B — cómo reproducir las verificaciones

```bash
# Calidad (con PostgreSQL y Redis de desarrollo levantados: docker start bienestarpro-postgres bienestarpro-redis)
pnpm -r lint && pnpm -r build && pnpm -r typecheck && pnpm -r --if-present test   # API 50/50, web 15/15
# Migraciones
ls apps/api/drizzle/*.sql | wc -l                                                     # 21
# Canales de notificación: WhatsApp y push lanzan "no configurado"
sed -n '49,70p' apps/api/src/notifications/adapters.ts
# PWA: sin service worker / manifest / offline
grep -rniE "serviceWorker|workbox|vite-plugin-pwa|indexeddb|manifest" apps/web/src apps/web/index.html apps/web/vite.config.ts
# Módulo de informes
find apps/api/src/reports -type f
# Estado del discovery (plantillas vacías)
sed -n '1,30p' docs/00-discovery/05-baseline-metricas.md
# Visibilidad del repositorio
gh repo view NFGS/bienestarpro --json visibility,licenseInfo
# Open Notebook
python3 infra/scripts/open-notebook-providers.py --dry-run
```

## 12. Segunda ronda de auditoría (2026-10-23)

Revisión contra las fuentes oficiales del evento y cierre de los pendientes de la 1.ª ronda.

### 12.1 Hallazgo crítico nuevo: la estructura no era la plantilla correcta

Se descargaron la **plantilla y la rúbrica oficiales** del encuentro (RREDSI, Nodo Quindío, rredsi.com.co):

- La plantilla **"FORMATO EN CURSO"** define **10 diapositivas**: Portada · Introducción · Problema · Objetivos · **Marco Teórico (5)** · Justificación · Metodología · Resultados Preliminares · Impactos · Referencias. **No incluye Conclusiones** (esa diapositiva pertenece a la plantilla "Terminada", de 11).
- La rúbrica de "Ponencia en Curso" pondera: Planteamiento 15 % · Metodología 15 % · Avances de resultados 15 % · Objetivos 12,5 % · **Marco teórico y referencial 12,5 %** (componentes teóricos, legales y antecedentes) · Impactos 5 % (social/económico/ambiental) · Bibliografía 5 % · Coherencia del título 5 % · **Conclusiones: N/a**. Duración: **15 min de exposición + 5 min de preguntas**.
- La versión corregida de la 1.ª ronda **omitía el Marco Teórico** (12,5 % de la nota) e incluía Conclusiones (0 %): estaba alineada con la plantilla equivocada.

**Corrección aplicada.** La ponencia se reconstruyó con **11 diapositivas**: las 10 oficiales del formato "en curso" + "Conclusiones parciales" como diapositiva 10 (antes de Referencias), conservando la honestidad metodológica de la 1.ª ronda. Verificada por render (LibreOffice → PDF → PNG) en las 11 diapositivas: sin desbordes.

### 12.2 Marco Teórico (diapositiva 5, nueva)

Cinco ejes con **antecedentes del dominio con DOI verificado por Crossref/Europe PMC** (lo que evalúa el 12,5 % de la rúbrica):

| Eje | Fuentes |
|---|---|
| PWA y aplicaciones web | Charland & Leroux (2011), CACM 54(5) 49–53, DOI 10.1145/1941487.1941504 |
| Digitalización de servicios de alimentación/bienestar | Betz et al. (2015), Waste Management 35, 218–226, DOI 10.1016/j.wasman.2014.09.015; Moran et al. (**2018**), Irish J. Med. Sci. 187(3) 561–564, DOI 10.1007/s11845-017-1710-0 |
| Usabilidad/SUS | Brooke (1996) |
| Calidad de software | Genero Bocco, Cruz-Lemus & Piattini (RA-MA) |
| Protección de datos | Ley 1581 de 2012 y Decreto 1377 de 2013 (D.O. 48.834, 27 de junio de 2013, verificado en el normograma de la DIAN) |

Referencias ampliadas de 12 a **18**, todas citadas en el texto, APA 7 en español. Correcciones puntuales: inicial "M. F." en Genero Bocco; apellido "Cruz-**Lemus**"; Moran et al. es de **2018** (vol. 187(3), no 2017); Quezada Lucio se cita por la edición **Macro 2019** (no Marcombo 2021); PETIC citado por páginas verificadas (automatización p. 7; inclusión digital pp. 7 y 17; "SENA para SENA" pp. 8–9).

### 12.3 Póster corregido (cierra P-02 para el póster)

Reescritura **preservando el formato original** (se edita el texto dentro del primer run de cada párrafo; mismos párrafos, mismos tamaños 48/20 pt, mismo `spAutoFit`). Verificado por render contra la línea base: sin desbordes ni solapes.

| Antes | Ahora |
|---|---|
| "Semillero SENNOVA — *(correo personal del ponente)*" | "Semillero de investigación SENNOVA" (sin correo personal) |
| "Completadas las fases de discovery… (14 ADR's)" | "Documentadas las fases de discovery, requisitos y arquitectura (13 ADR redactados)" |
| "entrega QR idempotente" | "entrega idempotente" (la cámara QR no está integrada; la entrega es por código) |
| "código abierto 100 %", "operación casi sin costo" | "componentes de código abierto", "costo directo de operación mínimo" |
| "optimiza la gestión… actual?." | "puede mejorar la gestión… actual?" (sin doble puntuación) |
| Referente teórico citaba **Nielsen (1994)** sin entrada en referencias | Retirado; solo cita obras con entrada (Hevner, Peffers, Charland & Leroux, Brooke, Ley 1581) |
| Metodología sin tipo ni número de indicadores | "tipo proyectivo… 19 indicadores" |
| "trazabilidad completa" | "trazabilidad documental" |

Las 5 referencias del póster se conservan (todas citadas; la rúbrica exige mínimo 5; añadir antecedentes desbordaría el área).

### 12.4 Proyecto (.docx) corregido (cierra P-02 y P-06 para el proyecto)

Mismo criterio (reemplazo entre runs, formato preservado). Cambios: "14 ADRs" → "13 ADR redactados"; "línea base instrumentada" → "instrumentos de línea base listos"; "costo casi nulo" → "costo directo mínimo" (2 lugares, incluido "stack 100 % open source" → "componentes de código abierto"); "optimiza" → "puede mejorar"; métricas "(R1–R7, C1–C4, P1–P3)" → "(R1–R7, C1–C4, P1–P3, S1–S2; T1–T3 en Fase 5)"; "Semillero SENNOVA" → "Semillero de investigación SENNOVA". **Consistencia citas↔referencias:** se añadieron las citas faltantes (SUS → Brooke, 1996; PWA → Charland & Leroux, 2011) y se eliminó la referencia huérfana de Nielsen (1994).

### 12.5 MCP de Open Notebook: causa raíz del timeout

El error `-32001 Request timed out` de `ask_simple` **no era del servidor** (el envoltorio ya usa 300 s) sino del **cliente opencode**, cuyo timeout MCP por defecto es de **5 segundos** (`McpLocalConfig.timeout`, en milisegundos). Corregido en `~/.config/opencode/opencode.jsonc` añadiendo `"timeout": 300000` al bloque `mcp.open-notebook`; `scripts/validate-config.mjs` sigue en 26/26. **Requiere reiniciar opencode** para surtir efecto. Verificación del lado servidor (2026-10-23, por stdio con el Python del venv de pipx): `tools/list`, `list_notebooks` y `ask_simple` ("¿Qué dice la Ley 1581 sobre datos sensibles?") respondieron correctamente con citas — el servidor está sano; solo el cliente necesita el reinicio.

### 12.6 Otros cierres de la 2.ª ronda

- **Diagramas DCU:** las 3 vistas generales (`dcu-general{,-a,-b}.svg`) eran páginas de error de plantuml.com; re-renderizadas **localmente** con PlantUML + Smetana (Graphviz no está instalado): válidas, con los 36 CU y sin "DEFLATE".
- **Requisitos (informe C):** 39/39 HU con criterios Gherkin; **0/36 CU con sección de excepciones** (pendiente de completar antes del piloto).
- **Seguridad (informe D):** 29 hallazgos (8 altos): credenciales por defecto públicas (migración `0005_app_role_no_superuser.sql:22`, `jwt-config.module.ts:12`, semilla `Demo1234*`), archivos Office en la raíz (S-04), TOTP sin límite de intentos (A-01), anonimato de encuestas débil en grupos pequeños (E-01/E-02) y brechas Ley 1581 (L-01..L-04). Detalle y plan en el informe D; **ningún secreto real versionado** (P-11 sigue OK).
- **CI:** el HEAD commiteado falla 4/50 por la fecha fija de `events.integration.spec.ts`; la corrección está en el árbol de trabajo pendiente de commit.
- **Nota de método:** los informes de la 1.ª ronda vivían en `/tmp/opencode/audit` y fueron borrados por limpieza externa; este documento es ahora la fuente única. Los artefactos de trabajo (scripts de corrección y renders de verificación) están en `/tmp/opencode/w` y deben persistirse en el repo si se van a reutilizar.


## 13. Cierre de brechas del artefacto (2026-11-02)

La auditoría de 2026-10-21 describía el estado de entonces. A esta fecha:

- **M5 Informes:** implementado con tablero por centro, exportación CSV y pantalla `ReportsPage`; **5/5** pruebas de integración y **2/2** web. Exportación CSV/XLSX/PDF y comparación de periodos implementadas; el envío programado queda como automatización operativa.
- **M11 IA Local:** implementado de punta a punta: migración 0030 con pgvector, sidecar FastAPI, API NestJS y pantalla `LocalAiPage`; **9/9** pruebas del sidecar, **8/8** integración con doble y **1/1 RAG real** con `qwen3.5:2b` (citas y recuperación híbrida).
- **PWA, sesión ADR-0021, anonimato de encuestas (D2), módulos por centro y TOTP** ya están implementados y verificados.
- **Línea base, discovery, SUS, aval, licencia y DNDA** siguen siendo tareas externas de investigación; no se pueden sustituir con código.
- **Cifras de la ponencia:** se mantiene el alcance de **9 módulos** (8 de gestión + IA Local). M1/M3 siguen fuera del alcance de la presentación, aunque su código histórico permanezca en el repositorio.
