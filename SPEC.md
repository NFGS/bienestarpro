# SPEC — BienestarPro

**Versión:** 0.4
**Fecha:** 2026-10-30
**Estado:** Vigente. Es la especificación de origen (Fase 0) de la que se derivaron los requisitos del alcance vigente (ver el ERS); las decisiones posteriores viven en `docs/adr/` (ver el índice).

---

## 1. Visión y problema

El área de Bienestar al Aprendiz del Centro de Comercio y Turismo (CCYT; SENA, Armenia) opera con poco personal para múltiples funciones, comunicación informal y registros manuales dispersos, lo que genera reprocesos, avisos tardíos, baja visibilidad de sus servicios y conocimiento institucional sin organizar. El CCYT es el **centro piloto** y el caso de estudio de la investigación. El producto se diseña para servir a toda la **Regional Quindío**: varios centros de formación sobre un solo despliegue multi-centro, cada uno con sus datos aislados y sus módulos activables (ADR-0019). El diagnóstico se hizo en el CCYT; las necesidades de los demás centros se validan antes de activarlos (§9).

**Regla de oro del sistema:** que la información correcta llegue a la persona correcta en el momento correcto, sin que nadie tenga que recordárselo.

**Objetivo general:** plataforma de operación integral de bienestar para los centros de formación de la Regional Quindío que comunique multicanalmente (correo, WhatsApp, push), centralice los datos por ficha y los procesos de comunicación institucional, e incorpore una aplicación de IA Local para consultar la normativa y los manuales del área con respuesta citada. Cada centro activa solo los módulos que necesita, y la capacidad multi-centro permite escalar a nivel nacional.

## 2. Alcance por módulos

| Orden | Módulo | Descripción | Fase objetivo | En el MVP | Estado por defecto |
|---|---|---|---|---|---|
| 1 | M4 Administración | Identidad, RBAC, multi-centro, auditoría, segundo factor (TOTP) | F4 | Sí | Núcleo, siempre activo |
| 2 | M9 Fichas por jornada | Directorio maestro: programas, fichas, jornadas (mañana/tarde/noche), instructores, aprendices y consentimientos | F4 | Sí | Núcleo, siempre activo |
| 3 | M2 Notificaciones | Hub multicanal con plantillas, preferencias, fallback y acuses | F4 | Sí | Núcleo, siempre activo |
| 4 | M10 Contactos de emergencia | Directorio restringido con auditoría de accesos | F4 | Sí | Activo |
| 5 | M6 Noticias y campañas | Publicación segmentada + analítica básica | F4 | Sí | Activo |
| 6 | M7 Encuestas | Pulso y encuestas con resultados agregados (doble uso: institucional e investigación) | F4 | Sí | Activo |
| 7 | M8 Reuniones y agenda | Programación, RSVP y recordatorios; sincronización de calendarios | F4 | Sí | Activo |
| 8 | M5 Informes | Informes consolidados, exportación CSV y tablero de indicadores (PDF/Excel en la siguiente iteración) | F4 (cierre) | Sí | Implementado; activable por centro |
| 9 | M11 IA Local | Consulta de la normativa y los manuales del área con citas; clasificación de mensajes por tema y tono; ejecución local e indexación documental | F4 | Sí | Implementado; activable por centro (rollout apagado en centros existentes) |
| 10 | M1 Servicio de alimentación (refrigerios) | Eventos de refrigerio: convocatoria, cupos por reglas, confirmación, entrega con QR y consolidado para cafetería. Reutiliza el código existente | Posterior al MVP | No | Inactivo |
| 11 | M3 Control de equipos portátiles (portería) | Registro de ingreso y salida en modo kiosco, visitantes y reportes. Requisitos por confirmar (RF-49 a RF-57, ERS v0.3); sin código | Posterior al MVP | No | Inactivo y no disponible hasta que exista |

