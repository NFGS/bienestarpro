#!/usr/bin/env python3
"""Notas del orador de la versión v3 (18 diapositivas).

Cada nota: tiempo, qué decir, y el texto íntegro del panel para lectura accesible.
El contenido refleja los cambios de la líder del semillero: sin «entregado», sin
refrigerios ni portería, con la IA Local como módulo nuevo y el piloto como siguiente paso.
"""

PANEL_TEXT = {
    "P4": """Objetivo general
Desarrollar una plataforma web progresiva y multicanal que centralice la gestión del área de Bienestar al Aprendiz del Centro de Comercio y Turismo, incorporando una aplicación de IA Local que permita la consulta y conocimiento institucional.
Objetivos específicos
Diagnosticar el proceso actual con entrevistas, observación y una línea base de indicadores.
Diseñar la arquitectura, la experiencia de usuario para baja alfabetización digital y los módulos de gestión, notificaciones, contactos, noticias, encuestas, reuniones e informes.
Integrar una aplicación de IA Local basada en RAG, con datos que no salen del equipo.
Aplicar la solución en el piloto de 1–2 fichas con la información representativa entregada por el área.
Información centralizada
Avisos oportunos
Conocimiento accesible
Datos protegidos""",
    "P5": """Técnica
Arquitectura modular y multi-tenant, con aislamiento de datos (RLS) si se llega a aplicar a otros centros de formación y automatización 100 % en código.
Social
Información oportuna y canales claros, con interfaces simples para baja alfabetización digital.
Institucional
Trazabilidad, indicadores y cumplimiento de la Ley 1581 de 2012; alineada con el PETIC (SENA, 2026).
Investigativa
Design Science Research (Hevner et al., 2004): un artefacto evaluado con evidencia, replicable en otros centros.
Económica
Costo directo mínimo en el piloto: capas gratuitas, componentes de código abierto e IA local sin cobro por consulta.""",
    "P6": """Ciencia de Diseño (DSR)
Hevner et al. (2004); Peffers et al. (2007)
Ciclo de diseñar, construir y evaluar
Requisitos
Genero Bocco et al. (2014); Valacich y George (2024)
RF ↔ CU ↔ HU
Usabilidad y UX
Brooke (1996); Weichbroth (2020); Nudelman (2025)
Escala SUS; interfaz simple
PWA y transformación digital
Charland y Leroux (2011); Rivas (2026)
Frontend PWA
Recordatorios por mensajería
Moran et al. (2018); Kamaleswari (2024)
Hub de notificaciones y reuniones
IA Local y RAG
Lewis et al. (2020)
Asistente de IA Local
Marco legal
Ley 1581 de 2012; Decreto 1377 de 2013; Reglamento del Aprendiz SENA (Acuerdo 9 de 2024); PETIC SENA (2023-2026); CONPES 4144 de 2025
Consentimientos, RLS, auditoría y uso responsable de la IA

Columna «Aporta» (solo en notas; el panel no la dibuja)
Ciencia de Diseño: construyen y evalúan un artefacto para un problema organizacional real.
Requisitos: especifican con trazabilidad (requisito → caso de uso → historia de usuario).
Usabilidad y UX: miden la facilidad de uso y diseñan la experiencia con IA.
PWA: una sola aplicación instalable en computador y celular.
Recordatorios: favorecen la asistencia y la adherencia.
IA Local y RAG: responden desde documentos propios, con citas verificables.
Marco legal: protección de datos, propiedad intelectual y transformación digital.""",
    "P7": """Tipo de investigación
Aplicada
(Quezada Lucio, 2019)
Método
Inductivo
(Genero Bocco et al., 2014)
Enfoque
Mixto, con variables cuantitativas y cualitativas
(Jiménez Becerra, 2024)
Técnicas de recolección de información
(Hurtado de Barrera, 2015)
Levantamiento de la información de acuerdo con los requerimientos
Reuniones con el área de Bienestar al Aprendiz: procesos, usuarios y necesidades.
Caracterización de la información
Clasificación por proceso, actor y servicio; datos y reglas requeridas.
Técnicas de análisis
Análisis descriptivo y temático; trazabilidad de requisitos a casos de uso e historias.
Muestra
La información representativa entregada por Bienestar al Aprendiz de 1-2 fichas para hacer el piloto.""",
    "P8": """Reunión con el área
Levantamiento de procesos, usuarios y necesidades de Bienestar al Aprendiz.
Realizada
Entrevistas semiestructuradas
Guion por actor: funcionarios, instructores, voceros y aprendices.
Instrumento elaborado
Observación directa
Ficha para registrar cómo opera el área en el día a día.
Instrumento elaborado
Línea base de indicadores
Comunicación, población y satisfacción; se mide antes del piloto.
Por medir
Elaboración propia a partir de la reunión con el área""",
    "P9": """Administración
Usuarios, roles, centros, auditoría y segundo factor (TOTP)
Fichas por jornada
Programas, fichas, aprendices, instructores y consentimientos
Notificaciones
Hub multicanal: correo, WhatsApp y push, con preferencias, plantillas y acuses
Contactos de emergencia
Acceso restringido y lecturas auditadas
Noticias y campañas
Publicación segmentada y analítica básica
Encuestas
Anonimato por diseño y resultados agregados
Reuniones y agenda
Convocatoria, confirmación (RSVP), recordatorios y actas
Informes
Informes consolidados periódicos y tablero de indicadores
IA Local
Preguntas sobre la normativa y los manuales del área, con citas; clasificación de mensajes
8 módulos de gestión + IA Local""",
    "P10": """Qué hace
Responde preguntas sobre manuales y normativa del área, con citas a la fuente.
Clasifica mensajes por tema y tono.
Tus datos no salen del equipo
Sin cobro por consulta
Funciona sin internet""",
    "P11": """Documentos del área
Fragmentos y embeddings locales
Índice en pgvector
Pregunta de la persona
Recuperación de los fragmentos más relevantes
Modelo local (Ollama) redacta con citas
Todo ocurre dentro de la infraestructura del área
Cita su fuente
Una persona revisa
Sin datos personales en el índice
Se declara que es IA
RAG: Lewis et al. (2020)""",
    "P12": """Fichas
Mis preferencias
Noticias y campañas
Reuniones y agenda
Texto base de 18 px
Botones de 48 px
Una acción principal por pantalla
Accesibilidad WCAG 21 AA
Colores de la marca SENA""",
    "P13": """Plataforma amigable para todos
Interfaz simple y accesible, diseñada con y para funcionarios, instructores y aprendices con baja alfabetización digital: texto base de 18 px, botones de 48 px y una acción principal por pantalla.
IA Local en desarrollo para consultar manuales y normativa
Documentación técnica del sistema
Evaluación en curso: SUS y comparación pre/post (1–2 fichas)""",
    "P14": """Institucional
Gestión centralizada, con trazabilidad e indicadores para decidir.
Académico
El proyecto se desarrolla para dar solución a una problemática interna del Centro de Comercio y Turismo (CCYT), de acuerdo con lo visto en el programa de formación y con el uso de herramientas tecnológicas innovadoras.
Social
Información oportuna, canales claros e interfaces simples, con formación en alfabetización digital al equipo de trabajo del área y a los aprendices, que da valor agregado a toda la comunidad SENA.
Económico
Menos reprocesos y operación de costo directo mínimo.
Tecnológico
Arquitectura modular, multi-tenant y documentada en ADR, diseñada para escalar.
Ambiental
Menos papel en formularios y avisos.""",
    "P15": """La plataforma reemplaza hojas de cálculo y formularios en papel por un sistema único, con trazabilidad.
La IA Local permite consultar el conocimiento del área con citas, sin sacar datos del equipo.
La Ciencia de Diseño permitió llevar un problema real hasta una plataforma en desarrollo, lista para su piloto.
Limitaciones
Caso único · 1–2 fichas · sin grupo de control · resultados descriptivos
Próximos pasos
Completar SUS y pre/post
Ampliar la base de conocimiento de la IA
Capacitar al personal
Mejora continua según los requerimientos y necesidades de funcionarios, instructores y aprendices
Replicar en otros centros""",
}

