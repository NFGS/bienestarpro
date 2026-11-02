# Baseline de Métricas — BienestarPro

**Versión:** v0.2 — 2026-10-27 (ajuste de alcance)
**Propósito:** medir el "dolor" actual para justificar el proyecto y comparar después del piloto (métricas pre/post).
**Instrucciones:** capturar una semana típica (sin eventos extraordinarios) y una semana pico (campaña, jornada de alta actividad o convocatoria masiva). Registrar la fuente de cada dato.

> **Nota de alcance (2026-10-27).** La línea base vigente es de **13 indicadores**: comunicación (C1–C4), población (P1–P3), satisfacción (S1–S2) y base documental para la IA Local (D1–D4). Antes se definían 19 métricas, de las cuales 16 aplicaban al piloto; las 7 del servicio de alimentación (R1–R7) y las 3 de control de equipos (T1–T3) se retiran porque esos procesos quedaron fuera del alcance del proyecto (ADR-0018) (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019).

## 1. Comunicación

| # | Métrica | Definición operacional | Valor | Fuente |
|---|---|---|---|---|
| C1 | Mensajes enviados/semana (WhatsApp) | Conteo de mensajes del área | | |
| C2 | Correos enviados/semana | Conteo | | |
| C3 | Consultas repetitivas recibidas/semana | Preguntas frecuentes sobre el mismo tema ("¿me toca?", "¿a qué hora?", "¿dónde se hace?") | | |
| C4 | Avisos que "no llegan" | Casos reportados de información que no llegó a su destinatario | | |

## 2. Población

| # | Métrica | Definición operacional | Valor | Fuente |
|---|---|---|---|---|
| P1 | Aprendices activos del centro | Total matrícula vigente | | |
| P2 | Fichas activas por jornada | Mañana / Tarde / Noche | | |
| P3 | Instructores y funcionarios del área | Total | | |

## 3. Satisfacción (línea base de investigación)

| # | Métrica | Instrumento | Valor | Fuente |
|---|---|---|---|---|
| S1 | Satisfacción con la comunicación (1–5) | Encuesta línea base | | |
| S2 | Satisfacción con la experiencia de la plataforma (1–5) | Encuesta línea base | | |

## 4. Base documental para la IA Local

| # | Métrica | Definición operacional | Valor | Fuente |
|---|---|---|---|---|
| D1 | Consultas a la normativa respondidas con el manual (por semana) | Preguntas del área que hoy se resuelven con el manual o la norma | | |
| D2 | Documentos del área candidatos a indexar | Inventario de manuales y normativa sin datos personales, sobre el total inventariado | | |
| D3 | Tiempo de búsqueda de una norma (minutos) | Tiempo promedio que tarda una persona del área en localizar la norma aplicable | | |
| D4 | Mensajes entrantes clasificados a mano (por semana) | Mensajes que llegan por correo o mensajería y que alguien lee y clasifica hoy de forma manual | | |

## 5. Resumen del dolor (para el protocolo)

- Tiempo de reprocesos al preparar un aviso (horas-persona por semana): _—
- Consultas repetitivas por semana: _—
- Registros duplicados detectados: _—
- Principales 3 problemas cuantificados:
  1.
  2.
  3.

## 6. Instrumentos fuera del alcance (congelados)

Los indicadores siguientes se retiraron del alcance del proyecto (reunión con el área de Bienestar al Aprendiz, 2026-10-27) (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019). Se conservan con su identificador original como registro histórico; no se reimplementan ni se renumeran.

| Indicador retirado | Contenido original | Motivo del retiro |
|---|---|---|
| R1 a R7 | Indicadores del servicio de alimentación del área (cantidades preparadas, entregadas, no reclamadas, tiempo de armado y de entrega, reprocesos) | Módulo fuera del alcance del proyecto (ADR-0018) (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019) |
| T1 a T3 | Indicadores de control de equipos (registros por día, tiempo por registro, incidentes por mes) | Módulo fuera del alcance del proyecto (ADR-0018) (desde 2026-10-30, módulo opcional posterior al MVP: ADR-0019) |

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-08 | Creación del baseline de métricas del semillero (19 métricas: R1–R7, C1–C4, P1–P3, T1–T3, S1–S2) |
| 0.2 | 2026-10-27 | Ajuste de alcance: se eliminan las secciones de servicio de alimentación (R1–R7) y de control de equipos (T1–T3), que quedan congeladas en §6; la satisfacción se renumera (S1 «Satisfacción con la comunicación», S2 «Satisfacción con la experiencia de la plataforma»); se añade la sección 4 de base documental para la IA Local (D1–D4). Línea base vigente: 13 indicadores. El resumen del dolor se reformula con tiempo de reprocesos al preparar avisos, consultas repetitivas y registros duplicados. |
