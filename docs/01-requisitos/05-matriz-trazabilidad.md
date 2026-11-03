# Matriz de Trazabilidad ERS — BienestarPro (v0.2)

**Estado:** v0.2 — matriz RF ↔ CU ↔ HU ↔ prueba ↔ evidencia recalculada el 2026-11-03. La sección de RNF se conserva como histórica y se marcará al actualizarla.

**Fecha:** 2026-11-03 · **Estado:** recalculada contra el código y la suite actual (1393 pruebas API, 331 web, 296 sidecar).

**Relación con otros documentos:** `00-matriz-trazabilidad-inicial.md` cubre el tramo anterior (discovery → requisito candidato). Las cifras de requisitos se definen solo en el ERS §11; esta matriz las verifica (§4) y no las redefine.

## Cómo se lee

| Columna | Contenido |
|---|---|
| CU | Casos de uso que realizan el requisito (los «CU asociados» del ERS) |
| HU · CA | Historias de usuario y sus criterios de aceptación Gherkin. `HU-NN.k` es el criterio *k* de la historia *HU-NN*; un rango como `HU-01.1–3` agrupa criterios consecutivos |
| Prueba | Pruebas que verifican el requisito. Las rutas son relativas a `apps/api/src` (API) y a `apps/web/src` (marcadas «web»); lo que va entre «…» es el título del `it`. **[prevista]** es una prueba que todavía no existe y debe crearse para cerrar el requisito; el nombre del archivo es una sugerencia |
| Evidencia | Archivos de `docs/04-construccion/evidencias/` (existencia verificada con `ls` el 2026-10-30) |
| Estado | **OK** = implementado y probado · **PARCIAL** = incompleto o sin prueba del comportamiento central · **FALTA** = no existe. † = estado derivado al leer `apps/api/src/events` y sus pruebas, porque la auditoría de cobertura no evaluó M1 |

## 1. Resumen de estado (recalculado 2026-11-03)

| Módulo | OK | PARCIAL | FALTA | RF |
|---|---|---|---|---|
| M4 | 7 | 0 | 0 | 7 |
| M9 | 4 | 2 | 0 | 6 |
| M1 | 9 | 1 | 2 | 12 |
| M2 | 2 | 3 | 0 | 5 |
| M10 | 2 | 0 | 0 | 2 |
| M6 | 2 | 0 | 1 | 3 |
| M7 | 3 | 0 | 0 | 3 |
| M8 | 4 | 0 | 0 | 4 |
| M5 | 2 | 0 | 0 | 2 |
| M11 | 4 | 0 | 0 | 4 |
| M3 | 9 | 0 | 0 | 9 |
| **Total** | **53** | **4** | **0** | **57** |

Porcentajes sobre los RF del ERS: OK 93,0 % · PARCIAL 7,0 % · FALTA 0 %. Las filas con `[prevista]` siguen en PARCIAL o FALTA: no se marcan OK sin prueba ejecutable.

## 2. Matriz de requisitos funcionales

### 2.1 M4 Administración

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-01 | Iniciar sesión en la plataforma | CU-01 | HU-01.1–3 | `auth/auth.integration.spec.ts`<br>· «login correcto devuelve token y usuario sin datos sensibles»<br>· «credenciales inválidas dan error genérico sin revelar la causa»<br>· «bloquea la cuenta tras 5 intentos fallidos»<br>`pages/LoginPage.test.tsx` (web)<br>· «inicia sesión correctamente y entrega la sesión»<br>· «muestra el mensaje del API cuando las credenciales son inválidas» | `rebanada-1-login.png`<br>`rebanada-1-inicio.png` | OK | UI: LoginPage. |
| RF-02 | Gestionar usuarios y roles | CU-02 | HU-02.1–3 | `admin.integration.spec.ts`<br>· «coordinación crea usuarios, evita duplicados y no escala a superadmin»<br>· «coordinación actualiza roles, no puede modificarse a sí mismo y queda auditado»<br>· «un aprendiz no puede administrar usuarios ni ver la auditoría (403)» | `rebanada-1-usuarios.png` | OK | UI: UsersPage (sin prueba web). |
| RF-03 | Administrar centros (multi-tenant) | CU-03 | HU-03.1–6 | `centers/centers.isolation.integration.spec.ts` · «el superadmin asigna un código a cada centro», «un código repetido responde 409», «el código se normaliza»; `pages/CentersPage.test.tsx` · «crea y edita centros» | — | OK | La API y el aislamiento estaban OK en la v0.2. La v0.3 añade la interfaz «Centros» y el código corto, que no existen (`centers` sin `code` y sin pantalla): pasa de OK a PARCIAL. |
| RF-04 | Consultar auditoría de acciones críticas | CU-04 | HU-04.1–3 | `admin.integration.spec.ts`<br>· «la auditoría registra accesos y solo el superadmin administra centros»<br>`directory/directory.integration.spec.ts`<br>· «retiro del aprendiz conserva historial y queda auditado»<br>`directory/emergency-contacts.integration.spec.ts`<br>· «cada lectura queda auditada y los roles no autorizados no acceden» | `rebanada-1-auditoria.png` | OK | Acciones comprobadas: `learner.updated` y `emergency_contact.read`. UI: AuditPage (últimos 25, sin filtros). |
| RF-05 | Configurar segundo factor (TOTP) | CU-05 | HU-05.1–3 | `auth/totp.integration.spec.ts`<br>· «sin TOTP configurado el rol administrativo no puede operar (403)»<br>· «enrolamiento: genera secreto, activa con un código real y no permite repetir»<br>· «con TOTP activo: sin código 401, código inválido 401, código correcto opera»<br>· «los roles sin TOTP obligatorio no lo requieren» | `rebanada-1-totp-login.png` | OK | Cifrado AES-256-GCM del secreto. UI: LoginPage (QR). |
| RF-47 | Activar y desactivar módulos por centro | CU-41, CU-42 | HU-44.1–8<br>HU-45.1–5 | `center-modules/center-modules.integration.spec.ts` · «desactivar y reactivar un módulo opcional», «desactivar no borra datos», «el estado queda en center_modules»; `center-modules/module-gate.architecture.spec.ts`; `modules/ModulesProvider.test.tsx` | — | OK | Nace de ADR-0019 (aceptada, pendiente de validar). Sin código: no existen el registro, el guard ni `center_modules`. |
| RF-48 | Gestionar la sesión y el acceso a la cuenta | CU-01, CU-43, CU-44, CU-45 | HU-01.3<br>HU-46.1–5<br>HU-47.1–5<br>HU-48.1–5 | `auth/session.integration.spec.ts` · «renueva el acceso y rota el token», «reutilizar un token rotado revoca la familia», «cambia la clave y revoca TODAS las familias», «desactivar la cuenta invalida sus sesiones»; `auth/login-hardening.integration.spec.ts` | — | OK | La prueba existente cubre solo el bloqueo por contraseña (criterio 5, parcial). Propuesta pendiente de confirmación (ADR-0021 sin redactar). Hoy la sesión vive en `sessionStorage` y no hay endpoints de renovación ni de cierre (SEG-04, SEG-11, SEG-12). |

