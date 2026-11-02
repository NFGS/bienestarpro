# Ficha de Registro de Sesión (Discovery) — BienestarPro

**Versión:** v0.2 — 2026-10-27 (ajuste de alcance)
**Propósito:** una ficha por sesión (entrevista, grupo focal u observación). Es el artefacto donde aterriza lo que se recoge en cada sesión y el punto de partida de la trazabilidad: de aquí salen los **dolor(es)**, la **evidencia** y los **requisitos candidatos**.

**Reglas de la casa:**
1. Se diligencia **el mismo día** de la sesión (notas crudas primero, limpieza después).
2. Sin esto no se considera sesión cerrada, por más interesante que haya sido.
3. **Ningún requisito entra sin evidencia o sin marcar "por confirmar".**
4. No se registran datos personales de aprendices: conteos agregados.

---

## Datos de la sesión

| Campo | Valor |
|---|---|
| Código de sesión | `E1` … `E8` / `O1` (observación) / `F1` (grupo focal) |
| Actor / participante | |
| Cargo / ficha (opcional) | |
| Fecha y hora de inicio/fin | |
| Duración real | |
| Modalidad (presencial/virtual) | |
| Entrevistador / observador | |
| Consentimiento informado firmado | Sí ☐ · No ☐ · No aplica (observación) ☐ |
| Autorización del representante legal (si hay menores) | Sí ☐ · No aplica ☐ |
| ¿Se grabó? | Sí ☐ (dónde se guarda: ________) · No ☐ |
| Lugar | |

**Objetivo de la sesión** (copiar del guion, sección del actor):

---

## 1. Respuestas con datos duros

> Copiar literalmente solo las cifras y hechos verificables; el resto va al punto 2.

| # | Pregunta (resumida) | Respuesta / cifra exacta | Dato duro | Verificado con |
|---|---|---|---|---|
| 1 | | | Sí / No | |
| 2 | | | Sí / No | |
| 3 | | | Sí / No | |
| 4 | | | Sí / No | |
| 5 | | | Sí / No | |

---

## 2. Narrativa de la sesión

_(Resumen fiel, sin sintetizar. Tono del participante, frases textuales útiles, decisiones que tomó y por qué.)_

---

## 3. Dolores detectados

| ID | Dolor | Frecuencia observada | Impacto (bajo/medio/alto) | Actor que lo reporta | Métrica relacionada |
|---|---|---|---|---|---|
| DOL-01 | | | | | C# / P# / S# / D# |
| DOL-02 | | | | | |
| DOL-03 | | | | | |

> El código `DOL-nn` se mantiene en el acta de hallazgos (`06-acta-hallazgos.md`) y en la matriz de trazabilidad.
> La métrica relacionada usa los códigos de la línea base vigente: C1–C4 (comunicación), P1–P3 (población), S1–S2 (satisfacción) y D1–D4 (base documental para la IA Local).

---

## 4. Evidencias recolectadas

| ID | Tipo | Descripción / archivo | Origen | Ubicación o enlace | ¿Se puede adjuntar al informe? |
|---|---|---|---|---|---|
| EV-D-01 | Planilla / captura / foto / documento / audio | | | | Sí ☐ · No (contiene datos personales) ☐ |

> Convención de nombres para archivos: `EV-D-<sesión>-<n>_<descripción>.<ext>` (ej. `EV-D-E1-01_plantilla_avisos.xlsx`).
> **Ninguna evidencia con datos personales de aprendices se adjunta sin anonimizar.**
> Los documentos del área revisados para la IA Local se registran solo como inventario (nombre, formato, responsable); no se copian ni se adjuntan.

---

## 5. Requisitos candidatos

> Candidatos, no compromisos. Se confirman en la matriz de trazabilidad (`docs/01-requisitos/00-matriz-trazabilidad-inicial.md`).

| ID | Área funcional | "¿El sistema debe…?" (una capacidad, un verbo) | Tipo | Dolor que resuelve | Evidencia | Estado |
|---|---|---|---|---|---|---|
| RC-01 | | | RF ☐ RNF ☐ | DOL-01 | EV-D-01 | Por confirmar ☐ |
| RC-02 | | | RF ☐ RNF ☐ | DOL-02 | | Por confirmar ☐ |

---

## 6. Restricciones y condiciones de éxito

_(Tecnología obligatoria, formularios, políticas, límites de tiempo, quién decide.)_

- 

---

## 7. Cierre de la sesión

| Campo | Valor |
|---|---|
| "¿Qué mejorarías del proceso?" (literal) | |
| "¿A quién más debería preguntarle?" | |
| Sesiones siguientes a agendar | |
| Observaciones del entrevistador | |
| Validado con (nombre y cargo) | |
| Fecha de validación | |

---

## Registro de avance

| Sesión | Fecha | Estado (agendada / realizada / transcrita / validada) | Ficha |
|---|---|---|---|
| E1 Coordinación Bienestar | | | |
| E2 Auxiliar de Bienestar | | | |
| E3 Responsable de la IA Local | | | |
| E4 Sistemas / TI | | | |
| E5 Aprendices (grupos focales) | | | |
| E6 Voceros y subvoceros | | | |
| E7 Instructores / directores de ficha | | | |
| E8 Líder del Semillero E-QUID + director de grupo | | | |
| O1 Observación de la operación de comunicación | | | |

## Nota de alcance (2026-10-27)

Se retiraron de la lista las sesiones de los roles de servicio de alimentación y de control de equipos: esos procesos quedaron fuera del alcance del proyecto (ADR-0018) (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019). Sus códigos originales se conservan en el historial del repositorio.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-13 | Creación de la ficha de registro de sesión del semillero |
| 0.2 | 2026-10-27 | Ajuste de alcance: la lista de sesiones queda en 9 (E1–E8 y O1) sin los roles de servicio de alimentación y de control de equipos; los códigos de métrica relacionada pasan a C/P/S/D; el ejemplo de nombre de archivo de evidencia se actualiza al alcance vigente. |
