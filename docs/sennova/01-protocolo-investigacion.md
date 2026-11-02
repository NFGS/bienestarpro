# Protocolo de Investigación — BienestarPro

**Estado:** Versión 1.0 — alineada con el alcance vigente del proyecto (nueve módulos del MVP: ocho de gestión y la aplicación de IA Local). Campos que dependen del Semillero de investigación E-QUID se marcan como `[por confirmar]`.

**Fecha:** 2026-10-27

**Formato:** alineado a una estructura académica estándar para proyectos de investigación aplicada. Se ajustará a los formatos vigentes del Semillero de investigación E-QUID cuando se reciban.

> **Nota de alcance (2026-10-30).** El producto BienestarPro sirve a toda la Regional Quindío en un solo despliegue multi-centro y tiene once módulos; el MVP son nueve ([ADR-0019](../adr/ADR-0019-alcance-regional-y-modulos-activables.md), que reemplaza parcialmente a ADR-0018). **Esto no cambia la investigación:** el caso de estudio y el piloto siguen siendo el Centro de Comercio y Turismo (CCYT), con 1–2 fichas. No se evalúan otros centros ni los dos módulos opcionales posteriores al MVP (servicio de alimentación, M1, y control de equipos, M3). Los objetivos, las preguntas de investigación y el diseño metodológico se mantienen sin cambios. En este documento, «nueve módulos» se refiere al MVP, que es lo que evalúa el piloto. Las menciones a capas gratuitas en la infraestructura (justificación económica y §10) describen las demostraciones con datos sintéticos; la producción propuesta es un servidor propio del SENA con Docker Compose, cuyo costo directo adicional es cero si la institución aporta el equipo ([ADR-0020](../adr/ADR-0020-topologia-de-despliegue-de-referencia.md), propuesta pendiente de confirmación).

---

## 0. Información del proyecto

| Campo | Valor |
|---|---|
| Título provisional | BienestarPro: plataforma web progresiva y multicanal para la gestión operativa y la comunicación del área de Bienestar al Aprendiz, con aplicación de IA Local — caso Centro de Comercio y Turismo (SENA, Armenia) |
| Grupo de investigación | `[por confirmar]` |
| Línea de investigación | `[por confirmar]` |
| Director de grupo / Investigador principal | `[por confirmar]` |
| Semillero | Semillero de investigación E-QUID |
| Semillerista | Semillero de investigación E-QUID |
| Duración estimada | `[por confirmar con el grupo]` |
| Nivel de madurez (TRL) objetivo | TRL 6–7 al cierre del piloto (validación en entorno real) |
| Centro de formación | Centro de Comercio y Turismo — SENA Regional Quindío (Armenia) |

---

## 1. Planteamiento del problema

### 1.1 Contexto

El área de Bienestar al Aprendiz del Centro de Comercio y Turismo (SENA, Armenia) administra servicios y beneficios para una población de aprendices con un equipo reducido de funcionarios que cumplen múltiples funciones simultáneas: comunicación con las fichas, administración de fichas y jornadas, directorio de contactos de emergencia, noticias y campañas, encuestas, reuniones y agenda, informes y consolidación de indicadores. La operación se sostiene con herramientas manuales (hojas de cálculo, cuadernos físicos) y comunicación informal (mensajes de WhatsApp individuales), sin un sistema centralizado que garantice trazabilidad, consistencia y oportunidad de la información, y sin una base ordenada donde consultar la normativa y los manuales del área.

### 1.2 Situación problemática

Los procesos actuales presentan cuatro cuellos de botella que se cuantificarán con la línea base (`docs/00-discovery/05-baseline-metricas.md`):

1. **Información dispersa:** los datos del área están repartidos entre hojas de cálculo, cuadernos y chats, sin trazabilidad ni respaldo.
2. **Avisos tardíos:** los mensajes del área llegan tarde o no llegan, lo que genera consultas repetitivas.
3. **Gestión manual:** la consolidación de la información operativa se hace a mano, con reprocesos y correcciones.
4. **Conocimiento sin organizar:** la normativa y los manuales del área no están en una base consultable, de modo que las respuestas dependen de la persona que esté disponible.

### 1.3 Pregunta de investigación