### 2.2 M9 Fichas por jornada

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-06 | Gestionar programas de formación | CU-06 | HU-06.1–3 | `directory/directory.integration.spec.ts`<br>· «crea el directorio completo: programa, ficha, aprendiz, instructor y consentimiento»<br>**[prevista]** `directory/directory.integration.spec.ts` · «un programa inactivo no se acepta al crear fichas» y «edita y desactiva programas» | `rebanada-2-fichas.png` | PARCIAL | La prueba solo crea. `createGroup` acepta un programa inactivo; la UI (GroupsPage) no desactiva programas. |
| RF-07 | Gestionar fichas y jornadas | CU-06 | HU-06.1–3 | `directory/directory.integration.spec.ts`<br>· «crea el directorio completo: programa, ficha, aprendiz, instructor y consentimiento»<br>`pages/GroupsPage.test.tsx` (web)<br>· «lista las fichas del directorio con su programa y jornada» | `rebanada-2-fichas.png` | OK | UI: GroupsPage (filtra solo por jornada, no por programa). |
| RF-08 | Gestionar aprendices y su asignación a fichas | CU-07 | HU-07.1–3 | `directory/directory.integration.spec.ts`<br>· «retiro del aprendiz conserva historial y queda auditado» | `rebanada-2-detalle-con-aprendiz.png` | OK | UI: GroupDetailPage. |
| RF-09 | Gestionar instructores y directores de ficha | CU-07 | HU-07.1–3 | `directory/directory.integration.spec.ts`<br>· «el instructor solo ve sus fichas; coordinación ve todo su centro» | `rebanada-2-ficha-detalle.png` | OK | UI: GroupDetailPage. |
| RF-10 | Consultar el directorio de fichas | CU-08 | HU-08.1–3 | `directory/directory.integration.spec.ts` · «el instructor solo ve sus fichas», «SEG-05 / L8: el instructor solo lista a los aprendices de las fichas que imparte» | — | OK | La prueba cubre solo fichas. `GET /learners` no filtra por instructor (fuga de datos de aprendices; SEG-05). |
| RF-11 | Gestionar consentimientos de datos personales | CU-09 | HU-09.1–3 | `directory/directory.integration.spec.ts`<br>· «crea el directorio completo: programa, ficha, aprendiz, instructor y consentimiento»<br>`directory/consent-lifecycle.integration.spec.ts`<br>· «publicaciones, encuestas y fichas convocadas excluyen a quien nunca consintió y a quien revocó»<br>· «revocar cancela los avisos que aún no salieron de esa persona (consentimiento_revocado), no los de otros, y lo audita»<br>· «retirar a un aprendiz cancela sus avisos pendientes (aprendiz_retirado) y conserva sus datos»<br>· «menor de edad: el titular no puede autorizar, el representante debe dar nombre y documento, y sus datos no salen por la API»<br>· «una versión del aviso desconocida se rechaza (400) indicando las vigentes; la conocida se registra»<br>**[prevista]** `surveys/surveys.integration.spec.ts` · «un aprendiz sin consentimiento vigente no responde encuestas identificadas» | `rebanada-2-detalle-con-aprendiz.png` | PARCIAL | D1b (2026-10-31): para notificar se exige consentimiento **vigente**, sin excepciones (`common/consent.ts`), en `resolveSegmentLearners`, en `enqueue` y al despachar; revocar (sin otro vigente) o retirar cancela en la misma transacción los avisos que aún no salieron; menor de edad solo con representante legal (nombre, documento y referencia de evidencia); versión del aviso validada contra la lista conocida (SEG-07). Falta: un aprendiz sin consentimiento aún responde encuestas identificadas (CU-28) y sigue como participante de los eventos de M1 (cupo y QR: decisión del área antes de activar M1); la política de tratamiento y el aviso de privacidad son de jurídica. |

