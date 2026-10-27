# Glosario de la ponencia — Encuentro de Investigación 2026

**Fuente:** «Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v3).pptx».
Cubre todos los términos técnicos, conceptos de investigación, conceptos de gestión y
normas (leyes/decretos/acuerdos/políticas) mencionados en las 18 diapositivas y sus notas.
Definiciones en lenguaje sencillo con rigor académico; se indica la fuente citada en la
ponencia cuando aplica.

---

## A. Términos técnicos del sistema

### Aplicación web progresiva (PWA)
Aplicación web que se comporta como una app instalable: desde el navegador, el usuario la
«instala» en su computador o celular con ícono propio, funciona con datos offline
básicos y usa una sola base de código (Charland y Leroux, 2011). En BienestarPro es el
tipo de plataforma central del objetivo general.

### Multicanal
Un mismo mensaje se entrega por varios canales (correo, WhatsApp, notificación push)
según la preferencia del usuario. BienestarPro lo materializa en el módulo de
notificaciones con un **hub multicanal**: preferencias, plantillas y acuses.

### Hub de notificaciones
Componente central que recibe una notificación, decide por cuál canal sale, respeta las
preferencias del usuario (horario, canal, silencio) y registra el acuse de recibo.
Conector con la literatura de recordatorios por mensajería (Moran et al., 2018;
Kamaleswari, 2024).

### IA Local
Inteligencia artificial que corre **dentro de la infraestructura del área** (equipo/servidor
del SENA) en lugar de una nube externa. Sus tres pilares en la ponencia: (1) los datos no
salen del equipo, (2) no hay cobro por consulta, (3) funciona sin internet.

### RAG (Retrieval-Augmented Generation / Generación aumentada por recuperación)
Técnica en la que un modelo de lenguaje no responde «de memoria»: primero **recupera** los
fragmentos más relevantes de una base documental propia y luego **genera** la respuesta
apoyándose en esos fragmentos, con citas a la fuente (Lewis et al., 2020). Reduce la
invención (alucinaciones) porque la respuesta queda anclada al documento citado.

### Embeddings
Representaciones numéricas (vectores) del **significado** de un texto. Textos con sentido
parecido tienen vectores cercanos entre sí, lo que permite buscar por significado y no
por coincidencia literal de palabras.

### Fragmentos (chunks)
Pedazos pequeños y coherentes en que se divide un documento (por ejemplo, un artículo de
un manual) para indexarlo y recuperarlo con precisión. Pipeline del panel P12:
documentos → fragmentos y embeddings → índice.

### pgvector
Extensión de **PostgreSQL** (base de datos relacional) que almacena y busca **vectores**,
es decir, embeddings. En BienestarPro sostiene el índice de conocimiento de la IA Local.

### Modelo local (Ollama)
Modelo de lenguaje que se ejecuta en el propio equipo/servidor (Ollama es la herramienta
de gestión de modelos locales) y redacta las respuestas del asistente. Último paso del
pipeline RAG de la ponencia: «modelo local que redacta con citas».

### Frontera local / infraestructura del área
Límite dentro del cual ocurre todo el procesamiento de la IA: documentos, índice,
preguntas y respuestas. Frase del panel: «Todo ocurre dentro de la infraestructura del
área».

### Monolito modular
Arquitectura de **un solo despliegue** (un único sistema desplegado) con módulos internos
bien separados por dominios (gestión, notificaciones, encuestas…). Da la organización de
los microservicios sin su costo operativo; decisión documentada en ADR.

### Dominio
Área de negocio delimitada que agrupa sus datos y reglas (por ejemplo: fichas, encuestas,
reuniones). «Monolito modular **por dominios**» significa que cada capacidad es un módulo
independiente dentro del mismo despliegue.

### Multi-tenant (multiinquilino)
Un mismo sistema atiende a **varios inquilinos** (en este caso, centros de formación SENA),
y cada uno solo ve sus propios datos. Condición para replicar la plataforma a otros
centros sin crear sistemas paralelos.

### RLS (Row-Level Security / Seguridad a nivel de fila)
Mecanismo de la base de datos que restringe el acceso **fila por fila**: aunque un
componente de la aplicación fallara, la base misma impide que un centro lea datos de otro.
Pilar de la justificación técnica y del cumplimiento de la Ley 1581 de 2012.

