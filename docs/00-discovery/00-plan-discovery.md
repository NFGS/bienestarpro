# Plan de Discovery — BienestarPro

**Fase:** 0
**Fecha de apertura:** 2026-10-08
**Versión:** v0.2 — 2026-10-27 (ajuste de alcance)
**Responsable general:** Nelson Fabián Gallego Sánchez (semillerista del Semillero de investigación E-QUID / desarrollador principal)
**Acompañamiento:** director del grupo de investigación + líder del Semillero de investigación E-QUID del Centro de Comercio y Turismo

---

## 1. Objetivo

Entender la operación real de comunicación y de gestión de la información del área de Bienestar al Aprendiz, cuantificar el dolor actual (reprocesos al preparar avisos, consultas repetitivas, duplicidades de registro) y producir los insumos que alimentan los requisitos (Fase 1), la arquitectura (Fase 2) y el protocolo de investigación del Semillero de investigación E-QUID.

## 2. Alcance del levantamiento

**Sí se levanta:**
- La operación de comunicación y atención del área: avisos, campañas, encuestas, reuniones, directorio de fichas y contactos de emergencia.
- La caracterización de la información: qué se registra, quién lo registra, con qué reglas y en qué soporte.
- La base documental del área para la aplicación de IA Local: qué manuales y normativa existen, cuáles son sensibles, quién autoriza indexarlos y cómo se citan.

**No se levanta (queda para fases posteriores):**
- Diseño técnico detallado de la solución.
- Integraciones con sistemas institucionales (Sofía Plus, Territorium): solo se identifican datos y restricciones.

> **Nota de alcance (v0.2, 2026-10-27).** Tras la reunión con el área de Bienestar al Aprendiz se retiraron del proyecto el módulo de servicio de alimentación del área y el de control de equipos, y entró la aplicación de IA Local (ADR-0018). Los instrumentos de este plan se ajustaron a ese alcance: preguntan por la comunicación y la gestión de la información, no por procesos operativos que el área mantiene por sus propias vías. El software de los módulos retirados se conserva en el repositorio (ver §9).

## 3. Actores y técnicas

| Actor | Técnica principal | Instrumento |
|---|---|---|
| Coordinación de Bienestar | Entrevista semiestructurada | `01-guion-entrevistas.md` (E1) |
| Auxiliar de Bienestar | Entrevista + observación | `01` (E2) y `02` |
| Responsable de la IA Local | Entrevista técnica | `01` (E3) |
| Sistemas / TI del centro | Entrevista técnica | `01` (E4) |
| Aprendices (2–3 programas, jornadas distintas) | Grupo focal corto | `01` (E5) |
| Voceros y subvoceros | Entrevista grupal | `01` (E6) |
| Instructores y directores de ficha | Entrevista | `01` (E7) |
| Líder del Semillero E-QUID + director de grupo | Entrevista de marco investigativo | `01` (E8) + `07-checklist-sennova.md` |

**Instrumentos complementarios:** `09-consentimiento-informado.md` (toda sesión), `12-ficha-registro-sesion.md` (una ficha por sesión), `03-inventario-documental.md` (insumos documentales), `02-plantilla-observacion.md` (observación de campo).

## 4. Cronograma sugerido (2 semanas)

| Semana | Actividades |
|---|---|
| Semana 1 | Análisis documental (`03`) + entrevistas E1 a E4 |
| Semana 2 | Observación de la operación de comunicación (`02`) + entrevistas E5 a E8 + línea base de 13 indicadores (`05`) + AS-IS + acta (`06`) |

## 5. Artefactos de salida

1. Este plan.
2. Guion de entrevistas diligenciado (notas por actor).
3. Fichas de observación completadas.
4. Inventario documental con anexos.
5. Diagrama y descripción AS-IS de la operación de comunicación y de la gestión de la información del área.
6. Diagrama y descripción AS-IS de la base documental del área (insumo de la IA Local).
7. Línea base de 13 indicadores (una semana típica).
8. Acta de hallazgos validada por el área.
9. Checklists de investigación y de habilitación de canales en estado inicial.

## 6. Ética y tratamiento de datos

- Toda entrevista requiere consentimiento informado (`09-consentimiento-informado.md`).
- No se registran datos personales de aprendices en las notas; los conteos se agregan.
- Si participan menores de edad: autorización de representante legal y ninguna grabación sin ella.
- Las grabaciones (si se autorizan) se almacenan cifradas y se eliminan al cierre de la fase.
- La base documental que se revise para la IA Local no se copia ni se indexa en el discovery: solo se inventarían los metadatos y la decisión de indexación se toma en la sesión E3.

## 7. Riesgos del discovery

