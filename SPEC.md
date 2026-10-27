# SPEC — BienestarPro

**Versión:** 0.3
**Fecha:** 2026-10-27
**Estado:** Vigente. Es la especificación de origen (Fase 0) de la que se derivaron los 34 RF del alcance vigente; las decisiones posteriores viven en `docs/adr/` (18 ADR numerados, 14 redactados).

---

## 1. Visión y problema

El área de Bienestar al Aprendiz del Centro de Comercio y Turismo (SENA, Armenia) opera con poco personal para múltiples funciones, comunicación informal y registros manuales dispersos, lo que genera reprocesos, avisos tardíos, baja visibilidad de sus servicios y conocimiento institucional sin organizar.

**Regla de oro del sistema:** que la información correcta llegue a la persona correcta en el momento correcto, sin que nadie tenga que recordárselo.

**Objetivo general:** plataforma de operación integral de bienestar que comunique multicanalmente (correo, WhatsApp, push), centralice los datos por ficha y los procesos de comunicación institucional, e incorpore una aplicación de IA Local para consultar la normativa y los manuales del área con respuesta citada, con capacidad multi-centro para escalar a nivel nacional.

## 2. Alcance por módulos

| Orden | Módulo | Descripción | Fase objetivo |
|---|---|---|---|
| 1 | M4 Administración | Identidad, RBAC, multi-centro, auditoría, segundo factor (TOTP) | F4 |
| 2 | M9 Fichas por jornada | Directorio maestro: programas, fichas, jornadas (mañana/tarde/noche), instructores, aprendices y consentimientos | F4 |
| 3 | M2 Notificaciones | Hub multicanal con plantillas, preferencias, fallback y acuses | F4 |
| 4 | M10 Contactos de emergencia | Directorio restringido con auditoría de accesos | F4 |
| 5 | M6 Noticias y campañas | Publicación segmentada + analítica básica | F4 |
| 6 | M7 Encuestas | Pulso y encuestas con resultados agregados (doble uso: institucional e investigación) | F4 |
| 7 | M8 Reuniones y agenda | Programación, RSVP y recordatorios; sincronización de calendarios | F4 |
| 8 | M5 Informes | Informes consolidados periódicos, exportables PDF/Excel, tablero de indicadores | F4 (cierre) |
| 9 | M11 IA Local | Consulta de la normativa y los manuales del área con citas; clasificación de mensajes por tema y tono; ejecución local e indexación documental | F4 |

**Alcance retirado (fuera del proyecto):** el módulo de servicio de alimentación del área (M1) y el de control de equipos (M3). Sus requisitos quedan congelados en el ERS (§10) y su software permanece en el repositorio sin formar parte del alcance del proyecto.

**Piloto:** 1–2 fichas + personal de bienestar, una vez cerrados los nueve módulos del alcance vigente. El proyecto está **en desarrollo** y el piloto **no ha comenzado**.

## 3. Actores y roles (RBAC)

| Rol | Alcance | Capacidades principales |
|---|---|---|
| Superadmin (TI) | Global | Configuración, tenants, auditoría |
| Coordinación Bienestar | Centro | Fichas, jornadas, publicar, informes, usuarios, base documental de la IA Local |
| Auxiliar Bienestar | Centro | Operar jornadas, registrar asistencia, apoyar actividades del área |
| Instructor / Director de ficha | Ficha | Ver su ficha, confirmar, resúmenes |
| Vocero / Subvocero | Ficha | Apoyo operativo del grupo |
| Aprendiz | Propio | Confirmar asistencia, historial y participación en encuestas |
| Responsable de la IA Local | Centro | Cargar la base documental, supervisar el índice y revisar la calidad de las respuestas |

Modelo RBAC + ABAC por ámbito (centro/programa/ficha) con Row-Level Security en PostgreSQL. TOTP obligatorio para los roles de administración.

## 4. Arquitectura (alto nivel)

- **Monolito modular** NestJS por dominios; sidecar Python para ETL, informes e IA.
- **PWA offline-first** (caché Workbox + cola local) para la operación de campo del área.
- **Multi-tenant** desde el día 1: `centro_id` + RLS.
- **Hub de notificaciones**: patrón outbox + colas (BullMQ) + adaptadores intercambiables (correo, WhatsApp, push).
- **Despliegue piloto**: capas gratuitas (Neon, Upstash, Render, Vercel) con ruta de migración a VPS.
- Decisiones pendientes: ver `docs/adr/README.md` (18 ADR numerados; 14 redactados).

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
- ISO 25010 como marco de atributos de calidad (declarado en Fase 2).
- Observabilidad: logs estructurados, métricas, acuses de entrega.

## 8. Investigación (I+D+i del SENA)

- Marco: proyecto de I+D+i en curso del Semillero de investigación E-QUID, dentro del sistema de I+D+i del SENA; rol semillerista.
- Alcance temático: la gestión operativa y la comunicación del área, con la aplicación de IA Local (M11) como parte del alcance: consulta de la normativa y los manuales del área con citas y ejecución local de la inferencia.
- Productos comprometidos: software (registro DNDA), ponencia/artículo, apropiación social (capacitaciones, cartilla), formación de semilleristas.
- Ética: consentimiento informado, protección de menores, datos sintéticos en desarrollo.
- Detalle en `docs/sennova/`.

## 9. Riesgos principales

| Riesgo | Mitigación |
|---|---|
| Alcance amplio | Rebanadas verticales, equipo de una persona (solicitud de 1–2 semilleristas), estimación en Fase 2 |
| Verificación Meta (WhatsApp) | Iniciar trámite temprano; número de prueba; adaptador |
| Datos personales (Ley 1581) | RBAC mínimo, auditoría, consentimientos |
| Hardware limitado para la IA Local | Dimensionar equipo del semillero (memoria, disco) y tiempo de respuesta; modelos abiertos y embeddings locales; sin envío de datos a servicios externos |
| Privacidad de los documentos indexados | Corpus solo con manuales y normativa del área sin datos personales; revisión previa a indexar y registro de indexación auditable |
| Calidad de las respuestas de la IA Local | Respuesta con cita a la fuente, validación humana antes de aplicar y registro de consultas para revisión periódica |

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
| 0.3 | 2026-10-27 | Alineación con el alcance vigente acordado con el área de Bienestar al Aprendiz: nueve módulos (ocho de gestión + IA Local) con M11 en fase F4; actores sin los roles retirados, con el rol «Responsable de la IA Local»; TOTP solo para administración; `pgvector` para el índice local de la IA Local; riesgos y glosario actualizados. Cifras: 34 RF · 30 CU · 31 HU · 12 RNF · 14 ADR. Se retiran de la v0.2 las cifras de alcance que incluían los módulos fuera de alcance |