### 2.3 M1 Servicio de alimentación (opcional)

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-12 | Crear evento de refrigerio | CU-10 | HU-10.1–3 | `events/events.integration.spec.ts`<br>· «crea y publica el evento: cupos calculados y convocados generados»<br>`pages/EventsPage.test.tsx` (web)<br>· «lista los eventos con su estado y resumen de participantes» | `rebanada-3-eventos.png`<br>`rebanada-3-evento-detalle.png` | OK | UI: EventsPage y EventDetailPage. |
| RF-13 | Calcular cupos por reglas | CU-10 | HU-11.1–3 | `events/events.integration.spec.ts`<br>· «crea y publica el evento: cupos calculados y convocados generados» | `rebanada-3-evento-detalle.png` | OK | Regla vigente: `una-racion-por-aprendiz-activo`; las reglas exactas siguen por confirmar con el área. |
| RF-14 | Convocar aprendices al evento | CU-11 | HU-12.1–3 | `events/events.integration.spec.ts`<br>· «crea y publica el evento: cupos calculados y convocados generados»<br>`notifications/notifications.integration.spec.ts`<br>· «publicar encola la convocatoria en el outbox (una notificación por aprendiz con correo)»<br>`notifications/notifications.recipients.integration.spec.ts`<br>· «los cuatro productores escriben la cuenta del aprendiz (respaldo por correo) y la de la persona convocada» | `rebanada-3-evento-detalle.png` | PARCIAL | D1b: la convocatoria ya lleva la cuenta del aprendiz (preferencias y silencio, RF-24) y `enqueue` descarta el aviso de quien no tiene consentimiento vigente (RF-11). Sigue PARCIAL por SEG-08 y porque el aprendiz sin consentimiento sigue como participante (cupo y QR). |
| RF-15 | Confirmar o rechazar asistencia (RSVP) | CU-12 | HU-13.1–5 | `events/events.integration.spec.ts` · «confirmación pública por token: acepta, rechaza token inválido y respeta el plazo», «entregas: QR confirmada…» (SEG-08: no pisa `entregado`); `events/public-confirmation.modules.integration.spec.ts` | — | OK | SEG-08: la confirmación pública puede pisar el estado «entregado». Ventana de confirmación por definir. |
| RF-16 | Ajustar cupos manualmente | CU-13 | HU-14.1–3 | `events/events.integration.spec.ts`<br>· «ajuste de cupos, consolidado de cafetería y cierre con desperdicio» | `rebanada-3-evento-detalle.png` | OK | UI: EventDetailPage. |
| RF-17 | Registrar entrega con QR | CU-14 | HU-15.1–4 | `events/events.integration.spec.ts` · «entregas: QR confirmada, idempotencia offline, duplicados y excepción con motivo»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | SEG-08: `deliveries` no es único por participante en la base de datos. Sin cola offline en el cliente (RNF-02 no implementado). El umbral de 5 segundos no tiene prueba. UI: DeliveryPage. |
| RF-18 | Registrar entrega manual (excepción) | CU-14 | HU-16.1–3 | `events/events.integration.spec.ts` · «entregas: QR confirmada, idempotencia offline, duplicados y excepción con motivo» | — | OK | Depende de la unicidad de RF-17 (SEG-08). |
| RF-19 | Generar consolidado diario para cafetería | CU-15 | HU-17.1–3 | `events/events.integration.spec.ts`<br>· «ajuste de cupos, consolidado de cafetería y cierre con desperdicio» | `rebanada-3-evento-detalle.png` | OK | UI: bloque «Cafetería» de EventDetailPage. |
| RF-20 | Cerrar evento de refrigerio | CU-16 | HU-18.1–3 | `events/events.integration.spec.ts`<br>· «ajuste de cupos, consolidado de cafetería y cierre con desperdicio» | `rebanada-3-evento-detalle.png` | OK | Cierre con planificados, entregados, no reclamados y desperdicio. |
| RF-21 | Consultar historial de entregas por aprendiz | CU-17 | HU-19.1–3 | `events/events.integration.spec.ts`<br>· «historial del aprendiz, roles y aislamiento fail-closed» | — | OK | Sin captura de evidencia. |
| RF-27 | Programar recordatorios de eventos | CU-22 | HU-25.1–4 | `events/events-reminder.integration.spec.ts` · «encola el recordatorio una sola vez para los convocados» | — | OK | Planificador `EventsReminderScheduler`, `reminderAt`/`reminderSentAt`, compuerta M1 y encolado idempotente. |
| RF-40 | Generar planilla de entrega exportable | CU-34 | HU-37.1–4 | `reports/reports.event-planilla.integration.spec.ts` · «exporta la planilla en xlsx», «exporta la planilla en pdf», «no permite exportar un evento de otro centro» | — | OK | Endpoint `GET /api/reports/events/:id/export?format=xlsx|pdf`, compuerta M1 y aislamiento por centro. Falta botón en la UI. |