**Activación por centro (ADR-0019).** «Estado por defecto» es el estado de un centro nuevo. Los módulos núcleo (M4, M9 y M2) no se pueden desactivar. Los demás los activa o desactiva por centro solo el superadmin; desactivar no borra datos, y el servidor rechaza con `MODULE_DISABLED` todo lo que esté inactivo. Además, cada despliegue fija qué módulos están disponibles (variable `MODULES_AVAILABLE`). **Prioridad de construcción:** primero los cimientos de seguridad y el registro de módulos, luego M11 IA Local; M5 completa el MVP.

**Módulos opcionales posteriores al MVP (M1 y M3).** Estos módulos están fuera del MVP y de la evaluación de la investigación, y cada centro decide si los activa (ADR-0019, que reemplaza parcialmente a ADR-0018):

- **M1 Servicio de alimentación (refrigerios).** El código ya existe (`apps/api/src/events` y las páginas de eventos y entrega) y se reincorpora como módulo opcional, inactivo por defecto. Antes de activarlo en cualquier centro deben aplicarse las correcciones de seguridad pendientes. Sus requisitos, hasta ahora congelados, vuelven a ser requisitos de un módulo posterior al MVP (ver el ERS).
- **M3 Control de equipos portátiles (portería).** Nunca se construyó: no tiene código. Sus requisitos (RF-49 a RF-57) están por confirmar en el ERS v0.3 y falta el diagnóstico de portería. Su clave figura en el registro como inactiva y no disponible hasta que exista.

**Piloto:** 1–2 fichas del CCYT + personal de bienestar, una vez cerrados los nueve módulos del MVP. El proyecto está **en desarrollo** y el piloto **no ha comenzado**.

## 3. Actores y roles (RBAC)

| Rol | Alcance | Capacidades principales |
|---|---|---|
| Superadmin (TI) | Regional | Configuración, alta de centros, activación de módulos por centro, auditoría |
| Coordinación Bienestar | Centro | Fichas, jornadas, publicar, informes, usuarios, base documental de la IA Local; consultar los módulos activos de su centro |
| Auxiliar Bienestar | Centro | Operar jornadas, registrar asistencia, apoyar actividades del área |
| Instructor / Director de ficha | Ficha | Ver su ficha, confirmar, resúmenes |
| Vocero / Subvocero | Ficha | Apoyo operativo del grupo |
| Aprendiz | Propio | Confirmar asistencia, historial y participación en encuestas |
| Responsable de la IA Local | Centro | Cargar la base documental, supervisar el índice y revisar la calidad de las respuestas |
| Cafetería (posterior al MVP) | Centro | Consolidado diario y preparación de refrigerios. Solo en centros con M1 activo |
| Vigilante / Portería (posterior al MVP) | Centro | Registro de equipos en modo kiosco. Solo en centros con M1 o M3 activo |

Modelo RBAC + ABAC por ámbito (centro/programa/ficha) con Row-Level Security en PostgreSQL. TOTP obligatorio para los roles de administración y, cuando exista M3, para Vigilante / Portería. El superadmin (TI) es regional y Coordinación es por centro; no hay un rol de «coordinación regional» en el MVP (pregunta abierta en ADR-0019). La asignación de los roles posteriores al MVP (Cafetería y Vigilante / Portería) se limita a los centros con el módulo correspondiente activo (regla opcional, ADR-0019).

## 4. Arquitectura (alto nivel)