| Riesgo | Mitigación |
|---|---|
| Baja disponibilidad de los actores | Entrevistas de máximo 45–60 min, agendadas con antelación |
| Respuestas "políticas" sobre fallas del proceso | Garantizar confidencialidad y enfoque en el proceso, no en personas |
| Datos sensibles expuestos | Consentimiento + agregación de datos |
| La base documental del área incluye documentos con datos personales | Inventariar primero (E3), no copiar, y revisar el corpus antes de cualquier indexación (RNF-03) |

---

## 8. Estado de avance

**Estado de los artefactos (2026-10-27):**

| Artefacto | Estado | Bloquea a |
|---|---|---|
| `00-plan-discovery.md` | Completo (v0.2) | — |
| `01-guion-entrevistas.md` | Completo (v0.2) — 8 bloques (E1–E8) | — |
| `02-plantilla-observacion.md` | Completo (v0.2) | — |
| `03-inventario-documental.md` | Completo (v0.2) | — |
| AS-IS de la operación de comunicación y de la gestión de la información | **Plantilla** — falta diligenciar con observación y entrevistas | Puntos de dolor y oportunidades → requisitos |
| AS-IS de la base documental del área (para la IA Local) | **Plantilla** — falta diligenciar con la entrevista E3 | Corpus indexable → RF-43 a RF-46 |
| `05-baseline-metricas.md` | **Plantilla** — 13 indicadores definidos (C1–C4 comunicación, P1–P3 población, S1–S2 satisfacción), falta capturar valores | Justificación cuantificada del proyecto |
| `06-acta-hallazgos.md` | **Plantilla** — depende de las fichas de sesión | Cierre de Fase 0 |
| `07-checklist-sennova.md` / `08-checklist-meta-whatsapp.md` | En estado inicial | Habilitación de canales |
| `09-consentimiento-informado.md` | Completo (v0.2) | — |
| `10-plan-contactos-y-reuniones.md` | Completo (v0.2); **tabla de agendamiento vacía** | Inicio de sesiones |
| `12-ficha-registro-sesion.md` | Completo (v0.2) | — |
| `docs/01-requisitos/00-matriz-trazabilidad-inicial.md` | Esqueleto | Fase 1 |

**Qué falta para cerrar la Fase 0:**

1. Agendar y ejecutar las 9 sesiones (`10`, sección 4), empezando por el líder del Semillero E-QUID y la Coordinación de Bienestar.
2. Diligenciar una ficha por sesión (`12`) el mismo día de cada reunión.
3. Observar la operación de comunicación y atención (`02`) para completar el AS-IS de comunicación.
4. Capturar los 13 indicadores de línea base (`05`) en una semana típica.
5. Consolidar el acta de hallazgos (`06`) y validarla con el área.
6. Cerrar la matriz de trazabilidad (`docs/01-requisitos/00-matriz-trazabilidad-inicial.md`) para dar paso a la especificación de requisitos.

---

## 9. Instrumentos fuera del alcance (congelados)

Los instrumentos siguientes se retiraron del alcance del proyecto (reunión con el área de Bienestar al Aprendiz, 2026-10-27) (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019) y se conservan con su identificador original como registro histórico. No se reimplementan ni se renumeran; el software asociado permanece en el repositorio.

| Artefacto retirado | Contenido original | Motivo del retiro |
|---|---|---|
| `04-as-is-refrigerios.md` | AS-IS del módulo de servicio de alimentación del área (M1) | Módulo fuera del alcance del proyecto (ADR-0018) (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019) |
| Módulo de control de equipos (M3) | Diagnóstico y registro de equipos en portería | Módulo fuera del alcance del proyecto (ADR-0018) (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019) |

**Nota sobre las métricas de línea base.** La línea base vigente es de **13 indicadores** (C1–C4 de comunicación, P1–P3 de población, S1–S2 de satisfacción). Las 7 métricas del servicio de alimentación (R1–R7) y las 3 de control de equipos (T1–T3) se retiran porque corresponden a procesos fuera del alcance del proyecto (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019): no hay un módulo construido para ellos, de modo que no existe comparación pre/post posible en el piloto.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-08 | Creación del plan de discovery del semillero |
| 0.2 | 2026-10-27 | Ajuste de alcance tras la reunión con el área de Bienestar al Aprendiz: el levantamiento pasa de los procesos de servicio de alimentación y control de equipos a la operación de comunicación y de gestión de la información del área y a la caracterización de la base documental para la IA Local. Actores: se retiran los roles de servicio de alimentación y control de equipos y entra el «Responsable de la IA Local»; 9 sesiones (8 entrevistas E1–E8 y 1 observación O1). Línea base: 13 indicadores. Instrumentos retirados quedan congelados en §9. |
