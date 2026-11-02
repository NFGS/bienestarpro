# Ficha de Registro del Proyecto — BienestarPro

**Versión:** 1.0 — alineada con el alcance vigente (nueve módulos del MVP: ocho de gestión y la aplicación de IA Local)

**Fecha de registro:** 2026-10-27

**Nota sobre formato:** aún no se cuenta con el formato oficial del Semillero de investigación E-QUID. Esta ficha contiene todos los campos estándar de registro y está diseñada para transcribirse directamente al formato vigente cuando llegue (ver sección de mapeo al final).

**Documento relacionado:** `docs/sennova/01-protocolo-investigacion.md` (protocolo completo del cual esta ficha es el resumen).

> **Nota de alcance (2026-10-30).** El producto BienestarPro sirve a toda la Regional Quindío en un solo despliegue multi-centro y tiene once módulos; el MVP son nueve ([ADR-0019](../adr/ADR-0019-alcance-regional-y-modulos-activables.md), que reemplaza parcialmente a ADR-0018). **Esto no cambia el proyecto de investigación:** el caso de estudio y el piloto siguen siendo el Centro de Comercio y Turismo (CCYT), con 1–2 fichas. No se evalúan otros centros ni los dos módulos opcionales posteriores al MVP (servicio de alimentación, M1, y control de equipos, M3), que en §3 figuran fuera del alcance de la investigación. En esta ficha, «nueve módulos» se refiere al MVP. La mención a capas gratuitas en §9 describe las demostraciones con datos sintéticos; la producción propuesta es un servidor propio del SENA, con costo directo adicional cero si la institución aporta el equipo ([ADR-0020](../adr/ADR-0020-topologia-de-despliegue-de-referencia.md), propuesta pendiente de confirmación).

---

## 1. Identificación del proyecto

| Campo | Valor |
|---|---|
| Título | BienestarPro: plataforma web progresiva y multicanal para la gestión operativa y la comunicación del área de Bienestar al Aprendiz, con aplicación de IA Local — caso Centro de Comercio y Turismo (SENA, Armenia) |
| Grupo de investigación | `[por confirmar]` |
| Línea de investigación | `[por confirmar]` |
| Modalidad | Proyecto de investigación aplicada (semillero) |
| Investigador principal | `[por confirmar]` |
| Semillero | Semillero de investigación E-QUID |
| Semillerista | Semillero de investigación E-QUID |
| Programa académico del semillerista | Tecnólogo en Análisis y Desarrollo de Software (ADSO) — SENA |
| Centro / regional | Centro de Comercio y Turismo — SENA Regional Quindío (Armenia) |
| Duración | `[por confirmar con el grupo]` (estimado: 6 meses) |
| Fecha de inicio | `[por confirmar]` |
| Estado del registro | Propuesto — pendiente de validación por el Semillero de investigación E-QUID |

---

## 2. Resumen

El proyecto desarrolla y valida una plataforma web progresiva (PWA) y multicanal que centraliza la gestión operativa y la comunicación del área de Bienestar al Aprendiz del Centro de Comercio y Turismo del SENA (Armenia), e incorpora una aplicación de IA Local que permite consultar la normativa y los manuales del área con respuesta citada, con ejecución dentro de la infraestructura del área. La investigación sigue la metodología Design Science Research (DSR) con enfoque mixto: se levanta el proceso actual (AS-IS) con métricas de línea base, se diseña e implementa una arquitectura modular multi-tenant, se ejecuta un piloto real con 1 a 2 fichas y se evalúa comparando métricas pre/post y la Escala de Usabilidad del Sistema (SUS). El sistema está **en desarrollo** y el piloto de 1–2 fichas **no ha comenzado**. Los resultados esperados incluyen una mejora operativa medible, productos de divulgación y apropiación social, y un modelo potencialmente replicable a otros centros del SENA con costo de operación sostenible.

---

## 3. Alcance temático

| Eje temático | Contenido |
|---|---|
| Caso de estudio | Centro de Comercio y Turismo — SENA Regional Quindío (Armenia) |
| Gestión operativa del área | Fichas por jornada, contactos de emergencia, reuniones y agenda, informes consolidados y tablero de indicadores |
| Comunicación institucional | Notificaciones multicanal (correo, WhatsApp y push), noticias y campañas, encuestas |
| Conocimiento institucional | Aplicación de IA Local (M11): consulta citada de la normativa y los manuales del área, clasificación de mensajes por tema y tono, indexación documental y ejecución local |
| Población | Aprendices activos, instructores, funcionarios de bienestar (coordinación y auxiliares) y responsables de la IA Local |
| Fuera del alcance del proyecto | Módulo de servicio de alimentación del área (M1) y módulo de control de equipos (M3) |
| Evaluación | Escala SUS (Brooke, 1996) y comparación pre/post de indicadores (comunicación C1–C4, población P1–P3, satisfacción S1–S2) |