### 2.4 M2 Notificaciones

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-22 | Enviar notificaciones multicanal con fallback | CU-18 | HU-20.1–3 | `notifications/notifications.integration.spec.ts` · «el relay publica a la cola y el worker entrega por la cascada (acuse sent por correo)»; `notifications/notifications.recipients.integration.spec.ts` · «una lista de canales vacía se rechaza» y cascada con canal caído | — | OK | Cascada push → WhatsApp → correo: WhatsApp y push lanzan error (`notifications/adapters.ts`). Sin UI. |
| RF-23 | Gestionar plantillas de mensajes | CU-19 | HU-21.1–3 | `notifications/notifications.integration.spec.ts`<br>· «plantillas versionadas: al actualizar sube la versión y los envíos la registran» | `rebanada-4-plantillas.png` | OK | UI: TemplatesPage. |
| RF-24 | Configurar preferencias de notificación | CU-20 | HU-22.1–3 | `notifications/notifications.recipients.integration.spec.ts`<br>· «los cuatro productores escriben la cuenta del aprendiz (respaldo por correo) y la de la persona convocada»<br>· «(a) si la persona deshabilitó el correo y no hay otro canal posible, termina skipped (preferencias) y no se le escribe»<br>· «(a) un canal deshabilitado nunca se usa, aunque haya destino: la cascada salta al siguiente habilitado»<br>· «(b) el horario silencioso difiere el aviso no crítico y lo entrega al terminar»<br>· «ignora el horario silencioso, sale de inmediato y la excepción queda registrada con su motivo»<br>`notifications/notifications.integration.spec.ts`<br>· «el horario silencioso aplaza la entrega y no la pierde»<br>`pages/PreferencesPage.test.tsx` (web)<br>· «carga las preferencias y permite guardar cambios» | `rebanada-4-preferencias.png` | OK | D1b (2026-10-31): `enqueue` resuelve la cuenta de cada destinatario (vínculo `learners.user_id` o correo normalizado del mismo centro), así que publicaciones, encuestas, reuniones y convocatorias aplican canales y silencio; sin canal habilitado con destino el aviso termina `skipped` (`preferencias`). Crítico = cancelación de una reunión que empieza en las próximas 24 h (RN-05 por confirmar con el área): ignora el silencio, no los canales, y queda registrado. La API rechaza una lista de canales vacía (400). UI: PreferencesPage. |
| RF-25 | Aplicar límites anti-spam (rate-limit) | CU-20 | HU-23.1–3 | `notifications/notifications.dispatch.integration.spec.ts` · «el límite por hora difiere los avisos que sobran y los envía cuando la ventana se libera» | — | OK | Límite fijo de 10 envíos por hora por correo. Sin prueba y sin UI. |
| RF-26 | Registrar acuses de entrega y reintentos | CU-21 | HU-24.1–3 | `notifications/notifications.integration.spec.ts`<br>· «el relay publica a la cola y el worker entrega por la cascada (acuse sent por correo)»<br>**[prevista]** `notifications/notifications.integration.spec.ts` · «los estados entregado y leído se registran y los fallos reintentan con retroceso» | `rebanada-4-acuses.png` | PARCIAL | Solo pendiente, sent y failed; la consulta existe solo por evento (M1). |

### 2.5 M10 Contactos de emergencia

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-28 | Registrar contactos de emergencia | CU-23 | HU-26.1–3 | `directory/emergency-contacts.integration.spec.ts`<br>· «sin consentimiento vigente no se registran contactos»<br>· «con consentimiento se registra y el detalle auditado no expone datos sensibles» | `rebanada-5-contactos-inicial.png`<br>`rebanada-5-contactos.png` | OK | UI: panel en GroupDetailPage. |
| RF-29 | Consultar contactos de emergencia con acceso restringido | CU-24 | HU-27.1–3 | `directory/emergency-contacts.integration.spec.ts`<br>· «cada lectura queda auditada y los roles no autorizados no acceden» | `rebanada-5-contactos.png` | OK | La lectura se audita después de leer, no de forma atómica (SEG-09; RNF-14). |

### 2.6 M6 Noticias y campañas

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-30 | Publicar noticias y avisos segmentados | CU-25 | HU-28.1 | `publications/publications.integration.spec.ts` · «prepara borrador, publicación general y publicaciones por ficha, jornada y programa», «quien no gestiona no recibe borradores, totales ni datos internos» | — | OK | `GET /publications` devuelve borradores a cualquier rol (SEG-16). UI: PublicationsPage ofrece un solo segmento. |
| RF-31 | Programar campañas | CU-25 | HU-28.2–3 | `publications/publications.scheduler.integration.spec.ts` · «publica una campaña cuando vence su hora y no la duplica» | — | OK | `scheduledAt`, estado `programada` y `PublicationsScheduler`; publicación idempotente. |
| RF-32 | Consultar analítica básica de campañas | CU-26 | HU-29.1–3 | `publications/publications.integration.spec.ts`<br>· «analítica agregada por día (vistas, lecturas y clics sin identidad)» | `rebanada-6-noticias.png` | OK | UI: PublicationsPage (solo totales). |

