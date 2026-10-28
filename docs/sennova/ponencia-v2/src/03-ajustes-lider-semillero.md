# 03 — Ajustes solicitados por la líder del semillero (v3 sobre el archivo del autor)

**Base de trabajo:** `build/usuario/BASE-usuario-ajustada-20261027.pptx` (copia exacta del archivo
`... v2) (sin animaciones).pptx` tal como lo dejó el autor el 2026-10-27 02:35). **Nunca se regenera
desde `assemble.py`**: se edita una copia, in situ, conservando lo que el autor hizo.

## 0. Lo que el autor ya cambió y debe conservarse (inventario verificado)

| Qué | Dónde | Detalle |
|---|---|---|
| 18 diapositivas | todo | Se insertó la diapositiva 8 «Diagnostico inicial» (solo el título, sin tilde) |
| Texto vivo **justificado** (`algn="just"`) | diap. 2, 3 (grupos), 7, 17 | Es la razón del primer ajuste: el texto de las imágenes debe quedar justificado igual |
| Cursiva en lo que va entre paréntesis | diap. 3 («PWA»), 9 («ADR») | Se aplica solo al contenido, no a los paréntesis (`(` `)` quedan en redonda). **Se conserva ese criterio** |
| Portada | diap. 1 | Quitó subtítulo, "Estudiante…", "Semillero…" y "Encuentro…"; dejó «Modalidad: Ponencia en Curso» |
| Introducción | diap. 2 | Presente + primera persona: «Desde mi perspectiva, estoy proponiendo el proyecto BienestarPro…»; quitó la frase de «entregado» |
| Títulos | 14–16 | «Resultados parciales», «Impactos parciales», «Conclusiones parciales» |
| Cierre | diap. 18 | Quitó la línea institucional de la plantilla propia |
| Animaciones (Fundido, preset 10, 600 ms, un clic por elemento; `withEffect` para grupos) | diap. 3, 4, 5, 6, 10 | Apuntan a los `id` de forma de las capas: **hay que conservar esos `id`** donde la capa sobrevive |
| Videos | 1, 2, 9, 11, 14, 18 | V1, V2, V3, V4, V5, V6 (los `.mp4` pueden reemplazarse con el mismo nombre interno) |

## 1. Decisiones de diseño tomadas por la líder (instrucciones literales del autor)

1. **Texto de las imágenes justificado** (`text-align: justify` + últimas líneas a la izquierda; guionado `lang=es`).
   Aplica a párrafos de dos o más líneas; títulos, chips y rótulos de una línea no cambian.
2. **Cursiva en lo que va entre paréntesis**, en texto vivo, paneles y videos, **excepto Bibliografía**.
   Convención del autor: cursiva solo para el contenido (`PWA`), paréntesis en redonda.
3. **Estilo y colores iguales en toda la presentación.** Se elimina todo lo propio de IA Local:
   - fondo navy completo (diap. 11 y 12) → fondo claro con onda, igual que el resto;
   - cian `#50E5F9` → fuera (paneles, videos, títulos); el acento es el **verde SENA** (`#39A900`/`#007832`);
   - tarjeta IA Local destacada en navy con etiqueta «Nuevo» → tarjeta **idéntica** a las otras ocho (sin etiqueta);
   - logo SENA blanco → logo SENA a color.
   Se actualiza `02-direccion-de-arte.md` §2: el cian ya no existe en la paleta.
4. **«Semillero SENNOVA» → «Semillero E-QUID».** No cambia «SENNOVA» como sistema de I+D+i ni el título de la
   *Guía de propiedad intelectual SENNOVA* (referencia bibliográfica).

## 2. Textos nuevos (literales)

### Diap. 4 · Objetivos
- **General:** «Desarrollar una plataforma web progresiva y multicanal que centralice la gestión del área de Bienestar al
  Aprendiz del Centro de Comercio y Turismo, incorporando una aplicación de IA Local que permita la consulta y conocimiento institucional.»