### ADR (Architecture Decision Record / Registro de decisiones de arquitectura)
Documento corto que registra una decisión de arquitectura: contexto, opciones
consideradas, decisión y consecuencias. La ponencia anuncia **14 decisiones documentadas**
(13 en el pie de la lámina 9, cifra a corregir: el repositorio tiene 14 ADRs).

### Adaptadores de canal
Piezas de software que conectan el núcleo del sistema con un canal externo (correo, WhatsApp,
push) sin que el núcleo dependa del proveedor. Son las decisiones **reversibles** de la
arquitectura: cambiar o agregar un canal no reescribe el sistema.

### Cola (de mensajes)
Componente intermedio que recibe tareas (p. ej., «enviar esta notificación») y las procesa
en orden y bajo control, sin bloquear la aplicación. Aparece en el flujo de notificación:
API → **cola** → hub → canales.

### API (Interfaz de Programación de Aplicaciones)
Punto de entrada formal por el que la aplicación pide operaciones al backend. Punto de
partida de los dos flujos explicados en la lámina 9 (notificación y consulta de IA).

### Automatización 100 % en código
Toda la automatización (flujos, recordatorios, informes) está definida en el código del
sistema, versionada y auditable, en lugar de configurarse en herramientas externas tipo n8n.

### Notificación push
Mensaje que la plataforma envía al dispositivo del usuario (celular o computador) sin que
la app esté abierta. Uno de los canales conectables del hub.

### TOTP / Segundo factor (2FA)
Time-based One-Time Password: código de 6 dígitos que cambia cada 30 s y se usa como
**segundo factor** de autenticación (algo que sabes + algo que tienes). Aparece en el
módulo de Administración.

### Acuse de recibo
Confirmación registrada de que un usuario recibió/leyó una notificación. Dato clave para
la trazabilidad de los avisos del área.

### Plantilla de notificación
Modelo predefinido del texto de un aviso (con variables como fecha o ficha) que garantiza
consistencia y evita redactar de cero cada envío.

### Datos sintéticos
Datos **ficticios pero realistas** usados en demos y capturas para no exponer datos
personales reales (coherente con la Ley 1581 de 2012). La ponencia lo declara en el video
y en las capturas de interfaz.

### Auditoría (lecturas auditadas)
Registro de **quién leyó qué y cuándo**. En BienestarPro, los accesos a contactos de
emergencia quedan auditados: el acceso es restringido y rastreado.

### Anonimato por diseño
Diseño del módulo de encuestas donde la identidad del respondiente no puede asociarse a su
respuesta, por construcción del sistema (no por confidencialidad administrativa).

### Resultados agregados
Presentación de datos de encuestas como totales y porcentajes por grupo, nunca por
individuo; complemento del anonimato por diseño.

### Publicación segmentada
Publicar noticias/campañas solo para los grupos relevantes (por programa, ficha o centro),
evitando el «spam» institucional.

### Analítica básica
Medición simple de alcance de las publicaciones (lecturas, interacción) que alimenta el
tablero de indicadores.

### RSVP (Répondez s'il vous plaît)
Confirmación de asistencia a una convocatoria de reunión. En el módulo de Reuniones y
agenda: convocatoria → RSVP → recordatorios → actas.

### Acta
Documento que registra lo acordado en una reunión: fecha, asistentes, compromisos. Parte
del cierre del ciclo de reuniones.

### Ficha (SENA)
Grupo de aprendices que cursa un programa en una jornada determinada. Unidad básica de
organización del módulo de «Fichas por jornada» y del alcance del **piloto (1–2 fichas)**.

### Consentimiento (informado)
Autorización explícita del titular de datos personales para su tratamiento, exigida por la
Ley 1581 de 2012 y reglamentada por el Decreto 1377 de 2013. Gestionado en el módulo de
fichas.

### Tablero de indicadores
Panel visual con los indicadores del área (comunicación, población, satisfacción) para la
toma de decisiones; alimenta el módulo de informes.

### Piloto (1–2 fichas)
Fase de validación real con alcance acotado: se aplica la plataforma con la información
representativa de 1–2 fichas y se mide (SUS y comparación pre/post) antes de escalar.

### Capas gratuitas (free tier)
Niveles de servicio sin costo que ofrecen proveedores de nube/infraestructura; sostienen el
despliegue del piloto con «costo directo mínimo».