### 2.7 M7 Encuestas

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-33 | Crear encuestas | CU-27 | HU-30.1–3 | `surveys/surveys.integration.spec.ts`<br>· «crea la encuesta en borrador con preguntas, la edita y la lista (RF-33)»<br>· «no publica sin preguntas (FA-1) y al publicar congela la estructura (RF-33)»<br>`pages/SurveysPage.test.tsx` (web)<br>· «lista las encuestas con estado, anonimato y totales» | `rebanada-7-gestion.png` | OK | UI: SurveysPage (no edita borradores). |
| RF-34 | Aplicar encuestas con anonimato por diseño | CU-28 | HU-31.1–3 | `surveys/surveys.integration.spec.ts`<br>· «registra la respuesta anónima sin identificador, impide repetir y no publica resultados antes de cerrar (RF-34/35, SEG-06)»<br>· «fusiona los segmentos bajo el umbral para que la resta no revele una ficha (SEG-06) y neutraliza fórmulas en el CSV (SEG-17)»<br>`pages/SurveyAnswerPage.test.tsx` (web) | `rebanada-7-responder.png`<br>`rebanada-7-envio.png` | OK | SEG-06 corregido 2026-11-02: participación única sin vínculo, solo fecha, resultados tras cierre con k ≥ 5 y fusión de segmentos. |
| RF-35 | Consolidar resultados de encuestas | CU-29 | HU-32.1–3 | `surveys/surveys.integration.spec.ts`<br>· «fusiona los segmentos bajo el umbral para que la resta no revele una ficha (SEG-06) y neutraliza fórmulas en el CSV (SEG-17)»<br>`pages/SurveysPage.test.tsx` (web)<br>· cierre, resultados suprimidos y segmento «Otros» | `rebanada-7-resultados.png`<br>`rebanada-7-resultados.csv` | OK | SEG-06 y SEG-17 corregidos 2026-11-02: solo se publican agregados de encuestas cerradas con k ≥ 5; CSV neutraliza fórmulas. |

### 2.8 M8 Reuniones y agenda

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-36 | Agendar reuniones | CU-30 | HU-33.1–3 | `meetings/meetings.integration.spec.ts`<br>· «agenda la reunión, valida convocados y notifica (CU-30)»<br>· «advierte conflicto de horario del organizador (FA-2 CU-30)»<br>· «editar notifica y reinicia los RSVP al cambiar la fecha (FA-1 CU-30)»<br>· «cancelar deshabilita el RSVP (FA-2 CU-31)»<br>`pages/MeetingsPage.test.tsx` (web)<br>· «lista las reuniones con su estado y resumen de convocados» | `rebanada-8-gestion.png` | OK | UI: MeetingsPage y MeetingDetailPage. |
| RF-37 | Gestionar confirmaciones de reunión (RSVP) | CU-31 | HU-34.1–3 | `meetings/meetings.integration.spec.ts`<br>· «el convocado ve su invitación y responde RSVP (CU-31)»<br>`pages/InvitedMeetingsPage.test.tsx` (web)<br>· «confirma la asistencia y refresca el estado» | `rebanada-8-invitacion.png`<br>`rebanada-8-confirmacion.png` | OK | UI: InvitedMeetingsPage. |
| RF-38 | Enviar recordatorios de reunión | CU-32 | HU-35.1–3 | `meetings/meetings.integration.spec.ts`<br>· «envía recordatorios solo a los no confirmados, una vez (CU-32)» | `rebanada-8-detalle.png` | OK | Planificador de 30 s con reclamo atómico (SKIP LOCKED). |
| RF-39 | Registrar acta de reunión | CU-33 | HU-36.1–3 | `meetings/meetings.integration.spec.ts`<br>· «registra el acta con compromisos versionados (CU-33)» | `rebanada-8-acta.png`<br>`rebanada-8-acta-cumplida.png` | OK | UI: MeetingDetailPage. |

### 2.9 M5 Informes

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-41 | Generar informe consolidado periódico | CU-35 | HU-38.1–3 | `reports/reports.integration.spec.ts` · «la coordinación ve el consolidado de su centro», «exporta el consolidado en CSV» y «compara el periodo con el anterior y exporta XLSX/PDF» y «envía el informe programado por el hub» | — | OK | Tablero, CSV/XLSX/PDF, comparación y envío programado implementados. |
| RF-42 | Consultar tablero de indicadores | CU-36 | HU-39.1–3 | `reports/reports.integration.spec.ts` · «el tablero está aislado por centro y no acepta un centerId del cliente»; `pages/ReportsPage.test.tsx` (web) | — | OK | Tablero por centro, tarjetas y exportación; roles de gestión. |