- **Específicos (4, ajuste posterior del autor del 2026-10-27):** la líder pidió «solo 5», unificar 2 y 3 y
  eliminar el 6. Unificar 2+3 y borrar el 6 dejaba 4, y el quinto llegó a ser el **piloto**. El autor ajustó
  después (2026-10-27, tarde): fuera el objetivo de validación y abrevia el 2, con lo que quedan **cuatro**
  específicos en rejilla 2×2 (más legible que la rejilla asimétrica de cinco):
  1. «Diagnosticar el proceso actual con entrevistas, observación y una línea base de indicadores.»
  2. «Diseñar la arquitectura, la experiencia de usuario para baja alfabetización digital y los módulos de gestión, notificaciones, contactos, noticias, encuestas, reuniones e informes.»
  3. «Integrar una aplicación de IA Local basada en *RAG*, con datos que no salen del equipo.»  *(sigla sin paréntesis: sin cursiva)*
  4. «Aplicar la solución en el piloto de 1–2 fichas con la información representativa entregada por el área.»
  - Rejilla de P4 con 4: dos tarjetas arriba (1 y 2) + dos abajo (3 y 4). - Chips al pie (sin cambio): Información centralizada · Avisos oportunos · Conocimiento accesible · Datos protegidos.
  - **Divergencia registrada:** el protocolo de investigación y la ficha de registro del semillero mantienen **cinco**
    objetivos específicos (el quinto es el de validación con el área). La lámina presenta cuatro de ellos. La
    evaluación con el área (SUS y comparación pre/post) sigue descrita en la diapositiva 14 como evaluación en
    curso, y la actividad de validación permanece en el alcance del piloto. La unificación definitiva de la
    lista de objetivos entre protocolo, ficha y lámina es una decisión pendiente del autor.

### Diap. 5 · Justificación
- **Técnica:** «Arquitectura modular y multi-tenant, con aislamiento de datos *(RLS)* si se llega a aplicar a otros centros de formación y automatización 100 % en código.»
  *(el autor escribió «si se llega aplicar»; se corrige la preposición «a»)*
- Resto sin cambio.

### Diap. 6 · Marco teórico y legal
- **Marco legal · Fuentes:** «Ley 1581 de 2012; Decreto 1377 de 2013; Reglamento del Aprendiz SENA (Acuerdo 9 de 2024); PETIC SENA (2023-2026); CONPES 4144 de 2025».
  Se retira «SENA (2022)» (Guía de PI) y «SENA (2026)» pasa a «PETIC SENA (2023-2026)».
  **Marco legal adicional verificado en fuente oficial (2026-10-27):**
  - **Acuerdo 9 de 2024** (5-nov-2024, D. O. 52.947 de 21-nov-2024): Reglamento del Aprendiz SENA; reconoce el derecho a los beneficios del plan nacional integral de bienestar al aprendiz. Fuente: normograma.sena.edu.co/compilacion/docs/acuerdo_sena_0009_2024.htm
  - **CONPES 4144 de 2025** (14-feb-2025): Política Nacional de Inteligencia Artificial. Fuente: DNP, colaboracion.dnp.gov.co/CDT/Conpes/Económicos/4144.pdf
  - **No incluido (no verificado):** Decreto 767 de 2022 (Gobierno Digital). Se deja fuera hasta confirmarlo en fuente oficial.
- **En el sistema (marco legal):** «Consentimientos, RLS, auditoría y uso responsable de la IA».
- **DSR · En el sistema:** «Las seis fases del proyecto» → «Ciclo de diseñar, construir y evaluar». *(la Metodología ya no usa las seis fases; sin esto la tarjeta queda colgando)*
- Se añaden a la Bibliografía: *Acuerdo 9 de 2024*, *CONPES 4144 de 2025*; se retira la entrada *Guía de propiedad intelectual SENNOVA (2022)* por quedar sin cita.

### Diap. 7 · Metodología (nueva por completo)
- **Título:** `Metodología`
- Fila de atributos (3 tarjetas): **Tipo de investigación:** Aplicada · **Método:** Inductivo · **Enfoque:** Mixto, con variables cuantitativas y cualitativas
- **Técnicas de recolección de información — cómo se recopiló la información (pasos):**
  1. **Levantamiento de la información** de acuerdo con los requerimientos — «Reuniones con el área de Bienestar al Aprendiz: procesos, usuarios y necesidades.»
  2. **Caracterización de la información** — «Clasificación por proceso, actor y servicio; datos y reglas requeridas.»
  3. **Técnicas de análisis** — «Análisis descriptivo y temático; trazabilidad de requisitos a casos de uso y historias.»
- **Muestra:** «La información representativa entregada por Bienestar al Aprendiz de 1-2 fichas para hacer el piloto.»
- **Citas dentro de cada atributo** (contenido en cursiva, paréntesis en redonda; cada una verificada en el texto de la fuente cargada en Open Notebook, 2026-10-27):
  - Tipo *Aplicada* → «(Quezada Lucio, 2019)»: define la investigación aplicada como la que busca la aplicación de los conocimientos adquiridos.
  - Método *Inductivo* → «(Genero Bocco et al., 2014)»: distingue métodos inductivos (de la observación se induce la teoría) y deductivos.
  - Enfoque *Mixto* → «(Jiménez Becerra, 2024)»: desarrolla el enfoque mixto frente al cuantitativo y al cualitativo.
  - Técnicas de recolección y de análisis → «(Hurtado de Barrera, 2015)»: trata las técnicas e instrumentos de recolección y las técnicas de análisis.
  Así las cuatro referencias metodológicas quedan citadas donde dicen algo, sin referencias huérfanas.