### Código abierto
Software cuyo código puede usarse, modificarse y auditarse libremente; base de los
componentes del sistema y de su viabilidad económica.

### Escalabilidad
Capacidad del sistema de crecer (más fichas, más centros) sin rehacerse. Argumento del
impacto tecnológico: «arquitectura modular, multi-tenant y documentada en ADR, diseñada
para escalar».

---

## B. Conceptos de investigación y metodología

### Investigación aplicada
Tipo de investigación cuyo fin es **resolver un problema concreto** mediante la generación
o aplicación de conocimiento, a diferencia de la investigación básica que amplía la teoría.
En la ponencia: «Aplicada» (Quezada Lucio, 2019).

### Método inductivo
Razonamiento que **parte de lo particular a lo general**: observaciones concretas
(reunión, entrevistas, observación) → hallazgos → requisitos → diseño. En la ponencia:
«Inductivo» (Genero Bocco et al., 2014).

### Enfoque mixto
Combinación de variables **cuantitativas** (indicadores, puntajes) y **cualitativas**
(entrevistas, observación) en el mismo estudio (Jiménez Becerra, 2024).

### Variables cuantitativas y cualitativas
- *Cuantitativas:* se expresan en números y se comparan (tiempos, porcentajes, puntaje SUS).
- *Cualitativas:* expresan experiencias y significados (opiniones, prácticas observadas).

### Técnicas de recolección de información
Procedimientos para obtener datos: en la ponencia se organizan en tres pasos
(Hurtado de Barrera, 2015): **levantamiento** de la información según requerimientos →
**caracterización** de la información → **técnicas de análisis**.

### Entrevista semiestructurada
Entrevista con guion de temas predeterminados pero con libertad para profundizar. El
instrumento es un **guion por actor** (funcionarios, instructores, voceros y aprendices).

### Observación directa
Técnica en que el investigador registra lo que ocurre en el proceso real. Instrumento:
la **ficha de observación** del día a día del área.

### Levantamiento de la información
Primer paso: reunirse con el área para levantar procesos, usuarios y necesidades.

### Caracterización de la información
Segundo paso: clasificar lo recolectado por proceso, actor y servicio; definir datos y
reglas requeridas.

### Técnicas de análisis
Tercer paso: **análisis descriptivo** (qué pasa, con cifras) y **análisis temático**
(identificación de temas y patrones en lo cualitativo), además de la trazabilidad de
requisitos a casos de uso e historias.

### Muestra
Subconjunto de la población del que se recolecta información. En la ponencia: «la
información representativa entregada por Bienestar al Aprendiz de 1–2 fichas para hacer
el piloto».

### Línea base de indicadores
Medición inicial de indicadores **antes de la intervención** (comunicación, población,
satisfacción). Habilita la comparación pre/post: sin línea base no hay evidencia de mejora.

### Comparación pre/post
Diseño que mide los mismos indicadores **antes y después** de la intervención (la
plataforma) para estimar el cambio atribuible.

### Indicadores
Medidas acordadas del desempeño. En el diagnóstico: **comunicación, población y
satisfacción**.

### Ciencia de Diseño (DSR — Design Science Research)
Paradigma de investigación en sistemas de información que **construye y evalúa un
artefacto** para resolver un problema organizacional real (Hevner et al., 2004; Peffers
et al., 2007, quien formaliza la metodología DSRM en seis etapas: identificación del
problema y motivación, definición de objetivos, diseño y desarrollo, demostración,
evaluación y comunicación).

### Artefacto
En DSR, la **construcción novedosa** que se crea para resolver el problema (aquí, la
plataforma BienestarPro con su IA Local) y que constituye la contribución de la investigación.

### Cuello de botella
Etapa que limita el desempeño del proceso. Los cuatro del diagnóstico: información
dispersa, avisos tardíos, gestión manual, conocimiento sin organizar.

### Baja alfabetización digital
Nivel bajo de habilidades para usar tecnología digital. Condiciona el diseño: la
interfaz debe ser simple y accesible («la simplicidad es un requisito, no un lujo»).

### Estudio de caso único
Diseño que estudia profundamente **un** caso (aquí, el CCYT y su piloto de 1–2 fichas).
Limitación declarada: no busca generalización estadística sino evidencia de viabilidad.