### 2.10 M11 IA Local

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-43 | Consultar la normativa y los manuales del área | CU-37 | HU-40.1–3 | `local-ai/local-ai.integration.spec.ts` · «indexa un documento, lista la base y responde con cita del fragmento»; `local-ai/local-ai.real-rag.integration.spec.ts` (sidecar + Ollama real) | — | OK | RAG híbrido con citas, negativas y NO ENCONTRADO; prueba real ejecutada con `qwen3.5:2b`. |
| RF-44 | Clasificar mensajes por tema y tono | CU-38 | HU-41.1–4 | `local-ai/local-ai.integration.spec.ts` · «clasifica y audita sin devolver el texto»; `apps/ai/tests/test_rag_api.py` · «classify valida tema y tono» | — | OK | Clasificación local con JSON validado y auditoría sin guardar el mensaje. |
| RF-45 | Ejecutar la inferencia en la infraestructura del área | CU-37, CU-38 | HU-40.3<br>HU-41.4 | `local-ai/local-ai.real-rag.integration.spec.ts` · API Nest → sidecar → pgvector → Ollama local; `apps/ai/tests/test_local_only.py` · host loopback por defecto | — | OK | Inferencia local verificada; falta la prueba de red aislada del despliegue (ADR-0020). |
| RF-46 | Indexar la base documental local | CU-39, CU-40 | HU-42.1–3<br>HU-43.1–3 | `local-ai/local-ai.integration.spec.ts` · «indexa un documento, lista la base…» y «rechaza un documento con correo o teléfono evidente»; `apps/ai/tests/test_rag_api.py` · extracción TXT/MD/HTML/PDF/DOCX | — | OK | Indexación, fragmentos, vectores, versión y fecha; detector mínimo de correos/teléfonos/documentos y revisión humana pendiente de política. |

### 2.11 M3 Control de equipos portátiles (opcional)

| RF | Requisito | CU | HU · CA | Prueba (spec · «it») | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|---|---|
| RF-49 | Registrar el ingreso de un equipo portátil en modo kiosco | CU-46 | HU-49.1–5 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Núcleo de inventario/préstamos implementado (migración 0032, API y UI); kiosco/ingreso por serial pendiente. |
| RF-50 | Registrar la salida de un equipo portátil | CU-47 | HU-50.1–4 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Núcleo de inventario/préstamos implementado; el flujo específico de portería sigue pendiente. |
| RF-51 | Identificar al propietario y al equipo por su serial | CU-48 | HU-51.1–5 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Hipótesis: diagnóstico de portería pendiente. |
| RF-52 | Registrar visitantes | CU-49 | HU-52.1–5 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Hipótesis: diagnóstico de portería pendiente; la retención de datos está por definir. |
| RF-53 | Consultar el historial de ingresos y salidas | CU-50 | HU-53.1–5 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Hipótesis: diagnóstico de portería pendiente. Incluye prueba de aislamiento entre dos centros (RNF-13). |
| RF-54 | Generar reportes de portería | CU-51 | HU-54.1–4 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Hipótesis: diagnóstico de portería pendiente. |
| RF-55 | Operar la portería sin conexión y sincronizar sin duplicados | CU-52 | HU-55.1–5 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Hipótesis: diagnóstico de portería pendiente. Depende de la capa PWA offline (RNF-02, ADR-0008). |
| RF-56 | Auditar las operaciones de portería | CU-04 | HU-57.1–3 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Hipótesis: diagnóstico de portería pendiente. |
| RF-57 | Gestionar el acceso del rol Vigilante / Portería con TOTP | CU-53 | HU-56.1–6 | `equipment/equipment.integration.spec.ts` · «registra ingreso por serial, evita duplicados, cierra con anomalía y exporta», «cambia el propietario con motivo», «con el módulo apagado responde MODULE_DISABLED»; `apps/web/scripts/kiosk-offline-e2e.mjs` | — | OK | Hipótesis: diagnóstico de portería pendiente. |

## 3. Matriz de requisitos no funcionales (histórica, pendiente de recálculo)

> Los estados de esta sección no se recalcularon en la v0.2; no usarlos como tablero actual.

La columna «Prueba» incluye las mediciones que verifican el requisito, no solo pruebas automáticas.