---

## 4. Palabras clave

Bienestar al aprendiz; PWA; notificaciones multicanal; IA local; RAG; usabilidad; Design Science Research; SENA; multi-tenant.

---

## 5. Objetivo general

Desarrollar una plataforma web progresiva y multicanal que centralice la gestión del área de Bienestar al Aprendiz del Centro de Comercio y Turismo, incorporando una aplicación de IA Local que permita la consulta y el conocimiento institucional.

---

## 6. Objetivos específicos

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

## 7. Productos comprometidos

| # | Producto | Tipología (Minciencias) | Medio de verificación |
|---|---|---|---|
| 1 | Software BienestarPro (código fuente + despliegue piloto) | Desarrollo tecnológico | Registro ante DNDA (cuando aplique) + evidencias de funcionamiento |
| 2 | Aplicación de IA Local (consulta citada de la normativa y los manuales del área, con ejecución local) | Desarrollo tecnológico | Registro de indexación auditable + consultas registradas con su respuesta citada |
| 3 | Ponencia | Divulgación | Certificado de aceptación + memorias del evento (REDCOLSI u otro evento del sistema de I+D+i del SENA) |
| 4 | Artículo científico | Divulgación | Publicación aceptada o en proceso, con evidencia |
| 5 | Capacitaciones + cartilla y manuales de usuario | Apropiación social | Listas de asistencia + acta de capacitación + cartilla entregada |
| 6 | Informe final de investigación | Divulgación | Documento aprobado por el grupo |

---

## 8. Cronograma (resumen)

| Fase | Contenido | Meses |
|---|---|---|
| 0. Discovery | AS-IS, línea base, hallazgos | `[por confirmar]` |
| 1. Requisitos | ERS, casos de uso, historias de usuario + protocolo | `[por confirmar]` |
| 2. Arquitectura | ADRs, modelo de datos, threat model | `[por confirmar]` |
| 3. UX | Wireframes, design system, validación | `[por confirmar]` |
| 4. Construcción | Módulos del alcance vigente (ocho de gestión + IA Local) + piloto en terreno | `[por confirmar]` |
| 5. Post-piloto | Evaluación pre/post y SUS, aplicación de IA Local en operación | `[por confirmar]` |
| 6. Cierre | Apropiación social, productos de investigación, acta de cierre | `[por confirmar]` |

Detalle por mes en el protocolo, sección 8.

---

## 9. Contrapartida y presupuesto

El proyecto se ejecuta en especie: infraestructura con capas gratuitas (PostgreSQL gestionado, Redis gestionado, hosting en capas gratuitas), componentes de código abierto, equipos del semillerista (usados también para la ejecución local de la IA) y acompañamiento del grupo. El costo directo estimado es mínimo: solo el servicio de mensajería (WhatsApp) con uso mínimo durante el piloto (menos de USD 5 por mes). Detalle en el protocolo, sección 10.

---

## 10. Mapeo al formato del Semillero de investigación E-QUID

Cuando llegue el formato oficial del grupo, esta ficha se transcribe así:

| Sección de esta ficha | Campo equivalente del formato del grupo |
|---|---|
| 1. Identificación del proyecto | Datos generales del proyecto (título, grupo, línea, investigadores, duración) |
| 2. Resumen | Resumen ejecutivo |
| 3. Alcance temático | Alcance y delimitación del proyecto |
| 4. Palabras clave | Palabras clave |
| 5. Objetivo general | Objetivo general |
| 6. Objetivos específicos | Objetivos específicos |
| 7. Productos comprometidos | Productos esperados (tipologías Minciencias) |
| 8. Cronograma | Cronograma de actividades |
| 9. Contrapartida y presupuesto | Presupuesto y contrapartidas |
| Firmas | Espacio de autorizaciones del formato |

Todos los campos marcados como `[por confirmar]` se completan con la información oficial del grupo.

---

## Firmas

| Rol | Nombre | Firma | Fecha |
|---|---|---|---|
| Investigador principal | `[por confirmar]` | _________________________ | ____ / ____ / ______ |
| Semillerista | Semillero de investigación E-QUID | _________________________ | ____ / ____ / ______ |
| Coordinador/a del grupo | `[por confirmar]` | _________________________ | ____ / ____ / ______ |
