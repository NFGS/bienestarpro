# Matriz de Trazabilidad Inicial (Discovery → Requisitos) — BienestarPro

**Propósito:** conectar cada paso del proceso actual con el dolor, la métrica, la evidencia y el **requisito candidato**. Es el esqueleto de la Fase 1 (especificación de requisitos) y el control de que ninguna funcionalidad se invente: **todo requisito nace de una evidencia recogida**.

**Estado:** inicial, alineada con el ERS borrador v0.2. Las celdas marcadas *por confirmar* se completan con las sesiones del discovery (`12-ficha-registro-sesion.md`). No es un documento estático: los identificadores (`DOL`, `RC`, `RF`, `RNF`, `EV`) se mantienen estables durante todo el proyecto para el informe y la defensa.

**Regla de oro:** `RF` y `RNF` solo nacen con `EV` o con `DOL` respaldado. Un requisito sin evidencia se elimina, no se debate.

> **Nota de alcance (2026-10-27).** Tras la reunión con el área de Bienestar al Aprendiz se ajustó el alcance: el módulo de servicio de alimentación del área (M1) y el de control de equipos (M3) quedaron **fuera del alcance del proyecto**, y se incorporó la aplicación de IA Local (M11). El proyecto sigue **en desarrollo** y el piloto de 1–2 fichas **no ha comenzado**. Los identificadores retirados no se renumeran ni se reutilizan: quedan congelados en la sección «Alcance retirado (congelado)» (§7), con su título original y su motivo.

---

## 1. Servicios del área (según alcance del piloto)

| Área funcional | Dolor esperado | Requisito candidato (verbo + capacidad) | Evidencia requerida | Prioridad (por confirmar) |
|---|---|---|---|---|
| Notificaciones a aprendices | La información se pierde o llega tarde | "Enviar avisos multicanal y confirmar la recepción" | EV: mensaje actual + tasa de respuesta | Alta (por confirmar) |
| Noticias y campañas | Difusión manual | "Publicar y segmentar avisos por jornada" | EV: responsable actual | Media |
| Encuestas | Recolección dispersa | "Aplicar encuesta y consolidar respuestas" | EV: formato actual | Media |
| Reuniones | Agenda y actas dispersas | "Agendar reunión y generar acta" | EV: formato de acta | Media |
| Informes | Consolidación manual | "Generar informe semanal con datos existentes" | EV: formato de informe | Media |
| Fichas y contactos de emergencia | Listados desactualizados | "Administrar datos por ficha con consentimiento y privacidad" | EV: listado actual + consentimiento | Alta |
| IA Local | El conocimiento del área está disperso y no se encuentra | "Consultar la normativa y los manuales del área con respuesta citada, en la infraestructura del área" | EV: manuales y normativa del área + responsable del índice | Alta (por confirmar) |

## 2. Candidatos a RNF (se confirman con medición)

| ID | Restricción | Justificación | Cómo se verifica |
|---|---|---|---|
| RNF-01 | La interfaz debe ser operable por personas con baja alfabetización digital | Requisito del cliente, no supuesto | Prueba con 3–5 aprendices; tiempo de tarea y errores |
| RNF-02 | Debe funcionar con conectividad intermitente (uso en las actividades de campo del área) | Observación de campo | Prueba en modo offline |
| RNF-03 | Cumplir la Ley 1581 de 2012: consentimiento, finalidad, minimización y acceso restringido | Obligación legal | Auditoría de datos + consentimiento firmado |
| RNF-04 | Accesibilidad: tamaño de letra, contraste, uso con lector de pantalla | Inclusión | Auditoría WCAG AA |
| RNF-05 | Tiempo de respuesta y disponibilidad definidos con medición | Aún sin medir | Prueba de carga con el volumen de la línea base |
| RNF-06 | Los datos personales no salen de la infraestructura del SENA sin base jurídica | Obligación legal y política institucional | Revisión de configuración y de terceros |

## 3. Trazabilidad de una línea de ejemplo

_(Rellenar con la primera sesión completada. Demuestra que la cadena "evidencia → dolor → requisito" funciona.)_

```
EV-D-E1-03  →  DOL-01 (la información del área se dispersa entre hojas de cálculo y chats)  →  RC-01  →  RF-01  →  prueba / evidencia de validación
```

## 4. Reglas de mantenimiento