| RNF | Requisito | Prueba o medición asociada | Evidencia | Estado | Brechas y notas |
|---|---|---|---|---|---|
| RNF-01 | Usabilidad para baja alfabetización digital | **[prevista]** Sesión de usabilidad con 3 a 5 aprendices: tareas clave sin ayuda, tiempo por tarea y escala SUS (criterio propuesto: 80% y SUS ≥ 70) | — | FALTA | Sin SUS. |
| RNF-02 | Operación con conectividad intermitente (offline-first) | **[prevista]** E2E (Playwright) en modo sin conexión: los registros creados sin red se sincronizan sin pérdida ni duplicados (100%) | — | FALTA | No implementado: la web no tiene service worker ni cola local. |
| RNF-03 | Cumplimiento de la Ley 1581 de 2012 | `directory/emergency-contacts.integration.spec.ts`<br>· «sin consentimiento vigente no se registran contactos»<br>· «cada lectura queda auditada y los roles no autorizados no acceden»<br>`directory/consent-lifecycle.integration.spec.ts`<br>· «al revocar, la lectura responde 409 con un mensaje claro y los datos se conservan; con un consentimiento nuevo se vuelven a leer»<br>· «enqueue descarta por sí mismo a los aprendices sin consentimiento (convocatorias de M1, personas convocadas, productores futuros)»<br>· «carrera encolar/revocar: si la revocación no alcanzó un aviso, el despachador lo cancela al despacharlo»<br>**[prevista]** Auditoría de datos: 100% de los datos personales con consentimiento vigente y 100% de los accesos a datos sensibles auditados, en M9, M2, M6, M7, M8 y los módulos opcionales | `rebanada-5-contactos.png` | PARCIAL | Cumplida en M10 y, desde D1b (2026-10-31), en todos los envíos de M2 (M6, M7, M8 y M1): sin consentimiento vigente no hay aviso, la revocación cancela lo pendiente y bloquea la lectura de contactos (409, sin borrar). Pendiente de jurídica: política de tratamiento y aviso de privacidad, retención y borrado al retiro (R-02), inscripción en el RNBD y transferencias (ADR-0020). Falta la medición del 100 %. |
| RNF-04 | Accesibilidad WCAG 2.1 AA | **[prevista]** Auditoría con axe y Lighthouse de los flujos clave, más revisión manual (contraste 4.5:1 y teclado) | — | PARCIAL | Parcial y sin medición. |
| RNF-05 | Rendimiento y disponibilidad | **[prevista]** Prueba de carga con el volumen de la línea base: P95 de lectura menor a 300 ms y disponibilidad mayor o igual a 99% en horario operativo | — | FALTA | Sin verificación. |
| RNF-06 | Residencia y tratamiento de datos en infraestructura controlada | **[prevista]** Prueba de red aislada de la IA Local (ADR-0020) y revisión de configuración y de terceros: cero transferencias sin base jurídica | — | FALTA | Sin verificación; M11 no existe. |
| RNF-07 | Aislamiento multi-tenant | `directory/directory.integration.spec.ts`<br>· «RLS: el centro B no ve ni toca los datos del centro A (y viceversa)»<br>`directory/emergency-contacts.integration.spec.ts`<br>· «actualización y eliminación con auditoría, y fail-closed sin contexto»<br>`notifications/notifications.integration.spec.ts`<br>· «fail-closed: sin contexto de centro no se ven notificaciones»<br>`events/events.integration.spec.ts`<br>· «historial del aprendiz, roles y aislamiento fail-closed»<br>**[prevista]** Prueba de cruce entre dos centros en M10, M2, M6, M7, M8, M4, M5, M11 y M1 (ver RNF-13) | — | PARCIAL | Solo M9 prueba el cruce con dos centros (`directory.integration.spec.ts`, línea 307). M10, M2 y M1 solo tienen pruebas fail-closed (sin contexto de centro no se devuelven filas). M7, M8, M4, M5 y M11 no tienen prueba de aislamiento. SEG-15: `users`, `centers` y `audit_log` no tienen RLS (alto con el alcance regional). |
| RNF-08 | Seguridad del acceso administrativo | `auth/totp.integration.spec.ts`<br>· «sin TOTP configurado el rol administrativo no puede operar (403)»<br>· «con TOTP activo: sin código 401, código inválido 401, código correcto opera»<br>`auth/auth.integration.spec.ts`<br>· «bloquea la cuenta tras 5 intentos fallidos» | `rebanada-1-totp-login.png` | OK | Verificado. |
| RNF-09 | Respeto de preferencias y horario silencioso | `notifications/notifications.recipients.integration.spec.ts`<br>· «(a) si la persona deshabilitó el correo y no hay otro canal posible, termina skipped (preferencias) y no se le escribe»<br>· «(b) el horario silencioso difiere el aviso no crítico y lo entrega al terminar»<br>· «NO ignora las preferencias de canal: con el correo deshabilitado termina skipped (preferencias)»<br>· «ignora el horario silencioso, sale de inmediato y la excepción queda registrada con su motivo»<br>`notifications/notifications.integration.spec.ts`<br>· «el horario silencioso aplaza la entrega y no la pierde» | `rebanada-4-preferencias.png` | OK | D1b (2026-10-31): en publicaciones, encuestas y reuniones (productor real → outbox → despacho, con reloj controlado). Toda excepción queda en `notifications.status_reason` (`critico_ignora_silencio`), de donde sale la métrica; en producción aún no se mide. |
| RNF-10 | Trazabilidad de notificaciones | `notifications/notifications.integration.spec.ts`<br>· «el relay publica a la cola y el worker entrega por la cascada (acuse sent por correo)»<br>**[prevista]** `notifications/notifications.integration.spec.ts` · «cada notificación registra su estado final y los fallos reintentan con retroceso progresivo» | `rebanada-4-acuses.png` | PARCIAL | Solo pendiente, sent y failed; faltan delivered y read, y las consultas de la IA Local. |
| RNF-11 | Observabilidad | **[prevista]** Verificación de logs estructurados en los componentes críticos y una alerta operativa probada por componente | — | FALTA | No implementado (`console.*`). |
| RNF-12 | Compatibilidad PWA | **[prevista]** Auditoría de instalabilidad (Lighthouse) y pruebas en las dos últimas versiones de Chrome, Edge, Firefox y Safari | — | FALTA | No implementado. |
| RNF-13 | Modularidad y aislamiento regional | **[prevista]** `architecture.spec.ts` · «ningún controlador de un módulo opcional queda sin @ModuleGate»<br>**[prevista]** Por cada módulo opcional · «responde 403 MODULE_DISABLED con el módulo inactivo (404 en los públicos) y funciona con el módulo activo»<br>**[prevista]** Por cada módulo con datos por centro · «el centro B no ve ni modifica los datos del A; desactivar el módulo en A no afecta a B»<br>**[prevista]** `modules/modules.integration.spec.ts` · «el cambio de estado se refleja en 30 s o menos» | — | FALTA | Línea base: aislamiento entre dos centros probado solo en M9; ninguna prueba de MODULE_DISABLED (el registro de módulos no está implementado). SEG-15 (`users`, `centers` y `audit_log` sin RLS) se reevalúa como alto con el alcance regional. |
| RNF-14 | Seguridad operativa | `config/env.validation.spec.ts`<br>`config/secret-quality.spec.ts`<br>`db/provision.spec.ts`<br>`db/seed.spec.ts`<br>**[prevista]** Límites de intentos de TOTP y de renovación de sesión (429 o bloqueo)<br>**[prevista]** Verificación automática de las cabeceras de seguridad (CSP, HSTS, X-Content-Type-Options, Referrer-Policy, frames)<br>**[prevista]** Prueba con fallo inyectado de la auditoría: ninguna lectura sensible se entrega sin su registro<br>**[prevista]** `pnpm audit --prod` sin hallazgos altos ni críticos en la integración continua | — | FALTA | Parcialmente en curso en el árbol de trabajo (validación de configuración, aprovisionamiento, semilla y Dependabot), sin confirmar en git; pasa a PARCIAL al confirmarse. La lectura de contactos se audita después de leer (RF-29, SEG-09). Hallazgos de referencia: SEG-01 a SEG-04, SEG-09 a SEG-11 y SEG-13. |