### Grupo de control
Grupo de comparación que no recibe la intervención. **Ausente** en este diseño
(limitación declarada): la comparación es contra la línea base del mismo proceso, no
contra un grupo paralelo.

### Resultados descriptivos
Resultados que describen lo observado (alcance, trazabilidad, usabilidad percibida) sin
inferencia causal estadística. Limitación declarada, coherente con la fase del proyecto.

### Resultados parciales
Lo ya demostrado con evidencia en la fase en curso: plataforma construida (trazabilidad:
9 módulos, 34 RF, 30 CU, 31 HU, 12 RNF, 14 ADR) e IA Local en desarrollo. **No** miden
efecto.

### Impactos (esperados)
Efectos previstos que **aún no están medidos**, en seis dimensiones: institucional,
académico, social, económico, tecnológico y ambiental. Frase clave: «esperados, no
medidos».

### Conclusiones parciales
Conclusiones válidas **al estado actual** del proyecto: sistema único con trazabilidad,
IA Local con citas sin sacar datos, y DSR llevando un problema real hasta una plataforma
lista para piloto.

### Limitaciones
Reconocimiento explícito de lo que el estudio **no** puede afirmar: caso único, 1–2
fichas, sin grupo de control, resultados descriptivos.

### Próximos pasos
Ruta declarada: completar SUS y pre/post · ampliar la base de conocimiento de la IA ·
capacitar al personal · mejora continua · replicar en otros centros.

### Semillero de investigación
Estructura de formación e investigación en la que participan estudiantes guiados por
asesores. Aquí: **E-QUID** (SENA).

### Encuentro (departamental) de semilleros de investigación
Evento académico donde los semilleros socializan resultados; contexto del evento de la
ponencia (2026).

### Ponencia en curso
Modalidad de presentación en la que se expone una **investigación en desarrollo** (no
finalizada): por eso los marcos «parciales» y «esperados» de la ponencia.

### Pregunta de investigación
Pregunta que articula el estudio. Literal de la ponencia: «¿En qué medida una plataforma
web progresiva (PWA), multicanal y con IA Local mejora la gestión operativa y la
comunicación del área de Bienestar al Aprendiz del Centro de Comercio y Turismo del SENA,
frente al proceso manual anterior?»

### Transformación digital
Adopción de tecnologías para rediseñar procesos y servicios (Rivas, 2026). Eje teórico que
enmarca la PWA y la automatización.

---

## C. Conceptos de requisitos, usabilidad y calidad

### Requisito funcional (RF)
Qué debe **hacer** el sistema (funciones observables). BienestarPro: 34 RF.

### Requisito no funcional (RNF)
Qué calidad debe tener el sistema (seguridad, rendimiento, usabilidad, disponibilidad).
BienestarPro: 12 RNF.

### Caso de uso (CU)
Descripción de una interacción entre un actor y el sistema para lograr un objetivo, con
flujos principal, alternos y de excepción. BienestarPro: 30 CU.

### Historia de usuario (HU)
Requisito expresado desde la perspectiva del usuario: «Como [rol], quiero [función] para
[beneficio]», con criterios de aceptación. BienestarPro: 31 HU.

### Trazabilidad (RF ↔ CU ↔ HU)
Enlace verificable entre requisito → caso de uso → historia de usuario: cada cosa que se
construye tiene origen y justificación rastreable. La ponencia la usa como evidencia de
seriedad metodológica.

### Usabilidad
Facilidad con que los usuarios usan el sistema para lograr sus objetivos
(Weichbroth, 2020, estudio sistemático sobre usabilidad en aplicaciones móviles).

### UX (Experiencia de usuario)
Experiencia integral del usuario con el producto: percepción, emociones, eficiencia;
incluye el diseño de la interacción con la IA (Nudelman, 2025, *UX for AI*).

### SUS (System Usability Scale)
Cuestionario estandarizado de usabilidad: 10 ítems de respuesta tipo Likert, puntaje de
0 a 100 (Brooke, 1996). Referencia práctica: 68 = promedio de la industria. Es el
instrumento de la validación del objetivo específico 4.

### WCAG 2.1 AA
Web Content Accessibility Guidelines (versión 2.1, nivel AA): estándar de accesibilidad
web del W3C. Compromiso declarado de la interfaz («Accesibilidad WCAG 2.1 AA»).