**Pregunta general:** ¿De qué manera una plataforma web progresiva (PWA), multicanal y con una aplicación de IA Local para la gestión operativa y la comunicación del área de Bienestar al Aprendiz del Centro de Comercio y Turismo del SENA, optimiza el acceso a la información y la comunicación del área, en comparación con el proceso manual actual?

**Preguntas específicas:**

1. ¿Cuáles son los cuellos de botella y los reprocesos del proceso actual de gestión y comunicación, medidos con indicadores cuantificables (comunicación C1–C4, población P1–P3 y satisfacción S1–S2)?
2. ¿Qué características de usabilidad requiere la plataforma para ser operable por usuarios con baja alfabetización digital?
3. ¿Qué impacto tiene la automatización y la aplicación de IA Local sobre los indicadores de operación (tiempos, reprocesos, consultas repetitivas y satisfacción) entre la línea base y el piloto?
4. ¿Qué condiciones técnicas e institucionales permiten replicar la solución a otros centros del SENA con costo de operación sostenible?

### 1.4 Delimitación

- **Espacial:** Centro de Comercio y Turismo, SENA Regional Quindío (Armenia).
- **Temporal:** 6 meses (fases 0–6), con piloto en el semestre `[por confirmar]`.
- **Temática:** gestión operativa y comunicación del área (fichas por jornada, notificaciones multicanal, contactos de emergencia, noticias y campañas, encuestas, reuniones y agenda, informes), con incorporación de una aplicación de IA Local (M11) para la consulta citada de la normativa y los manuales del área.
- **Poblacional:** aprendices activos, instructores, funcionarios de bienestar (coordinación y auxiliares) y responsables de la IA Local del centro.

---

## 2. Justificación

- **Técnica:** se adopta una arquitectura modular y multi-tenant, con aislamiento de datos (RLS) si se llega a aplicar a otros centros de formación, y automatización 100 % en código (sin herramientas fair-code). Esto permite replicabilidad y control total sobre el código.
- **Social:** reduce la información dispersa y la desinformación, y mejora la experiencia de aprendices, instructores y funcionarios del área de bienestar.
- **Económica:** costo directo mínimo en el piloto (componentes de código abierto y capas gratuitas) y potencial de ahorro al replicarse.
- **Institucional:** se alinea con la transformación digital del SENA (PETIC 2023–2026), con el Reglamento del Aprendiz (Acuerdo 9 de 2024) y con la Política Nacional de Inteligencia Artificial (CONPES 4144 de 2025), y con la política de apropiación social del conocimiento del Semillero de investigación E-QUID.
- **Investigativa:** aplica Design Science Research (DSR) para generar un artefacto tecnológico evaluado con evidencia empírica (métricas pre/post), aportando conocimiento aplicable a procesos institucionales similares.

---

## 3. Objetivos

### Objetivo general

Desarrollar una plataforma web progresiva y multicanal que centralice la gestión del área de Bienestar al Aprendiz del Centro de Comercio y Turismo, incorporando una aplicación de IA Local que permita la consulta y el conocimiento institucional.

### Objetivos específicos

1. Levantar y caracterizar el proceso actual con entrevistas, observación y una línea base de indicadores, antes del piloto.
2. Diseñar y desarrollar la arquitectura, la experiencia de usuario para baja alfabetización digital y los módulos de gestión, notificaciones, contactos, noticias, encuestas, reuniones e informes.
3. Integrar una aplicación de IA Local basada en RAG, con datos que no salen del equipo.
4. Validar con el área: pruebas de usabilidad (SUS) y comparación pre/post de indicadores.
5. Aplicar la solución en el piloto de 1–2 fichas con la información representativa entregada por el área.

> **Nota de divergencia (2026-10-27, tarde).** La lámina de objetivos de la ponencia
> presenta **cuatro** objetivos específicos: diagnosis, diseño, IA Local y aplicación en
> el piloto. Este instrumento registra **cinco**: los cuatro anteriores más la validación
> con el área (pruebas de usabilidad *SUS* y comparación pre/post de indicadores).
> La diferencia es de presentación, no de alcance: la evaluación con el área se mantiene
> dentro del piloto y aparece descrita en la diapositiva de resultados parciales como
> «evaluación en curso». La unificación definitiva de la lista entre este instrumento,
> la ficha de registro y la lámina queda como decisión pendiente del autor.