- Se retira el encabezado «Investigación proyectiva…» y las tres tarjetas de pie (Población / Instrumentos / Análisis) de la diapositiva.

### Diap. 8 · Diagnóstico inicial (nueva; el autor creó el título)
Ver `04-diagnostico-inicial.md`.

### Diap. 10 · Módulos
- Tarjeta 9 «IA Local» **igual** a las otras (fondo claro, ícono verde), **sin** la etiqueta «Nuevo». La leyenda se mantiene.

### Diap. 11–12 · IA Local
- Fondo y paleta comunes; títulos «Aplicación de **IA Local**» y «Cómo responde la **IA Local**» en navy + verde como el resto.

### Diap. 14 · Resultados parciales
- Tarjeta 1: **título** «Plataforma amigable para todos» · **texto** «Interfaz simple y accesible, diseñada con y para funcionarios, instructores y aprendices con baja alfabetización digital: texto base de 18 px, botones de 48 px y una acción principal por pantalla.»
  Respaldo en el repositorio: `docs/03-ux/02-design-system.md` (texto 18 px, botones 48 px, WCAG 2.1 AA), prototipo navegable de 13 pantallas, `04-instrumento-validacion.md`.
- Tarjeta 2: «IA Local operativa sobre manuales y normativa» → «IA Local en desarrollo para consultar manuales y normativa» *(la plataforma sigue en desarrollo; el código del servicio de IA es hoy solo el esqueleto `/health`)*.
- Tarjeta 3: «Documentación técnica y de usuario» → «Documentación técnica del sistema».
- Chip ámbar (sin cambio): «Evaluación en curso: SUS y comparación pre/post (1–2 fichas)».

### Diap. 15 · Impactos parciales
- **Académico:** «El proyecto se desarrolla para dar solución a una problemática interna del Centro de Comercio y Turismo *(CCYT)*, de acuerdo con lo visto en el programa de formación y con el uso de herramientas tecnológicas innovadoras.»
- **Social:** «Información oportuna, canales claros e interfaces simples, con formación en alfabetización digital al equipo de trabajo del área y a los aprendices, que da valor agregado a toda la comunidad SENA.»
- **Técnico → Tecnológico** (texto igual).

### Diap. 16 · Conclusiones parciales
- Conclusión 3: «…hasta un artefacto entregado al área» → «La Ciencia de Diseño permitió llevar un problema real hasta una plataforma en desarrollo, lista para su piloto.» *(no hay «entregado»)*
- Próximos pasos: «Registrar el software *(DNDA)*» → «Mejora continua según los requerimientos y necesidades de funcionarios, instructores y aprendices».

### Textos que contradicen «la plataforma sigue en desarrollo» (corregidos por coherencia; el autor puede revertir)
| Dónde | Antes | Después |
|---|---|---|
| Notas diap. 1 | «el sistema ya fue construido y entregado al área; hoy se evalúa su efecto» | «el sistema está en desarrollo; el piloto en 1–2 fichas es el siguiente paso» |
| Notas diap. 4 y 2–3 | «Desarrollar y entregar… seis específicos» | objetivo general y número de específicos nuevos |
| Notas diap. 7 | fases «ejecutadas» y «entrega del sistema» | metodología nueva |
| Notas diap. 14, 16 | «sistema entregado»; «artefacto entregado al área» | como arriba |
| Notas diap. 15 | «producto formativo ADSO… SENNOVA» | texto nuevo de Académico |
| Notas diap. 18 | «al semillero SENNOVA» | «al Semillero E-QUID» |

## 3. Reglas de estilo

- Cursiva solo en lo que va entre paréntesis (excepto Bibliografía). **El contenido** va en cursiva; los paréntesis, en redonda (criterio del autor).
- Citas tipo «(Autor, año)»: cursiva en el contenido completo.
- Justificado: panel y texto vivo; guionado automático en español; `text-align-last: left`.
- Verde SENA como único acento; navy para títulos y tarjetas de contraste; ámbar solo para «En curso».
- Contraste AA calculado, piso de texto y zonas reservadas: igual que `02-direccion-de-arte.md`.