- **Monolito modular** NestJS por dominios; sidecar Python para ETL, informes e IA.
- **PWA offline-first** (caché Workbox + cola local) para la operación de campo del área.
- **Multi-tenant** desde el día 1: columna `center_id` + RLS (el parámetro de sesión de PostgreSQL que fija el centro activo es `app.centro_id`).
- **Registro de módulos en dos niveles** (ADR-0019): cada despliegue fija qué módulos están disponibles (`MODULES_AVAILABLE`) y la activación se guarda por centro en la base de datos (tabla `center_modules`, con RLS). Un guard en el servidor (`@ModuleGate`) rechaza con `MODULE_DISABLED` lo inactivo; el menú solo oculta. Los módulos núcleo no se desactivan, las dependencias se validan y desactivar no borra datos.
- **Hub de notificaciones**: patrón outbox + colas (BullMQ) + adaptadores intercambiables (correo, WhatsApp, push).
- **Despliegue de producción de referencia** (ADR-0020, propuesta pendiente de confirmación): un servidor propio del SENA con Docker Compose y Caddy (web y API en el mismo origen), PostgreSQL con `pgvector`, Redis, el sidecar de IA y Ollama. Los datos y la inferencia no salen de la infraestructura del SENA; los canales de notificación (correo, WhatsApp, push) son la excepción inherente al producto. Las capas gratuitas (Neon, Upstash, Render, Vercel) quedan solo para demostraciones con datos sintéticos (ADR-0007).
- Decisiones vigentes y pendientes: ver `docs/adr/README.md`.

## 5. Datos y privacidad

- PostgreSQL como fuente de verdad; `pgvector` para el índice local de la IA Local (fragmentos y vectores de los manuales y la normativa del área).
- Ley 1581 de 2012: minimización, finalidad, retención definida, consentimientos.
- Datos sensibles (contactos de emergencia): acceso por rol mínimo + auditoría de lecturas.
- Encuestas: anonimato por diseño cuando aplique; sin `usuario_id` en modo anónimo.
- Índice documental de la IA Local: solo manuales y normativa del área, sin datos personales; la inferencia se ejecuta dentro de la infraestructura del área.

## 6. Notificaciones

- Canales del MVP: correo (Gmail API/SMTP transaccional) + WhatsApp (ruta oficial, número de prueba en desarrollo) + push web (VAPID).
- Plantillas versionadas; WhatsApp utility sujeto a aprobación de Meta.
- Preferencias por usuario, horario silencioso, rate-limit anti-spam, registro `sent/delivered/read/failed`.
- Fallback en cascada: push → WhatsApp → correo.

## 7. Calidad y pruebas

- Gates: lint + typecheck + pruebas unitarias/integración; E2E Playwright para flujos críticos.
- ISO 25010 como marco de atributos de calidad (declarado en la Fase 2 — Arquitectura).
- Observabilidad: logs estructurados, métricas, acuses de entrega.

## 8. Investigación (I+D+i del SENA)

- Marco: proyecto de I+D+i en curso del Semillero de investigación E-QUID, dentro del sistema de I+D+i del SENA; rol semillerista.
- Alcance temático: la gestión operativa y la comunicación del área, con la aplicación de IA Local (M11) como parte del alcance: consulta de la normativa y los manuales del área con citas y ejecución local de la inferencia.
- Caso de estudio y piloto: el CCYT (1–2 fichas). El **producto** es regional (ADR-0019), pero la investigación no evalúa a los demás centros: los resultados del piloto describen al CCYT y no se extrapolan sin evidencia propia. M1 y M3 quedan fuera de la evaluación.
- Productos comprometidos: software (registro DNDA), ponencia/artículo, apropiación social (capacitaciones, cartilla), formación de semilleristas.
- Ética: consentimiento informado, protección de menores, datos sintéticos en desarrollo.
- Detalle en `docs/sennova/`.

## 9. Riesgos principales

