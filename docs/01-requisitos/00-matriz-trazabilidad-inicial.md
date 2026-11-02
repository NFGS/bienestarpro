# Matriz de Trazabilidad Inicial (Discovery → Requisitos) — BienestarPro

**Propósito:** conectar cada paso del proceso actual con el dolor, la métrica, la evidencia y el **requisito candidato**. Es el esqueleto de la Fase 1 (especificación de requisitos) y el control de que ninguna funcionalidad se invente: **todo requisito nace de una evidencia recogida**.

**Estado:** v0.3, alineada con el ERS borrador v0.3. Las celdas marcadas *por confirmar* se completan con las sesiones del discovery (`12-ficha-registro-sesion.md`). No es un documento estático: los identificadores (`DOL`, `RC`, `RF`, `RNF`, `EV`) se mantienen estables durante todo el proyecto para el informe y la defensa.

**Regla de oro:** `RF` y `RNF` solo nacen con `EV` o con `DOL` respaldado. Un requisito sin evidencia se elimina, no se debate. Las excepciones documentadas están en §6 (regla 6).

> **Alcance de esta matriz.** Esta matriz cubre el tramo *discovery → requisito candidato*. La trazabilidad *requisito ↔ caso de uso ↔ historia ↔ criterio de aceptación ↔ prueba ↔ evidencia ↔ estado de implementación* está en `05-matriz-trazabilidad.md`. La v0.2 afirmaba que cada RF vigente tenía CU, HU y prueba asociada sin que existiera una columna de pruebas; esa verificación se hace ahora en `05-matriz-trazabilidad.md` (§4).

> **Nota de alcance (v0.3).** El producto tiene once módulos y sirve a la Regional Quindío (ADR-0019). El MVP y el piloto cubren nueve (los de la ponencia); el servicio de alimentación (M1) y el control de equipos en portería (M3) son módulos opcionales, posteriores al MVP, que la v0.2 había retirado (ADR-0018) y la v0.3 recupera. Por eso vuelven a esta matriz los procesos AS-IS de refrigerios (§1) y de portátiles (§2) con su evidencia requerida, que **sigue sin recogerse**: `docs/00-discovery/04-as-is-refrigerios.md` está sin diligenciar. El proyecto sigue en desarrollo y el piloto de 1–2 fichas del CCYT no ha comenzado.

---

## 1. Proceso de refrigerios (AS-IS, pasos del diagrama) — M1, opcional, posterior al MVP

| Paso | Actividad actual | Actores | Herramientas (por confirmar) | Dolor esperado | Métrica | Requisito candidato | Evidencia requerida | Estado |
|---|---|---|---|---|---|---|---|---|
| A1 | Definir jornada/evento y derecho a refrigerio | | | | | | EV: resolución/lineamiento | Por confirmar |
| A2 | Calcular cantidades a preparar | | | | R1 | | EV: planilla de solicitud | Por confirmar |
| A3 | Solicitar a cafetería | | | | R1 | | EV: correo/WhatsApp de orden | Por confirmar |
| A4 | Convocar a aprendices | | | | C1–C4 | | EV: mensaje real | Por confirmar |
| A5 | Entregar y verificar quién recibe | | | | R2, R6 | | EV: foto del punto de entrega | Por confirmar |
| A6 | Registrar la entrega | | | | R5, R7 | | EV: planilla del día | Por confirmar |
| A7 | Cerrar, reportar y consolidar | | | | R3, R4 | | EV: formato de informe | Por confirmar |

## 2. Proceso de registro de portátiles (diagnóstico pendiente) — M3, opcional, posterior al MVP

| Paso | Actividad actual | Actores | Dolor esperado | Métrica | Requisito candidato | Evidencia requerida | Estado |
|---|---|---|---|---|---|---|---|
| B1 | Ingreso de equipos | | | T1, T2 | | EV: formato de portería | Por confirmar |
| B2 | Consulta del registro | | | T3 | | EV: quién consulta y para qué | Por confirmar |
| B3 | Incidente o pérdida | | | T3 | | EV: procedimiento actual | Por confirmar |

## 3. Servicios del área (según alcance del producto)