---

## 4. Marco referencial

### 4.1 Marco normativo

- Congreso de la República de Colombia. (2012). *Ley 1581 de 2012* (protección de datos personales). Diario Oficial No. 48.587. https://www.suin-juriscol.gov.co/viewDocument.asp?ruta=Leyes/1683257
- Presidencia de la República de Colombia. (2013). *Decreto 1377 de 2013* (reglamentación parcial de la Ley 1581 de 2012). https://www.suin-juriscol.gov.co/viewDocument.asp?ruta=Decretos/1276087
- Servicio Nacional de Aprendizaje (SENA). (2024). *Reglamento del Aprendiz del SENA* (Acuerdo 9 de 2024 del 5 de noviembre de 2024). Diario Oficial No. 52.947 del 21 de noviembre de 2024. https://normograma.sena.edu.co/compilacion/docs/acuerdo_sena_0009_2024.htm
- Servicio Nacional de Aprendizaje (SENA). (2023–2026). *Plan Estratégico de Tecnologías de la Información y las Comunicaciones (PETIC) 2023–2026* (verificar vigencia con el grupo E-QUID).
- Departamento Nacional de Planeación (DNP). (2025). *CONPES 4144 de 2025: Política Nacional de Inteligencia Artificial* (14 de febrero de 2025). https://colaboracion.dnp.gov.co/CDT/Conpes/Económicos/4144.pdf

### 4.2 Estado del arte

La automatización de procesos administrativos con enfoque en usabilidad para usuarios con baja alfabetización digital ha mostrado que las aplicaciones web progresivas (PWA) permiten operar con conectividad intermitente y reducir la fricción de adopción (Charland y Leroux, 2011). La usabilidad de aplicaciones móviles y las recomendaciones de experiencia de usuario para sistemas con IA aportan criterios de diseño aplicables a la interfaz del asistente institucional (Weichbroth, 2020; Nudelman, 2025). En el ámbito de sistemas de información, el enfoque Design Science Research (DSR) permite generar artefactos tecnológicos evaluados empíricamente (Hevner, March, Park y Ram, 2004; Peffers, Tuunanen, Rothenberger y Chatterjee, 2007). La recuperación aumentada con generación (RAG) aplicada a corpus normativos e institucionales facilita la consulta con citas verificables (Lewis et al., 2020), lo cual se aprovecha en este proyecto para la aplicación de IA Local y para la verificación de evidencias con Open Notebook.

### 4.3 Marco teórico

- **Design Science Research (DSR):** metodología que guía la creación y evaluación rigurosa de un artefacto (Hevner et al., 2004; Peffers et al., 2007).
- **Investigación aplicada, método inductivo y enfoque mixto:** definiciones del tipo de investigación, del método y del enfoque adoptados en este protocolo (Quezada Lucio, 2019; Genero Bocco et al., 2014; Jiménez Becerra, 2024; Hurtado de Barrera, 2015).
- **Ingeniería de software:** desarrollo modular, Clean Architecture, DDD ligero, pruebas y trazabilidad (Pressman y Maxim, 2015; Sommerville, 2016).
- **Usabilidad:** evaluación con SUS (Brooke, 1996) y principios de usabilidad (Nielsen, 1994), con énfasis en accesibilidad (W3C, 2018).
- **Calidad de software:** modelo SQuaRE (ISO/IEC 25010:2011) para definir criterios de aceptación verificables.
- **Protección de datos:** principios de finalidad, necesidad, consentimiento, minimización y responsabilidad (Ley 1581 de 2012; Decreto 1377 de 2013).

### 4.4 Referencias preliminares (APA 7)

La lista completa se mantiene en la sección 12 y se aplica el mismo criterio en todas las citas: conector «y» y formato APA 7.

---

## 5. Metodología

### 5.1 Enfoque y diseño

Se adopta una investigación **aplicada**, con **método inductivo** y **enfoque mixto** (variables cuantitativas y cualitativas), apoyada en Design Science Research (DSR) y en estudio de caso. El artefacto es la plataforma BienestarPro y su evaluación se realiza mediante un piloto real en el Centro de Comercio y Turismo.