| Riesgo | Mitigación |
|---|---|
| Alcance amplio | Rebanadas verticales, equipo de una persona (solicitud de 1–2 semilleristas), estimación en Fase 2 |
| Verificación Meta (WhatsApp) | Iniciar trámite temprano; número de prueba; adaptador |
| Datos personales (Ley 1581) | RBAC mínimo, auditoría, consentimientos |
| Hardware limitado para la IA Local (desarrollo y producción) | Dimensionar equipo del semillero (memoria, disco) y tiempo de respuesta; el mínimo orientativo del servidor de producción es una máquina de 16 GB de RAM sin GPU, y una GPU reduce la latencia (ADR-0020; el modelo y las latencias se fijan en ADR-0009 después de medir); modelos abiertos y embeddings locales; sin envío de datos a servicios externos |
| Privacidad de los documentos indexados | Corpus solo con manuales y normativa del área sin datos personales; revisión previa a indexar y registro de indexación auditable |
| Calidad de las respuestas de la IA Local | Respuesta con cita a la fuente, validación humana antes de aplicar y registro de consultas para revisión periódica |
| Alcance regional con tres centros (más datos personales y más variantes de necesidad; el diagnóstico se hizo solo en el CCYT; `users`, `centers` y `audit_log` aún no tienen RLS) | RLS y prueba de aislamiento entre dos centros en cada módulo (ADR-0019); cerrar los hallazgos de aislamiento de la auditoría de seguridad antes de cargar datos reales de un segundo centro; validar las necesidades de cada centro antes de activarlo; el caso de estudio sigue siendo el CCYT |
| Activación errónea de módulos (un módulo activado por error expone funciones o datos a un centro que no los esperaba; un endpoint sin guard deja accesible un módulo inactivo) | Solo el superadmin activa, con confirmación y auditoría; M1 y M3 nacen inactivos; el núcleo no se desactiva; `@ModuleGate` obligatorio, con una prueba de arquitectura que lo exige (ADR-0019) |

## 10. Glosario

| Término | Significado |
|---|---|
| ADSO | Análisis y Desarrollo de Software (programa SENA) |
| ADR | Architecture Decision Record |
| Hub de notificaciones | Componente central que enruta mensajes a canales |
| IA Local | Aplicación de asistencia institucional que se ejecuta dentro de la infraestructura del área; los datos de la consulta no salen de ella |
| RAG | Recuperación aumentada con generación: se recuperan los fragmentos relevantes de la base documental y se redacta la respuesta con esos fragmentos como contexto, citando la fuente |
| RLS | Row-Level Security (aislamiento por fila en PostgreSQL) |
| SENNOVA | Sistema de I+D+i del SENA |
| TRL | Technology Readiness Level (madurez tecnológica) |

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-08 | Creación (Fase 0) |
| 0.2 | 2026-10-21 | Sincronización con el estado real de la documentación: 13 ADR redactados |
| 0.3 | 2026-10-27 | Alineación con el alcance vigente acordado con el área de Bienestar al Aprendiz: nueve módulos (ocho de gestión + IA Local; desde la v0.4, el MVP) con M11 en fase F4; actores sin los roles retirados, con el rol «Responsable de la IA Local»; TOTP solo para administración; `pgvector` para el índice local de la IA Local; riesgos y glosario actualizados. Cifras: 34 RF · 30 CU · 31 HU · 12 RNF · 14 ADR. Se retiran de la v0.2 las cifras de alcance que incluían los módulos fuera de alcance |
| 0.4 | 2026-10-30 | Alcance regional: el producto sirve a la Regional Quindío y el CCYT es el centro piloto y del caso de estudio (ADR-0019). Once módulos, con el MVP de nueve y los módulos opcionales posteriores al MVP (M1 y M3, reemplazo parcial del ADR-0018) activables por centro; columnas «En el MVP» y «Estado por defecto» en §2. Actores: superadmin regional, coordinación por centro, Responsable de la IA Local y los roles posteriores al MVP Cafetería y Vigilante/Portería. Arquitectura: registro de módulos y topología de producción de referencia (ADR-0020, propuesta). Investigación: caso de estudio y piloto en el CCYT, producto regional. Riesgos nuevos: alcance regional, activación errónea de módulos y hardware de la IA. Las cifras de requisitos se leen en el ERS; esta versión no las repite |

- **v0.5 (2026-11-02):** M5 Informes y M11 IA Local implementados y verificados; pgvector en migración 0030, sidecar RAG y pantalla web. La exportación PDF/Excel de M5 y la prueba de red aislada de M11 quedan como cierre operativo.