| Área funcional | Dolor esperado | Requisito candidato (verbo + capacidad) | Evidencia requerida | Prioridad (por confirmar) |
|---|---|---|---|---|
| Notificaciones a aprendices | La información se pierde o llega tarde | "Enviar avisos multicanal y confirmar la recepción" | EV: mensaje actual + tasa de respuesta | Alta (por confirmar) |
| Registro de refrigerios (M1, opcional) | Planillas manuales, duplicados | "Registrar entrega y generar el cierre sin doble digitación" | EV: planilla del día (§1) | Alta |
| Noticias y campañas | Difusión manual | "Publicar y segmentar avisos por jornada" | EV: responsable actual | Media |
| Encuestas | Recolección dispersa | "Aplicar encuesta y consolidar respuestas" | EV: formato actual | Media |
| Reuniones | Agenda y actas dispersas | "Agendar reunión y generar acta" | EV: formato de acta | Media |
| Informes | Consolidación manual | "Generar informe semanal con datos existentes" | EV: formato de informe | Media |
| Fichas y contactos de emergencia | Listados desactualizados | "Administrar datos por ficha con consentimiento y privacidad" | EV: listado actual + consentimiento | Alta |
| IA Local | El conocimiento del área está disperso y no se encuentra | "Consultar la normativa y los manuales del área con respuesta citada, en la infraestructura del área" | EV: manuales y normativa del área + responsable del índice | Alta (por confirmar) |
| Portátiles (M3, opcional) | Registro manual | "Registrar ingreso/salida de equipos" | EV: formato de portería (§2) | Por confirmar (diagnóstico pendiente) |
| Administración regional de centros y módulos | Un solo despliegue para varios centros: sin activación por centro, cada centro vería módulos que no usa y no quedaría registro de quién cambió qué | "Activar y desactivar módulos por centro" | Decisión del autor (ADR-0019); no es evidencia de campo | Alta |
| Sesión y acceso a la cuenta | La sesión no se puede renovar ni cerrar en el servidor (hoy vive en `sessionStorage`) y las cuentas nuevas no cambian su contraseña inicial | "Gestionar la sesión y el acceso a la cuenta" | Revisión del código (`apps/web/src/auth/session.ts`, `auth.controller.ts`) y hallazgos SEG-04, SEG-11 y SEG-12 de la auditoría del 2026-10-30 (`docs/04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md`); no es evidencia de campo | Alta |

## 4. Candidatos a RNF (se confirman con medición)

| ID | Restricción | Justificación | Cómo se verifica |
|---|---|---|---|
| RNF-01 | La interfaz debe ser operable por personas con baja alfabetización digital | Requisito del cliente, no supuesto | Prueba con 3–5 aprendices; tiempo de tarea y errores |
| RNF-02 | Debe funcionar con conectividad intermitente (uso en las actividades de campo del área y, en los módulos opcionales, en el punto de entrega y en la portería) | Observación de campo | Prueba en modo offline |
| RNF-03 | Cumplir la Ley 1581 de 2012: consentimiento, finalidad, minimización y acceso restringido | Obligación legal | Auditoría de datos + consentimiento firmado |
| RNF-04 | Accesibilidad: tamaño de letra, contraste, uso con lector de pantalla | Inclusión | Auditoría WCAG AA |
| RNF-05 | Tiempo de respuesta y disponibilidad definidos con medición | Aún sin medir | Prueba de carga con el volumen de la línea base |
| RNF-06 | Los datos personales no salen de la infraestructura del SENA sin base jurídica | Obligación legal y política institucional | Revisión de configuración y de terceros |
| RNF-13 | Cada módulo opcional se activa por centro y cada módulo aísla sus datos entre centros | Decisión de alcance regional (ADR-0019); no es evidencia de campo | Pruebas de `MODULE_DISABLED` y de aislamiento entre dos centros en cada módulo |
| RNF-14 | La seguridad operativa (configuración, límites, cabeceras, auditoría atómica y dependencias) es verificable | Hallazgos SEG-01 a SEG-04, SEG-09 a SEG-11 y SEG-13 de la auditoría del 2026-10-30; no es evidencia de campo | Pruebas de arranque, de límites y de auditoría; escaneo de dependencias |

Los RNF-07 a RNF-12 se especifican directamente en el ERS (§5).

## 5. Trazabilidad de una línea de ejemplo

_(Rellenar con la primera sesión completada. Demuestra que la cadena "evidencia → dolor → requisito" funciona.)_

```
EV-D-E1-03  →  DOL-01 (la información del área se dispersa entre hojas de cálculo y chats)  →  RC-01  →  RF-01  →  prueba / evidencia de validación
```

## 6. Reglas de mantenimiento

1. Cada sesión de discovery agrega filas; no se reescribe lo ya validado.
2. Un `DOL` sin evidencia se marca *hipótesis* y no alimenta requisitos.
3. Los identificadores no se reutilizan ni se renumeran (como en los ADR).
4. La matriz de trazabilidad ERS, ligada a las pruebas, es `05-matriz-trazabilidad.md`; esta matriz sigue siendo la del tramo discovery → requisito candidato.
5. Cambio de alcance → nota en `docs/adr/` (decisión arquitectónica) antes que edición silenciosa de esta matriz.
6. Excepciones documentadas a la regla de oro: RF-47, RF-48, RNF-13 y RNF-14 nacen de decisiones de arquitectura y de la auditoría de seguridad, no del discovery de campo; RF-49 a RF-57 (M3) son hipótesis hasta que el diagnóstico de portería (§2) los confirme, ajuste o elimine; RF-12 a RF-21, RF-27 y RF-40 (M1) conservan la evidencia requerida de §1, aún sin recoger.