| Atributo | Definición adoptada | Referencia |
|---|---|---|
| Tipo de investigación | Aplicada: busca la aplicación de los conocimientos adquiridos | Quezada Lucio (2019) |
| Método | Inductivo: la teoría se induce a partir de la observación | Genero Bocco et al. (2014) |
| Enfoque | Mixto, con variables cuantitativas y cualitativas | Jiménez Becerra (2024) |
| Técnicas de recolección y de análisis | Levantamiento de la información, caracterización de la información y técnicas de análisis | Hurtado de Barrera (2015) |

### 5.2 Metodología DSR (mapeada a las fases del proyecto)

Se sigue el modelo propuesto por Peffers et al. (2007), mapeado a las fases del proyecto:

| Fase DSR | Actividad | Fase del proyecto | Salida |
|---|---|---|---|
| 1. Identificación del problema | Levantamiento, AS-IS, métricas línea base | Fase 0 (Discovery) | `docs/00-discovery/*`, acta de hallazgos |
| 2. Definición de objetivos | ERS, casos de uso, historias de usuario, trazabilidad | Fase 1 (Requisitos) | `docs/01-requisitos/*`, matriz de trazabilidad |
| 3. Diseño y desarrollo | Arquitectura, ADRs, UX, implementación modular | Fases 2–4 (Arquitectura/UX/Construcción) | `docs/02-arquitectura/*`, `docs/03-ux/*`, código fuente |
| 4. Demostración | Piloto en 1–2 fichas | Fase 4 (Piloto) | Evidencias de operación, logs, capturas |
| 5. Evaluación | Comparación pre/post, SUS, verificación de requisitos | Fase 5 (Evaluación post-piloto) | Informe de evaluación con métricas |
| 6. Comunicación | Productos de investigación, apropiación social, cierre | Fase 6 (Cierre) | Ponencia, artículo, cartilla, manuales, acta de cierre |

### 5.3 Población y muestra

- **Población:** aprendices activos, instructores, funcionarios de bienestar y responsables de la IA Local del Centro de Comercio y Turismo (SENA, Armenia).
- **Muestra:** la información representativa entregada por el área de Bienestar al Aprendiz de 1–2 fichas para hacer el piloto. El tamaño exacto se registra en `docs/00-discovery/05-baseline-metricas.md`.

### 5.4 Instrumentos

- **Entrevistas semiestructuradas:** guion por actor (`docs/00-discovery/01-guion-entrevistas.md`).
- **Observación directa:** ficha de observación (`docs/00-discovery/02-plantilla-observacion.md`).
- **Encuestas:** módulo de encuestas de la plataforma (línea base y post-piloto).
- **Métricas operativas:** tiempos, reprocesos, consultas repetitivas y participación (`docs/00-discovery/05-baseline-metricas.md`).
- **Usabilidad:** System Usability Scale (SUS) (Brooke, 1996).
- **Evidencias técnicas:** logs, capturas, trazabilidad RF↔CU↔HU↔prueba.

### 5.5 Técnicas de recolección de información

1. **Levantamiento de la información** de acuerdo con los requerimientos: reuniones con el área de Bienestar al Aprendiz (procesos, usuarios y necesidades), entrevistas semiestructuradas y observación directa.
2. **Caracterización de la información:** clasificación por proceso, actor y servicio; datos y reglas requeridas.
3. **Técnicas de análisis:** análisis descriptivo y temático; trazabilidad de requisitos a casos de uso e historias de usuario.

### 5.6 Técnicas de análisis

- **Cuantitativo:** estadística descriptiva (medias, porcentajes), comparación pre/post con las métricas definidas.
- **Cualitativo:** análisis temático de notas de entrevistas y grupos focales.
- **Técnico:** verificación de cumplimiento de requisitos, cobertura de pruebas cuando apliquen, revisión de código (SOLID, Clean Architecture).

### 5.7 Consideraciones éticas