### Accesibilidad
Propiedad de que personas con distintas capacidades y contextos puedan usar el sistema
(contraste, tamaños, navegación clara). Sostenida por los 5 principios de interfaz.

### Texto base 18 px / botones 48 px
Tamaños mínimos de interfaz definidos por la baja alfabetización digital y usos en
pantallas pequeñas: legibilidad cómoda y blancos táctiles suficientes.

### Una acción principal por pantalla
Principio de diseño: cada pantalla tiene una única tarea central; reduce carga cognitiva
para usuarios con baja alfabetización digital.

### Prueba de usabilidad
Evaluación con usuarios reales realizando tareas, mediada aquí por SUS y observación.
Pendiente en el piloto («Evaluación en curso»).

---

## D. Marco legal y normativo

### Ley 1581 de 2012 (17 de octubre de 2012, D.O. n.º 48.587)
**Estatuto General de Protección de Datos Personales** en Colombia (habeas data). Define
dato personal, dato sensible, tratamiento, consentimiento informado, derechos del titular
(ACAR: acceso, actualización, corrección, actualización/supresión) y responsabilidades del
responsable del tratamiento. Es la base del cumplimiento del proyecto: consentimientos,
RLS, auditoría y no indexación de datos personales.

### Habeas data (concepto asociado)
Derecho constitucional (art. 15 C.P.) a conocer, actualizar y rectificar la información
recogida sobre las personas en bancos de datos. Fundamento de la Ley 1581.

### Dato personal y dato sensible (conceptos asociados)
- **Dato personal:** cualquier información asociada a una persona (nombre, documento,
  contacto).
- **Dato sensible:** categorías de mayor protección (salud, biometría, afiliaciones…).
  Los contactos de emergencia y las encuestas exigen los controles más estrictos del
  sistema (acceso restringido, lecturas auditadas, anonimato por diseño).

### Decreto 1377 de 2013 (27 de junio de 2013, D.O. n.º 48.834)
Reglamenta parcialmente la **Ley 1581 de 2012**: autorizaciones, avisos de privacidad,
términos y condiciones del tratamiento y manuales de políticas de datos. Es la
reglamentación operativa que BienestarPro sigue para capturar consentimientos.

### Acuerdo 9 de 2024 del SENA (5 de noviembre de 2024, D.O. n.º 52.947 del 21 de noviembre de 2024)
**Reglamento del Aprendiz SENA.** Define deberes, derechos y **beneficios del plan
nacional integral de bienestar al aprendiz**; es el marco del dominio del proyecto
(bienestar) y de la normativa que la IA Local puede consultar con citas.

### CONPES 4144 de 2025 (14 de febrero de 2025, DNP)
**Política Nacional de Inteligencia Artificial** de Colombia. Fija principios de uso
responsable de la IA (incluida la soberanía y seguridad de datos). Fundamento del uso
responsable y declarado de la IA Local (se declara que es IA, con citas y revisión humana).

### PETIC SENA 2023-2026 (versión 4, 2026)
Plan Estratégico de Tecnologías de la Información y las Comunicaciones del SENA.
Alinea el proyecto con la agenda institucional de tecnología; la justificación
institucional cita su cumplimiento.

### Transformación digital (marco)
Proceso de integración de tecnologías digitales en los procesos y servicios para generar
valor (Rivas, 2026). Eje teórico institucional de la ponencia.

---

## E. Mapa de autores y fuentes (qué aporta cada uno)