---

## 7. Estado de la Fase 1 (borradores v0.3)

| Artefacto | Archivo | Estado |
|---|---|---|
| ERS borrador | `01-ers-borrador-v0.1.md` (v0.3) | Pendiente de validación con el discovery |
| Casos de uso | `02-casos-de-uso.md` (v0.3) | Pendiente de validación con el discovery |
| Historias de usuario | `03-historias-usuario.md` (v0.3) | Pendiente de validación con el discovery |
| Diagrama de casos de uso | `04-diagrama-casos-de-uso.md` (v0.3) | Pendiente de validación con el discovery |
| Matriz de trazabilidad ERS | `05-matriz-trazabilidad.md` (v0.1) | Primera versión; el estado de implementación se actualiza con cada rebanada |

**Las cifras vigentes de requisitos (módulos, RF, CU, HU y RNF) se leen solo en ERS §11.** Cadena de trazabilidad vigente: RF → CU → HU → criterio de aceptación → prueba → evidencia → estado de implementación (`05-matriz-trazabilidad.md`). Los requisitos se derivaron de `SPEC.md` y de esta matriz; las sesiones de discovery pueden añadir, modificar o eliminar requisitos sin renumerar identificadores.

## 8. Alineación con el alcance vigente

| Aspecto | Estado (2026-10-30) |
|---|---|
| Módulos del producto | Once: el MVP de nueve (los de la ponencia) y dos opcionales posteriores al MVP, M1 y M3 (ADR-0019) |
| Alcance geográfico | Regional Quindío; el CCYT es el centro del piloto y del caso de estudio |
| Módulos opcionales | M1 y M3 nacen inactivos y se activan por centro; sus procesos AS-IS (§1 y §2) siguen sin evidencia |
| Identificadores | No se renumeran ni se reutilizan: los que la v0.2 había retirado (RF-12 a RF-21, RF-27, RF-40; CU-10 a CU-17, CU-22, CU-34; HU-10 a HU-19, HU-25, HU-37) recuperaron su identificador y su texto |
| Estado del proyecto | En desarrollo; el piloto de 1–2 fichas no ha comenzado |
| Trazabilidad | Verificada en `05-matriz-trazabilidad.md` (§4): cada RF tiene al menos un CU, una HU y una prueba existente o prevista, y cada RNF tiene una prueba o medición existente o prevista |

---

## 9. Alcance retirado: ninguno vigente

No hay identificadores retirados vigentes. La v0.2 (2026-10-27, ADR-0018) congeló RF-12 a RF-21, RF-27 y RF-40, CU-10 a CU-17, CU-22 y CU-34, y HU-10 a HU-19, HU-25 y HU-37; la v0.3 (2026-10-30, ADR-0019) los recuperó como requisitos de un módulo opcional, con su identificador y su texto originales (ERS §4.3). Esta sección se conserva para registrar futuros retiros con su título original y su motivo.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación de la matriz inicial a partir de las sesiones de discovery |
| 0.2 | 2026-10-27 | Ajuste de alcance tras la reunión con el área de Bienestar al Aprendiz: se retiran los procesos del módulo de servicio de alimentación del área y del módulo de control de equipos (sus identificadores quedan congelados en §7) y se incorpora la fila de la IA Local. Recuento de esa versión: 34 RF, 30 CU, 31 HU y 12 RNF (cifras históricas; las vigentes están en el ERS §11) |
| 0.3 | 2026-10-30 | Alcance regional y módulos opcionales (ADR-0019): once módulos, con M1 y M3 como módulos opcionales posteriores al MVP. Se restauran los procesos AS-IS de refrigerios y de portátiles (§1 y §2, con las columnas alineadas) y las filas de servicios de M1 y M3 (§3); se añaden las filas de administración regional y de sesión y acceso, y RNF-13 y RNF-14 (§4). El tramo discovery → requisito candidato se separa de la matriz ERS (`05-matriz-trazabilidad.md`), que se crea y corrige la afirmación sin respaldo sobre pruebas. §7 sin totales (única fuente: ERS §11) y §9 sin alcance retirado vigente. Con la restauración, las referencias «matriz §3» y «matriz §4» del ERS vuelven a apuntar a «Servicios del área» y «Candidatos a RNF» |