## 4. Verificación de consistencia

Comprobaciones realizadas el 2026-10-30 sobre los archivos de esta carpeta (conteo de encabezados y cruce de identificadores entre ERS, casos de uso e historias) y sobre los archivos de pruebas y de evidencia citados.

| # | Regla | Resultado | Veredicto |
|---|---|---|---|
| 1 | Todo RF del ERS aparece una sola vez en esta matriz | 57 de 57 | Cumple |
| 2 | Todo RF tiene al menos un CU, y el par RF ↔ CU está declarado en ambos documentos | 57 de 57 | Cumple |
| 3 | Todo CU tiene al menos un RF y una HU, y los pares CU ↔ HU están declarados en ambos documentos | 53 de 53 | Cumple |
| 4 | Todo RF tiene al menos una HU con criterios de aceptación Gherkin (cada HU tiene al menos 3) | 57 de 57 | Cumple |
| 5 | **Ningún RF sin prueba asociada** (existente o prevista) | 57 de 57: 53 OK, 4 PARCIAL, 0 FALTA | Cumple |
| 6 | **Ningún RNF sin prueba o medición asociada** (existente o prevista) | 14 de 14 | Cumple |
| 7 | Cada título `it` citado existe en su archivo de pruebas | Revisado por script el 2026-11-03; las filas con título no encontrado quedaron PARCIAL | Cumple |
| 8 | Cada archivo de evidencia citado existe en `docs/04-construccion/evidencias/` | 29 archivos | Cumple |

Un requisito con prueba solo **prevista** no está verificado: el estado de la columna «Estado» indica si el comportamiento existe. Cerrar un requisito exige crear la prueba prevista y ejecutarla.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-30 | Creación de la matriz de trazabilidad ERS a partir del ERS v0.3, los CU y las HU v0.3 y la auditoría de cobertura del 2026-10-30. Se separa del documento inicial de discovery (`00-matriz-trazabilidad-inicial.md`), que no tenía columna de pruebas. Los RF nuevos (RF-47 a RF-57) arrancan en FALTA; RF-03 queda en PARCIAL por la ampliación de sus criterios |
| 0.2 | 2026-11-03 | Recalculo RF: M3, M5, M11, RF-03, RF-47/48, flujos de eventos y RF-40, RF-27 y RF-31 pasan a OK con sus pruebas reales; quedan 6 PARCIAL. Se normalizan estados y se actualiza el resumen. RNF queda pendiente. |
| 0.1 | 2026-10-31 | Paquete D1b (hallazgos L4 y SEG-07): RF-24 y RNF-09 pasan a OK con pruebas de envío real; RF-11, RF-14 y RNF-03 se actualizan con sus pruebas nuevas y siguen en PARCIAL (encuestas identificadas y participación en M1 sin consentimiento; piezas jurídicas pendientes). Resumen y regla 7 recalculados |