- **Consentimiento informado:** se utiliza el formato `docs/00-discovery/09-consentimiento-informado.md`. Si participan menores de edad, se requiere autorización del representante legal.
- **Protección de datos:** cumplimiento de Ley 1581 de 2012 y Decreto 1377 de 2013. Principio de minimización: solo se registran datos estrictamente necesarios.
- **Anonimización:** en encuestas y grupos focales no se registran datos personales identificables; los conteos se agregan.
- **Grabaciones:** solo con autorización expresa, cifradas y eliminadas al cierre de la fase correspondiente.
- **Desarrollo:** datos sintéticos en desarrollo; nunca se commitean secretos ni datos personales reales.
- **Propiedad intelectual:** se seguirá la ruta definida con UPI/SAPI del SENA, conforme a la *Guía de propiedad intelectual SENNOVA* (SENA, 2022) (verificar con el grupo E-QUID).

---

## 6. Resultados esperados y productos comprometidos

El sistema está **en desarrollo**; el piloto de 1–2 fichas **no ha comenzado**. Los resultados esperados son una mejora operativa medible, productos de divulgación y apropiación social, y un modelo potencialmente replicable a otros centros del SENA.

| Tipología (Minciencias) | Producto | Medio de verificación |
|---|---|---|
| Desarrollo tecnológico | Software BienestarPro (código fuente + despliegue piloto) | Registro ante DNDA (cuando aplique) + evidencias de funcionamiento |
| Desarrollo tecnológico | Aplicación de IA Local (consulta citada de la normativa y los manuales del área, con ejecución local) | Registro de indexación auditable + consultas registradas con su respuesta citada |
| Divulgación | Ponencia | Certificado de aceptación + memorias del evento (REDCOLSI u otro evento del sistema de I+D+i del SENA) |
| Divulgación | Artículo científico | Publicación aceptada o en proceso, con evidencia |
| Apropiación social | Capacitaciones al personal de Bienestar | Listas de asistencia + acta de capacitación |
| Apropiación social | Cartilla y manuales de usuario | Documento distribuido con evidencia de entrega |
| Formación RH CTeI | Semilleristas formados | Actas del grupo E-QUID |

---

## 7. Impacto

- **Institucional:** mejora operativa medible en el Centro de Comercio y Turismo, con un modelo potencialmente replicable a otros centros del SENA.
- **Académico:** aporte metodológico (DSR aplicado a procesos de bienestar institucional), con trazabilidad completa y evidencias verificables.
- **Social:** información oportuna, canales claros e interfaces simples, con formación en alfabetización digital al equipo de trabajo del área y a los aprendices, lo que da valor agregado a toda la comunidad SENA.
- **Económico:** costo directo mínimo de operación y ahorro de tiempo administrativo al evitar la consolidación manual de la información.
- **Tecnológico:** arquitectura modular, reutilizable y documentada con ADRs, diseñada para escalar; IA Local ejecutada en la infraestructura del área, con datos que no salen del equipo.
- **Ambiental:** digitalización de registros, actas y reportes, con menor uso de papel y menos desplazamientos del personal en trámites internos.

---

## 8. Cronograma preliminar

| Fase | Mes 1 | Mes 2 | Mes 3 | Mes 4 | Mes 5 | Mes 6 |
|---|---|---|---|---|---|---|
| 0. Discovery | ███ | | | | | |
| 1. Requisitos + protocolo | ███ | ███ | | | | |
| 2. Arquitectura + ADRs | | ███ | | | | |
| 3. UX + validación | | ███ | | | | |
| 4. Construcción + piloto | | | ███ | ███ | ███ | |
| 5. Post-piloto (IA Local y evaluación) | | | | | ███ | ███ |
| 6. Cierre + productos | | | | | | ███ |

*[por confirmar con el Semillero de investigación E-QUID y el calendario académico ADSO]*

---

## 9. Riesgos del proyecto

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Baja disponibilidad de actores para entrevistas | Media | Alto | Agendar con antelación, máximo 45–60 min, usar plantillas listas |
| Datos sensibles expuestos | Baja | Alto | Consentimiento, anonimización, datos sintéticos en desarrollo, revisión de secretos |
| Hardware limitado para la IA Local del semillero | Media | Alto | Dimensionar el equipo (memoria, disco) y el tiempo de respuesta antes de indexar; modelos abiertos locales; sin envío de datos a servicios externos |
| Privacidad de los documentos indexados | Media | Alto | Corpus solo con manuales y normativa del área sin datos personales; revisión previa a indexar y registro auditable de indexación |
| Respuestas de la IA Local sin respaldo verificable | Media | Medio | Cita a la fuente en cada respuesta, validación humana antes de aplicar y registro de consultas |
| Pérdida de datos del motor de investigación | Baja | Alto | Respaldos automáticos diarios de `notebook_data` y `surreal_data` |
| Retrasos por agenda institucional | Media | Medio | Cronograma flexible con holgura entre fases |