| Autor(es) / Fuente | Año | Eje en la ponencia | Aporte |
|---|---|---|---|
| Hevner, March, Park y Ram | 2004 | Ciencia de Diseño | Fundan el DSR en investigación de SI (*MIS Quarterly*): construir y evaluar artefactos para problemas organizacionales |
| Peffers, Tuunanen, Rothenberger y Chatterjee | 2007 | Ciencia de Diseño | Metodología DSRM (6 etapas) para ejecutar DSR |
| Genero Bocco, Cruz-Lemus y Piattini Velthuis | 2014 | Requisitos / método inductivo | Métodos de investigación en ingeniería del software |
| Valacich y George | 2024 | Requisitos | Análisis y diseño moderno de sistemas (10.ª ed.) |
| Brooke | 1996 | Usabilidad | Escala SUS («quick and dirty» usability scale) |
| Weichbroth | 2020 | Usabilidad | Estudio sistemático de usabilidad en apps móviles (*IEEE Access*) |
| Nudelman | 2025 | UX | *UX for AI*: diseñar la experiencia con IA |
| Charland y Leroux | 2011 | PWA | Debate Web vs. nativo (*CACM*); antecedente conceptual de la PWA |
| Rivas | 2026 | Transformación digital | Gestión y aplicación práctica de la transformación digital |
| Moran, O'Loughlin y Kelly | 2018 | Recordatorios por mensajería | Efecto de SMS en asistencia a citas de salud |
| Kamaleswari | 2024 | Recordatorios por mensajería | Recordatorios por WhatsApp y adherencia a medicamentos |
| Lewis et al. | 2020 | IA Local y RAG | Artículo fundacional de RAG (*NeurIPS* 33) |
| Quezada Lucio | 2019 | Metodología | Investigación aplicada y estadística aplicada |
| Hurtado de Barrera | 2015 | Metodología | Técnicas de recolección; comprensión holística de la metodología |
| Jiménez Becerra | 2024 | Metodología | Enfoque mixto; triangulación («triángulos para su construcción») |
| Ley 1581 de 2012 | 2012 | Marco legal | Protección de datos personales (Colombia) |
| Decreto 1377 de 2013 | 2013 | Marco legal | Reglamentación de la Ley 1581 |
| Acuerdo 9 de 2024 (SENA) | 2024 | Marco legal | Reglamento del Aprendiz y plan integral de bienestar |
| CONPES 4144 de 2025 (DNP) | 2025 | Marco legal | Política Nacional de IA (uso responsable) |
| PETIC SENA 2023-2026 | 2026 | Marco institucional | Plan estratégico de TI del SENA |

---

## F. Siglas y abreviaturas

| Sigla | Significado |
|-------|-------------|
| PWA | Progressive Web App (aplicación web progresiva) |
| IA | Inteligencia artificial |
| RAG | Retrieval-Augmented Generation (generación aumentada por recuperación) |
| DSR | Design Science Research (Ciencia de Diseño) |
| ADR | Architecture Decision Record (registro de decisiones de arquitectura) |
| RLS | Row-Level Security (seguridad a nivel de fila) |
| API | Application Programming Interface |
| RF | Requisito funcional |
| RNF | Requisito no funcional |
| CU | Caso de uso |
| HU | Historia de usuario |
| SUS | System Usability Scale |
| UX | User Experience (experiencia de usuario) |
| WCAG | Web Content Accessibility Guidelines |
| TOTP | Time-based One-Time Password |
| RSVP | Confirmación de asistencia |
| px | Píxel (unidad de medida de interfaz) |
| PETIC | Plan Estratégico de Tecnologías de la Información y Comunicaciones |
| CONPES | Consejo Nacional de Política Económica y Social (documento de política pública) |
| DNP | Departamento Nacional de Planeación |
| D.O. | Diario Oficial (Gaceta oficial de Colombia) |
| SENA | Servicio Nacional de Aprendizaje |
| CCYT | Centro de Comercio y Turismo |
| ADSO | Tecnólogo en Análisis y Desarrollo de Software |
| E-QUID | Semillero de investigación del proyecto |

---

## G. Contexto técnico del stack real (respaldo ante preguntas del jurado)

Términos que **no aparecen en las diapositivas** pero que podrían surgir si el jurado
pregunta por la implementación concreta (están en los ADR del repositorio):

- **NestJS (Fastify):** framework backend Node con arquitectura modular por dominios.
- **React 19 + TypeScript + Vite:** frontend de la PWA.
- **vite-plugin-pwa + Workbox:** generación del service worker (caché y modo offline de
  la PWA).
- **PostgreSQL:** base de datos principal (con RLS y pgvector).
- **Redis + BullMQ:** cola de tareas para el flujo de notificaciones (patrón outbox).
- **Sidecar Python (FastAPI):** servicio separado para IA/ETL/analítica (RAG).
- **12-Factor:** principios para aplicaciones desplegables en la nube (configuración por
  variables de entorno, procesos sin estado, etc.).
- **Patrón outbox:** registrar la intención de enviar una notificación en la base antes
  de publicarla a la cola, garantizando que no se pierden mensajes.
