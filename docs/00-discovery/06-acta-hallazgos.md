# Acta de Hallazgos — Discovery

**Versión:** v0.3 — 2026-10-30 (alcance regional)
**Fecha:**
**Participantes:**
**Versión del acta:**

> **Nota de alcance (2026-10-30).** El producto sirve a toda la Regional Quindío y tiene once módulos; el MVP son nueve ([ADR-0019](../adr/ADR-0019-alcance-regional-y-modulos-activables.md), que reemplaza parcialmente a ADR-0018). Este discovery y esta acta siguen siendo del Centro de Comercio y Turismo (CCYT), que es el centro del piloto y del caso de estudio; no levantan las necesidades de los demás centros. El servicio de alimentación (M1) y el control de equipos (M3) vuelven al producto como módulos opcionales posteriores al MVP, pero este discovery no los levanta: sus ejes siguen congelados en §9 y fuera de la evaluación. Para M3 falta además el diagnóstico de portería.

> **Nota de alcance (2026-10-27).** El acta se diligencia con el área sobre el alcance vigente: operación de comunicación y de gestión de la información, y base documental para la aplicación de IA Local. Los ejes de los procesos retirados (servicio de alimentación del área y control de equipos) se eliminaron de esta acta y quedan congelados en §9.

## 1. Resumen ejecutivo

_(3–5 líneas: qué se encontró, magnitud del problema, oportunidad.)_

## 2. Hallazgos por eje

### 2.1 Operación de comunicación y atención

| # | Hallazgo | Evidencia | Impacto | Prioridad |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |

### 2.2 Gestión de la información del área (registros, directorio y documentos)

| # | Hallazgo | Evidencia | Impacto | Prioridad |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |

### 2.3 Módulos vigentes (noticias, encuestas, reuniones, fichas, contactos)

| # | Hallazgo | Evidencia | Impacto | Prioridad |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |

### 2.4 Base documental para la IA Local

| # | Hallazgo | Evidencia | Impacto | Prioridad |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |

### 2.5 Marco de investigación (Semillero E-QUID)

| # | Hallazgo | Evidencia | Impacto |
|---|---|---|---|
| 1 | Línea de investigación | | |
| 2 | Productos comprometidos | | |
| 3 | Requisitos de PI/ética | | |

## 3. Línea base de indicadores (resumen)

- 13 indicadores: comunicación (C1–C4), población (P1–P3), satisfacción (S1–S2) y base documental (D1–D4).
- _(pegar la tabla resumida de `05-baseline-metricas.md`)_

## 4. Riesgos identificados

| Riesgo | Probabilidad | Impacto | Mitigación propuesta |
|---|---|---|---|
| | | | |

## 5. Decisiones y acuerdos

| # | Acuerdo | Responsable | Fecha |
|---|---|---|---|
| 1 | | | |

## 6. Alcance del piloto confirmado

- Módulos y orden: los 9 módulos del MVP, que son los que valida el piloto (M4 Administración, M9 Fichas por jornada, M2 Notificaciones, M10 Contactos de emergencia, M6 Noticias y campañas, M7 Encuestas, M8 Reuniones y agenda, M5 Informes y M11 IA Local). El producto tiene 11 módulos (ADR-0019).
- Exclusiones explícitas: el módulo de servicio de alimentación del área (M1) y el de control de equipos (M3) quedan fuera del MVP y de la evaluación. Son módulos opcionales posteriores al MVP que cada centro activa o no (ADR-0019, que reemplaza parcialmente a ADR-0018); este discovery no los levanta y el software de M1 se conserva en el repositorio.
- _: _(validar contra `SPEC.md` §2)_

## 7. Pendientes

- [ ] Re-embeddings / herramientas:
- [ ] Documentos por conseguir:
- [ ] Próxima reunión:

## 8. Validación

| Rol | Nombre | Firma / VoBo |
|---|---|---|
| Coordinación Bienestar | | |
| Líder del Semillero E-QUID | | |
| Semillerista responsable | | |

## 9. Ejes fuera del alcance (congelados)

Los ejes siguientes se retiraron de este discovery (reunión con el área de Bienestar al Aprendiz, 2026-10-27). Se conservan con su identificador original como registro histórico; no se reimplementan ni se renumeran. En el producto, M1 y M3 son hoy módulos opcionales posteriores al MVP (ADR-0019).

| Eje retirado | Contenido original | Motivo del retiro |
|---|---|---|
| 2.1 (versión anterior) | Proceso de servicio de alimentación del área (M1) | El área lo mantiene por sus propias vías y queda fuera del discovery y de la evaluación (ADR-0018); módulo opcional posterior al MVP (ADR-0019) |
| 2.4 (versión anterior) | Control de equipos en portería (M3) | El área lo mantiene por sus propias vías y queda fuera del discovery y de la evaluación (ADR-0018); módulo opcional posterior al MVP, sin diagnóstico de portería (ADR-0019) |

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-08 | Creación del acta de hallazgos del semillero |
| 0.2 | 2026-10-27 | Ajuste de alcance: se eliminan los ejes de los procesos de servicio de alimentación y de control de equipos (quedan congelados en §9) y se reorganizan los vigentes (comunicación, gestión de la información, módulos vigentes, base documental para la IA Local y marco de investigación). El resumen de línea base pasa a 13 indicadores y el alcance del piloto se declara en 9 módulos (hoy, el MVP). |
| 0.3 | 2026-10-30 | Nota de alcance regional (ADR-0019): el discovery y el caso de estudio siguen siendo del CCYT. §6 y §9 aclaran que M1 y M3 son módulos opcionales posteriores al MVP y que este discovery no los levanta. Sin cambios en los ejes ni en los instrumentos. |