---

## 10. Presupuesto estimado (contrapartida en especie)

| Rubro | Descripción | Valor aprox. |
|---|---|---|
| Infraestructura (piloto) | Capas gratuitas (Neon/Upstash/Render/Vercel u equivalentes) | $0 USD |
| Servicios de mensajería | WhatsApp (uso mínimo para piloto) | < USD 5/mes |
| Equipos | Computador personal del semillerista, usado también para la ejecución local de la IA | En especie |
| Tiempo de investigación | Horas del semillerista y acompañamiento del grupo | En especie |
| Software | Stack 100 % open source | $0 USD |

---

## 11. Mapeo a los formatos del grupo E-QUID

Cuando lleguen los formatos vigentes del grupo, este protocolo se transcribe así:

| Sección de este protocolo | Sección equivalente en formato del grupo | Observaciones |
|---|---|---|
| 0. Información del proyecto | Portada / identificación | Completar con datos oficiales del grupo |
| 1. Planteamiento del problema | Planteamiento del problema | Ajustar a extensión exigida |
| 2. Justificación | Justificación | Mantener argumentos técnicos, sociales, institucionales, investigativos y económicos |
| 3. Objetivos | Objetivos | General + cinco específicos |
| 4. Marco referencial | Marco teórico / estado del arte / marco normativo | Separar según formato |
| 5. Metodología | Metodología | Destacar tipo aplicado, método inductivo, enfoque mixto y DSR |
| 6. Resultados esperados y productos | Productos comprometidos | Usar tipologías Minciencias |
| 7. Impacto | Impacto esperado | Ajustar redacción |
| 8. Cronograma | Cronograma de actividades | Ajustar a formato de tabla exigido |
| 9. Riesgos | Análisis de riesgos | Mantener mitigaciones |
| 10. Presupuesto | Presupuesto | Ajustar a formato oficial |
| 12. Referencias | Referencias bibliográficas | APA 7 (ya aplicado) |

---

## 12. Referencias