1. Cada sesión de discovery agrega filas; no se reescribe lo ya validado.
2. Un `DOL` sin evidencia se marca *hipótesis* y no alimenta requisitos.
3. Los identificadores no se reutilizan ni se renumeran (como en los ADR).
4. Al cerrar la Fase 1, esta matriz se versiona como *matriz de trazabilidad ERS* y se liga a la matriz de pruebas.
5. Cambio de alcance → nota en `docs/adr/` (decisión arquitectónica) antes que edición silenciosa de esta matriz.

---

## 5. Estado de la Fase 1 (borradores v0.2)

| Artefacto | Archivo | Totales | Estado |
|---|---|---|---|
| ERS borrador | `01-ers-borrador-v0.1.md` | 34 RF, 12 RNF | Pendiente de validación con el discovery |
| Casos de uso | `02-casos-de-uso.md` | 30 CU | Pendiente de validación con el discovery |
| Historias de usuario | `03-historias-usuario.md` | 31 HU | Pendiente de validación con el discovery |

**Recuento de requisitos candidatos del alcance vigente:** **34 RF** (ocho módulos de gestión + IA Local), 12 RNF, 30 CU y 31 HU.

Cadena de trazabilidad vigente: RF → CU → HU (tablas resumen en cada artefacto). Los requisitos se derivaron de `SPEC.md` v0.3 y de esta matriz; las sesiones de discovery pueden añadir, modificar o eliminar requisitos sin renumerar identificadores. Al cerrar la Fase 1, esta matriz se versiona como matriz de trazabilidad ERS y se liga a la matriz de pruebas.

## 6. Alineación con el alcance vigente

| Aspecto | Estado tras la reunión con el área (2026-10-27) |
|---|---|
| Módulos del piloto | Nueve: ocho de gestión + IA Local (M11) |
| Módulos fuera del alcance | Servicio de alimentación del área (M1) y control de equipos (M3); sus identificadores quedan congelados en §7 |
| Identificadores | No se renumeran ni se reutilizan: los retirados dejan huecos (RF-12 a RF-21, RF-27, RF-40; CU-10 a CU-17, CU-22, CU-34; HU-10 a HU-19, HU-25, HU-37) |
| Estado del proyecto | En desarrollo; el piloto de 1–2 fichas no ha comenzado |
| Trazabilidad | Cada RF vigente tiene CU, HU y prueba asociada en el ERS v0.2 (§9) |

---

## 7. Alcance retirado (congelado)

Los siguientes identificadores se retiraron del alcance del proyecto (reunión con el área de Bienestar al Aprendiz, 2026-10-27) y se conservan aquí con su título original para no perder la trazabilidad ni el histórico. **No se reimplementan, no se renumeran y no se reutilizan**; el espacio de sus identificadores queda libre.

| Identificador retirado | Título original | Motivo del retiro |
|---|---|---|
| RF-12 | Crear evento de refrigerio | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-13 | Calcular cupos por reglas | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-14 | Convocar aprendices al evento | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-15 | Confirmar o rechazar asistencia (RSVP) | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-16 | Ajustar cupos manualmente | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-17 | Registrar entrega con QR | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-18 | Registrar entrega manual (excepción) | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-19 | Generar consolidado diario para cafetería | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-20 | Cerrar evento de refrigerio | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-21 | Consultar historial de entregas por aprendiz | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-27 | Programar recordatorios de eventos | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| RF-40 | Generar planilla de entrega exportable | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-10 a CU-17, CU-22, CU-34 | Casos de uso del módulo de servicio de alimentación (convocatoria, confirmación, entrega, cierre, consolidated y exportable) | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| HU-10 a HU-19, HU-25, HU-37 | Historias de usuario del módulo de servicio de alimentación | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |

**Módulos excluidos completos:** M1 (servicio de alimentación del área) y M3 (control de equipos). El retiro es **documental**: el software de ambos módulos permanece en el repositorio (`apps/api`) porque en esta fase no se modifica el código. La descripción del proyecto en estos documentos refleja el alcance acordado con el área, no el estado del software; retirar también el código es un cambio aparte con su propio ADR.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación de la matriz inicial a partir de las sesiones de discovery |
| 0.2 | 2026-10-27 | Ajuste de alcance tras la reunión con el área de Bienestar al Aprendiz: se retiran los procesos del módulo de servicio de alimentación del área y del módulo de control de equipos (sus identificadores quedan congelados en §7) y se incorpora la fila de la IA Local. Recuento actualizado a 34 RF, 30 CU, 31 HU y 12 RNF |