NOTES: dict[int, str] = {
    1: """[0:30] Saludo y presentación. Presentarse como estudiante del Tecnólogo en Análisis y Desarrollo de Software (ADSO) y del Semillero E-QUID. Anunciar el título: «BienestarPro: plataforma web progresiva y multicanal para la gestión del área de Bienestar al Aprendiz, con aplicación de IA Local». Mensaje: el sistema está en desarrollo; el piloto en 1–2 fichas es el siguiente paso.""",
    2: """[0:45] Contexto: el área acompaña a una población numerosa de aprendices con noticias, encuestas, reuniones y contactos de emergencia. Antes se operaba con hojas de cálculo, formularios en papel y mensajería dispersa: información fragmentada y avisos tardíos. El proyecto centraliza esa operación e incorpora IA Local para consultar el conocimiento del área sin sacar datos del equipo. Cerrar con la frase de énfasis.""",
    3: """[0:45] Recorrer los cuatro cuellos de botella: información dispersa, avisos tardíos, gestión manual y conocimiento sin organizar. Subrayar el condicionante de la baja alfabetización digital. Cerrar leyendo la pregunta de investigación tal como aparece en la lámina.""",
    4: """[0:45] Leer el objetivo general. Los cinco objetivos específicos son: diagnóstico, diseño, IA Local, aplicación en el piloto y validación con SUS/pre-post. No leerlos uno por uno: son las fases del cronograma.""",
    5: """[0:45] Cinco justificaciones: técnica, social, institucional, investigativa y económica. En la técnica, detenerse en el aislamiento de datos por centro (RLS) como condición para replicar a otros centros. En la económica, decir «costo directo mínimo».""",
    6: """[1:00] Siete ejes; cada uno se conecta con una decisión real del sistema. En el marco legal, destacar el Acuerdo 9 de 2024 (Reglamento del Aprendiz: beneficios del plan nacional integral de bienestar al aprendiz), la Ley 1581 y el CONPES 4144 de 2025 sobre IA.""",
    7: """[1:00] Metodología: investigación aplicada, método inductivo y enfoque mixto, con variables cuantitativas y cualitativas. Las técnicas de recolección tienen tres pasos: levantamiento de la información de acuerdo con los requerimientos, caracterización de la información y técnicas de análisis. La muestra es la información representativa entregada por el área para 1–2 fichas del piloto.""",
    8: """[1:00] Diagnóstico inicial, objetivo específico 1. Parte de la reunión con el área de Bienestar al Aprendiz para levantar procesos, usuarios y necesidades. De ahí salen tres instrumentos: guion de entrevistas por actor, ficha de observación y línea base de indicadores, que se mide antes del piloto. El video resume el recorrido: del proceso anterior con herramientas dispersas a los cuatro hallazgos que originan los requisitos. Es una representación ilustrativa elaborada a partir de la reunión.""",
    9: """[1:00] Explicar el flujo de una notificación (API, cola, hub y canales) y el de una consulta de IA (API, servicio de IA, modelo local y pgvector, dentro de la frontera local). Aclarar qué decisiones son reversibles: los adaptadores de canal. Hoy solo el correo está operativo; WhatsApp y push son conectables.""",
    10: """[0:45] Once módulos: nueve del MVP, entre ellos la IA Local, más servicio de alimentación y equipos portátiles, activables por centro. Leyenda: 9 módulos del MVP + 2 activables por centro. No leer las tarjetas; dar dos ejemplos: notificaciones con preferencias y acuses, y contactos de emergencia con acceso restringido y lecturas auditadas.""",
    11: """[1:30] Qué es IA local y por qué importa en nuestra región: los datos no salen del equipo, no hay cobro por consulta y funciona sin internet. El video es una simulación rotulada con datos sintéticos: la persona pregunta, el asistente responde con pasos y cita la fuente, clasifica un mensaje por tema y tono, y sigue respondiendo sin conexión. Insistir: la IA propone, una persona revisa y decide.""",
    12: """[1:00] Seguir el recorrido de izquierda a derecha: documentos del área, fragmentos y embeddings locales, índice en pgvector, la pregunta de la persona, la recuperación de los fragmentos más relevantes y el modelo local que redacta con citas. Todo ocurre dentro de la infraestructura del área.""",
    13: """[0:45] Por qué la simplicidad es un requisito (baja alfabetización digital) y cómo se valida: con la escala SUS. Las capturas son del sistema real con datos sintéticos.""",
    14: """[1:00] Las cifras muestran trazabilidad y alcance, no efecto: once módulos, cincuenta y siete requisitos funcionales, cincuenta y tres casos de uso, cincuenta y siete historias de usuario, catorce requisitos no funcionales y dieciocho decisiones de arquitectura. El trabajo de diseño con y para funcionarios, instructores y aprendices es lo que hace amigable la plataforma. El efecto lo mide la evaluación en curso (SUS y pre/post). No inventar resultados.""",
    15: """[0:45] Seis impactos esperados; son esperados, no medidos. Destacar el académico (el proyecto responde a una problemática interna del CCYT y aplica herramientas tecnológicas innovadoras vistas en el programa de formación) y el social (formación en alfabetización digital al equipo del área y a los aprendices, con valor agregado a la comunidad SENA).""",
    16: """[1:00] Tres conclusiones, las limitaciones (caso único, 1–2 fichas, sin grupo de control, resultados descriptivos) y los cinco próximos pasos: completar SUS y pre/post, ampliar la base de conocimiento de la IA, capacitar al personal, la mejora continua para adecuar el sistema a las necesidades de funcionarios, instructores y aprendices, y replicar en otros centros.""",
    17: """[0:05] No leer. Disponible para preguntas. El sustento combina metodología (Ciencia de Diseño, investigación aplicada, método inductivo y enfoque mixto), usabilidad, PWA, RAG y normativa colombiana de protección de datos.""",
    18: """[0:15] Agradecer al área de Bienestar al Aprendiz, al Semillero E-QUID y al Encuentro Departamental de Semilleros de Investigación 2026. Abrir el espacio de preguntas.""",
}

# El texto íntegro de cada panel se añade a las notas de su diapositiva.
PANEL_FOR_SLIDE = {
    4: "P4", 5: "P5", 6: "P6", 7: "P7", 8: "P8", 10: "P9", 11: "P10",
    12: "P11", 13: "P12", 14: "P13", 15: "P14", 16: "P15",
}

for slide_no, panel in PANEL_FOR_SLIDE.items():
    NOTES[slide_no] = NOTES[slide_no] + "\n\nTexto íntegro del panel (lectura accesible):\n" + PANEL_TEXT[panel]