- Brooke, J. (1996). SUS: A "quick and dirty" usability scale. En P. W. Jordan, B. Thomas, B. A. Weerdmeester e I. L. McClelland (Eds.), *Usability evaluation in industry* (pp. 189–194). Taylor & Francis.
- Charland, A. y Leroux, B. (2011). Mobile application development: Web vs. native. *Communications of the ACM*, 54(5), 49–53. https://doi.org/10.1145/1941487.1941504
- Congreso de la República de Colombia. (2012). *Ley 1581 de 2012* (protección de datos personales). Diario Oficial No. 48.587. https://www.suin-juriscol.gov.co/viewDocument.asp?ruta=Leyes/1683257
- Departamento Nacional de Planeación. (2025). *CONPES 4144 de 2025: Política Nacional de Inteligencia Artificial* (14 de febrero de 2025). https://colaboracion.dnp.gov.co/CDT/Conpes/Económicos/4144.pdf
- Genero Bocco, M. F., Cruz-Lemus, J. A. y Piattini Velthuis, M. G. (2014). *Métodos de investigación en ingeniería del software*. RA-MA.
- Hevner, A. R., March, S. T., Park, J. y Ram, S. (2004). Design science in information systems research. *MIS Quarterly*, 28(1), 75–105. https://doi.org/10.2307/25148625
- Hurtado de Barrera, J. (2015). *El proyecto de investigación: Comprensión holística de la metodología y la investigación* (8.ª ed.). Ediciones Quirón Sypal.
- International Organization for Standardization. (2011). *ISO/IEC 25010:2011 Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — System and software quality models*. https://www.iso.org/standard/35733.html
- Jiménez Becerra, I. (2024). *Metodología de la investigación: Triángulos para su construcción* (2.ª ed.). Ediciones de la U.
- Lewis, P., Perez, E., Piktus, A., Petroni, F., Karpukhin, V., Goyal, N., Küttler, H., Lewis, M., Yih, W.-t., Rocktäschel, T., Riedel, S. y Kiela, D. (2020). Retrieval-augmented generation for knowledge-intensive NLP tasks. En *Advances in Neural Information Processing Systems* (Vol. 33, pp. 9459–9474). https://proceedings.neurips.cc/paper/2020/hash/6b493230205f780e1bc26945df7481e5-Abstract.html
- Nielsen, J. (1994). *Usability engineering*. Morgan Kaufmann.
- Nudelman, G. (2025). *UX for AI*. John Wiley & Sons.
- Peffers, K., Tuunanen, T., Rothenberger, M. A. y Chatterjee, S. (2007). A design science research methodology for information systems research. *Journal of Management Information Systems*, 24(3), 45–77. https://doi.org/10.2753/MIS0742-1222240302
- Presidencia de la República de Colombia. (2013). *Decreto 1377 de 2013* (reglamentación parcial de la Ley 1581 de 2012). https://www.suin-juriscol.gov.co/viewDocument.asp?ruta=Decretos/1276087
- Pressman, R. S. y Maxim, B. R. (2015). *Software engineering: A practitioner's approach* (8ª ed.). McGraw-Hill Education.
- Quezada Lucio, N. (2019). *Metodología de la investigación: Estadística aplicada a la investigación científica*. Empresa Editora Macro.
- Servicio Nacional de Aprendizaje (SENA). (2022). *Guía de propiedad intelectual SENNOVA* (GIC-G-008, versión 02). https://repositorio.sena.edu.co/handle/11404/7628
- Servicio Nacional de Aprendizaje (SENA). (2024). *Reglamento del Aprendiz del SENA* (Acuerdo 9 de 2024 del 5 de noviembre de 2024). Diario Oficial No. 52.947 del 21 de noviembre de 2024. https://normograma.sena.edu.co/compilacion/docs/acuerdo_sena_0009_2024.htm
- Servicio Nacional de Aprendizaje (SENA). (2023–2026). *Plan Estratégico de Tecnologías de la Información y las Comunicaciones (PETIC) 2023–2026* (verificar vigencia con el grupo E-QUID).
- Sommerville, I. (2016). *Software engineering* (10ª ed.). Pearson Education.
- Weichbroth, P. (2020). Usability of mobile applications: A systematic literature study. *IEEE Access*, 8, 55563–55577. https://doi.org/10.1109/ACCESS.2020.2981892
- World Wide Web Consortium. (2018). *Web Content Accessibility Guidelines (WCAG) 2.1*. https://www.w3.org/TR/WCAG21/

---

## 13. Anexos

- A. Plantillas de consentimiento informado (`docs/00-discovery/09-consentimiento-informado.md`)
- B. Instrumentos (guion de entrevistas, ficha de observación, encuesta de línea base)
- C. Evidencias del discovery (AS-IS, baseline, acta de hallazgos)
- D. Ficha de registro de sesiones (`docs/00-discovery/12-ficha-registro-sesion.md`)
- E. Matriz de trazabilidad inicial (`docs/01-requisitos/00-matriz-trazabilidad-inicial.md`)
- F. Borradores de comunicación (`docs/00-discovery/13-borradores-comunicacion.md`)
- G. Verificación Open Notebook (`docs/00-discovery/11-verificacion-paso-05-open-notebook.md`)
- H. Motor de investigación (operación y mantenimiento) (`docs/02-arquitectura/open-notebook-motor-investigacion.md`)
- I. ADRs relevantes (`docs/adr/`)

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.9 | 2026-10-09 | Estructura completa del protocolo de investigación (plantilla académica) |
| 1.0 | 2026-10-27 | Alineación con el alcance vigente: objetivo general nuevo y cinco objetivos específicos, delimitación temática con la IA Local, metodología aplicada/inductiva/mixta, resultados «en desarrollo; el piloto no ha comenzado», impacto en seis órdenes, riesgos del alcance vigente, semillero E-QUID y referencias en APA 7 con conector «y» |
