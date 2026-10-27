# ERS — Especificación de Requisitos de Software (Borrador v0.2) — BienestarPro

**Estado:** Borrador v0.2 — derivado de `SPEC.md` v0.3 y de la matriz de trazabilidad inicial. Pendiente de validación con las sesiones de discovery (Fase 0).

**Fecha:** 2026-10-27

**Proyecto:** BienestarPro — plataforma de operación integral de bienestar al aprendiz (Centro de Comercio y Turismo, SENA Regional Quindío, Armenia).

**Documentos fuente:** `SPEC.md` v0.3; `docs/01-requisitos/00-matriz-trazabilidad-inicial.md`; `docs/sennova/01-protocolo-investigacion.md`; alcance vigente fixing en `docs/sennova/ponencia-v2/src/05-alcance-documental-v2.md`.

> **BORRADOR.** Regla de oro del proyecto: todo requisito nace de evidencia (EV) o de un dolor (DOL) respaldado. Los requisitos de este documento se derivan de documentos de proyecto ya existentes (SPEC, brief, matriz inicial) y quedan marcados como "Por confirmar en Fase 0" cuando dependen de las sesiones de campo. Las sesiones de discovery pueden añadir, modificar o eliminar requisitos; los identificadores no se renumeran (regla de la matriz).

> **Nota de alcance (v0.2).** Tras la reunión con el área de Bienestar al Aprendiz (2026-10-27) se ajustó el alcance: se retiraron el módulo de servicio de alimentación (M1) y el módulo de control de equipos (M3), y se incorporó la aplicación de IA Local (M11). El proyecto sigue **en desarrollo** y el piloto de 1–2 fichas **no ha comenzado**. Los requisitos retirados no se borran: quedan congelados al final del documento (§10) con su título original y su motivo.

> **Salvedad sobre la matriz de referencia.** Las skills SENA del entorno (`sena-requirements-builder`, `sena-adso-framework`) validan contra una matriz de 17 módulos / 68 RF / 30 RNF / 66 CU / 69 HU / 6 actores que pertenece al proyecto AgroConnect (otro proyecto ADSO; actores Productor, Comprador). Esa matriz NO aplica a BienestarPro: este proyecto usa sus propios módulos (`SPEC.md` §2), sus propios actores (`SPEC.md` §3) y numeración propia. De las skills se conservan el formato de plantillas, las reglas de naming y las reglas de trazabilidad.

---

## 1. Introducción y propósito

Este documento especifica los requisitos funcionales (RF) y no funcionales (RNF) del piloto de BienestarPro (fase F4), el sistema que integra la operación del área de Bienestar al Aprendiz. El alcance vigente comprende nueve módulos: administración, fichas por jornada, notificaciones multicanal, contactos de emergencia, noticias y campañas, encuestas, reuniones y agenda, informes, y la aplicación de IA Local.

El ERS es la línea base para el diseño (Fase 2), la construcción (Fase 4) y las pruebas. Su trazabilidad se mantiene en `00-matriz-trazabilidad-inicial.md` y se cierra contra casos de uso (CU) e historias de usuario (HU).

## 2. Alcance

### 2.1 Incluido (piloto F4)

| Módulo | Nombre | Contenido en el piloto |
|---|---|---|
| M4 | Administración | Identidad, RBAC multi-centro, auditoría, segundo factor (TOTP) |
| M9 | Fichas por jornada | Directorio maestro: programas, fichas, jornadas, instructores, aprendices y consentimientos |
| M2 | Notificaciones | Hub multicanal (correo, WhatsApp, push), plantillas, preferencias, acuses |
| M10 | Contactos de emergencia | Directorio restringido con auditoría de accesos |
| M6 | Noticias y campañas | Publicación segmentada y analítica básica |
| M7 | Encuestas | Pulso y encuestas con resultados agregados (doble uso: institucional e investigación) |
| M8 | Reuniones y agenda | Programación, RSVP, recordatorios y actas |
| M5 | Informes | Informes consolidados periódicos y tablero de indicadores |
| M11 | IA Local | Consulta de normativa y manuales con citas; clasificación de mensajes por tema y tono; ejecución local e indexación documental |

### 2.2 Excluido (fuera del alcance del proyecto)

- **M3 — control de equipos** (registro de ingreso y salida de equipos del centro): fuera del alcance del proyecto.
- **M1 — servicio de alimentación del área** (convocatoria, confirmación, entrega y cierre de eventos de servicio): fuera del alcance del proyecto.

> **Nota sobre el software de los módulos excluidos.** El retiro es **documental**: el código de M1 y M3 permanece en el repositorio (`apps/api`) porque no se modifica el código en esta fase. La descripción del proyecto en estos documentos refleja el alcance acordado con el área, no el estado del software. Si más adelante se decide retirar también el código, es un cambio aparte con su propio ADR.

## 3. Actores y roles

| Rol | Alcance | Capacidades principales |
|---|---|---|
| Superadmin (TI) | Global | Configuración, centros (tenants), auditoría |
| Coordinación Bienestar | Centro | Fichas, jornadas, publicar, informes, usuarios |
| Auxiliar Bienestar | Centro | Operar jornadas, registrar asistencia, apoyar actividades del área |
| Instructor / Director de ficha | Ficha | Ver su ficha, confirmar, resúmenes |
| Vocero / Subvocero | Ficha | Apoyo operativo del grupo |
| Aprendiz | Propio | Confirmar asistencia, historial y participación en encuestas |
| Responsable de la IA Local | Centro | Cargar la base documental, supervisar el índice y revisar la calidad de las respuestas |

Modelo RBAC + ABAC por ámbito (centro/programa/ficha) con Row-Level Security en PostgreSQL. TOTP obligatorio para los roles de administración.

## 4. Requisitos funcionales

> **Nota de numeración.** La numeración de los requisitos no se renumera: los identificadores retirados dejan huecos (RF-12 a RF-21, RF-27 y RF-40) y los nuevos continúan la numeración (RF-43 a RF-46). Por la misma razón, el espacio de la subsección 4.3 queda reservado para el módulo excluido y no se reutiliza.

### 4.1 M4 Administración

### RF-01: Iniciar sesión en la plataforma
- **Módulo**: M4 Administración
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir que los usuarios se autentiquen con credenciales institucionales y accedan a las funciones según su rol y ámbito (centro, programa, ficha).
- **Criterio de aceptación**: Un usuario con credenciales válidas accede a su panel; con credenciales inválidas recibe un error genérico sin revelar si el usuario existe; tras un número configurable de intentos fallidos la cuenta se bloquea temporalmente.
- **CU asociados**: CU-01
- **Fuente**: SPEC §3 (RBAC); matriz §3 (Fichas y contactos)
- **Estado**: Por confirmar en Fase 0

### RF-02: Gestionar usuarios y roles
- **Módulo**: M4 Administración
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir crear, editar, activar y desactivar usuarios, y asignarles roles con ámbito (centro, programa o ficha).
- **Criterio de aceptación**: Un usuario con rol autorizado asigna un rol a otro usuario y el cambio queda auditado; un usuario sin permiso recibe error de autorización.
- **CU asociados**: CU-02
- **Fuente**: SPEC §3 (RBAC)
- **Estado**: Por confirmar en Fase 0

### RF-03: Administrar centros (multi-tenant)
- **Módulo**: M4 Administración
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir al Superadmin crear y configurar centros (tenants), garantizando el aislamiento de datos entre centros.
- **Criterio de aceptación**: Los datos de un centro no son visibles ni modificables desde otro centro (verificado con pruebas de aislamiento); la creación de un centro queda auditada.
- **CU asociados**: CU-03
- **Fuente**: SPEC §4 (multi-tenant desde el día 1)
- **Estado**: Por confirmar en Fase 0

### RF-04: Consultar auditoría de acciones críticas
- **Módulo**: M4 Administración
- **Prioridad**: Media
- **Descripción**: El sistema debe registrar y permitir consultar las acciones críticas (accesos, cambios de roles, lecturas de datos sensibles y consultas a la base documental local) con usuario, fecha y contexto.
- **Criterio de aceptación**: Toda acción crítica genera un registro consultable por roles autorizados; el registro no puede editarse ni eliminarse desde la aplicación.
- **CU asociados**: CU-04
- **Fuente**: SPEC §3 y §5 (auditoría); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-05: Configurar segundo factor (TOTP)
- **Módulo**: M4 Administración
- **Prioridad**: Alta
- **Descripción**: El sistema debe exigir segundo factor TOTP a los roles de administración, con enrolamiento y verificación.
- **Criterio de aceptación**: Un usuario de administración sin TOTP configurado no puede operar; el enrolamiento y la verificación funcionan con aplicaciones TOTP estándar.
- **CU asociados**: CU-05
- **Fuente**: SPEC §3 (TOTP obligatorio)
- **Estado**: Por confirmar en Fase 0

### 4.2 M9 Fichas por jornada

### RF-06: Gestionar programas de formación
- **Módulo**: M9 Fichas por jornada
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir registrar y mantener los programas de formación del centro.
- **Criterio de aceptación**: Un usuario autorizado crea, edita y desactiva programas; los programas inactivos no aparecen en formularios de fichas nuevas.
- **CU asociados**: CU-06
- **Fuente**: SPEC §2 (M9); matriz §3 (Fichas)
- **Estado**: Por confirmar en Fase 0

### RF-07: Gestionar fichas y jornadas
- **Módulo**: M9 Fichas por jornada
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir registrar fichas con su jornada (mañana, tarde, noche), fechas de inicio y fin, programa y estado.
- **Criterio de aceptación**: Una ficha creada queda asociada a un programa y una jornada; el listado permite filtrar por jornada y programa.
- **CU asociados**: CU-06
- **Fuente**: SPEC §2 (M9); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-08: Gestionar aprendices y su asignación a fichas
- **Módulo**: M9 Fichas por jornada
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir registrar aprendices y asignarlos a una ficha, con estado activo/inactivo.
- **Criterio de aceptación**: Un aprendiz asignado a una ficha aparece en el directorio de esa ficha; al retirarlo, deja de aparecer en los procesos nuevos sin perder su historial.
- **CU asociados**: CU-07
- **Fuente**: SPEC §2 (M9); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-09: Gestionar instructores y directores de ficha
- **Módulo**: M9 Fichas por jornada
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir registrar instructores y asignarlos como directores o instructores de una o varias fichas.
- **Criterio de aceptación**: Un instructor asignado ve únicamente las fichas de su ámbito; la asignación queda auditada.
- **CU asociados**: CU-07
- **Fuente**: SPEC §3 (Instructor / Director de ficha)
- **Estado**: Por confirmar en Fase 0

### RF-10: Consultar el directorio de fichas
- **Módulo**: M9 Fichas por jornada
- **Prioridad**: Media
- **Descripción**: El sistema debe ofrecer un directorio consultable de fichas con sus jornadas, programas, aprendices e instructores, filtrable por jornada y programa.
- **Criterio de aceptación**: La consulta respeta el ámbito del rol (un instructor solo ve sus fichas; coordinación ve todo el centro).
- **CU asociados**: CU-08
- **Fuente**: SPEC §2 (M9); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-11: Gestionar consentimientos de datos personales
- **Módulo**: M9 Fichas por jornada
- **Prioridad**: Alta
- **Descripción**: El sistema debe registrar el consentimiento de tratamiento de datos personales de cada aprendiz (Ley 1581 de 2012), con fecha y versión del aviso de privacidad.
- **Criterio de aceptación**: Un aprendiz sin consentimiento registrado no recibe notificaciones ni aparece en procesos que traten datos personales; el consentimiento es consultable y revocable.
- **CU asociados**: CU-09
- **Fuente**: SPEC §5 (Ley 1581); matriz §4 (RNF-03)
- **Estado**: Por confirmar en Fase 0

### 4.4 M2 Notificaciones

### RF-22: Enviar notificaciones multicanal con fallback
- **Módulo**: M2 Notificaciones
- **Prioridad**: Alta
- **Descripción**: El sistema debe enviar notificaciones por correo, WhatsApp y push web, con fallback en cascada (push, luego WhatsApp, luego correo) según disponibilidad y preferencias.
- **Criterio de aceptación**: Un envío registra el canal efectivo utilizado; si el canal primario falla, el sistema intenta el siguiente según la cascada y registra el resultado de cada intento.
- **CU asociados**: CU-18
- **Fuente**: SPEC §6 (canales y fallback); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-23: Gestionar plantillas de mensajes
- **Módulo**: M2 Notificaciones
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir crear y versionar plantillas de mensajes por tipo de evento y canal, con variables dinámicas (nombre, ficha, fecha, lugar).
- **Criterio de aceptación**: Una plantilla publicada queda versionada; los envíos usan la versión vigente al momento del envío y queda registrada la versión usada.
- **CU asociados**: CU-19
- **Fuente**: SPEC §6 (plantillas versionadas)
- **Estado**: Por confirmar en Fase 0

### RF-24: Configurar preferencias de notificación
- **Módulo**: M2 Notificaciones
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir que cada usuario configure sus canales preferidos y su horario silencioso.
- **Criterio de aceptación**: Los envíos respetan las preferencias y el horario silencioso configurados; los avisos críticos pueden marcarse como excepción con registro del motivo.
- **CU asociados**: CU-20
- **Fuente**: SPEC §6 (preferencias, horario silencioso); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-25: Aplicar límites anti-spam (rate-limit)
- **Módulo**: M2 Notificaciones
- **Prioridad**: Media
- **Descripción**: El sistema debe aplicar límites de envío por usuario y por canal para evitar saturación, agrupando o posponiendo mensajes cuando se exceda el límite.
- **Criterio de aceptación**: Al superar el límite configurado, los mensajes se agrupan o posponen según la política definida y el evento queda registrado; no se pierde ningún aviso crítico.
- **CU asociados**: CU-21
- **Fuente**: SPEC §6 (rate-limit anti-spam)
- **Estado**: Por confirmar en Fase 0

### RF-26: Registrar acuses de entrega y reintentos
- **Módulo**: M2 Notificaciones
- **Prioridad**: Alta
- **Descripción**: El sistema debe registrar el estado de cada notificación (enviado, entregado, leído, fallido) y reintentar los fallidos con retroceso progresivo.
- **Criterio de aceptación**: Cada notificación tiene un estado consultable; los fallos reintentan hasta un máximo configurable y luego quedan marcados como fallidos definitivos.
- **CU asociados**: CU-21
- **Fuente**: SPEC §6 (registro sent/delivered/read/failed)
- **Estado**: Por confirmar en Fase 0

### 4.5 M10 Contactos de emergencia

### RF-28: Registrar contactos de emergencia
- **Módulo**: M10 Contactos de emergencia
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir registrar los contactos de emergencia de cada aprendiz (nombre, parentesco, teléfono) con su consentimiento.
- **Criterio de aceptación**: Un contacto solo se registra con consentimiento vigente del aprendiz; los datos quedan asociados a la ficha del aprendiz.
- **CU asociados**: CU-23
- **Fuente**: SPEC §5 (datos sensibles); matriz §3 (Fichas y contactos)
- **Estado**: Por confirmar en Fase 0

### RF-29: Consultar contactos de emergencia con acceso restringido
- **Módulo**: M10 Contactos de emergencia
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir consultar los contactos de emergencia solo a roles autorizados, registrando cada lectura en la auditoría.
- **Criterio de aceptación**: Un rol no autorizado no puede ver los contactos; cada consulta de un rol autorizado queda auditada con usuario, fecha y aprendiz consultado.
- **CU asociados**: CU-24
- **Fuente**: SPEC §5 (acceso por rol mínimo + auditoría de lecturas)
- **Estado**: Por confirmar en Fase 0

### 4.6 M6 Noticias y campañas

### RF-30: Publicar noticias y avisos segmentados
- **Módulo**: M6 Noticias y campañas
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir publicar noticias y avisos segmentados por centro, programa, ficha o jornada.
- **Criterio de aceptación**: Una publicación llega solo al segmento seleccionado; el autor puede previsualizar el alcance antes de publicar.
- **CU asociados**: CU-25
- **Fuente**: SPEC §2 (M6); matriz §3 (Noticias y campañas)
- **Estado**: Por confirmar en Fase 0

### RF-31: Programar campañas
- **Módulo**: M6 Noticias y campañas
- **Prioridad**: Baja
- **Descripción**: El sistema debe permitir programar la publicación de campañas para una fecha y hora futuras.
- **Criterio de aceptación**: Una campaña programada se publica automáticamente en la fecha y hora definidas; puede cancelarse antes de su publicación.
- **CU asociados**: CU-26
- **Fuente**: SPEC §2 (M6)
- **Estado**: Por confirmar en Fase 0

### RF-32: Consultar analítica básica de campañas
- **Módulo**: M6 Noticias y campañas
- **Prioridad**: Baja
- **Descripción**: El sistema debe mostrar métricas básicas de alcance y lectura de las publicaciones (vistas, lecturas, clics).
- **Criterio de aceptación**: El autor ve las métricas de sus publicaciones agregadas por día; las métricas no exponen datos personales de los lectores.
- **CU asociados**: CU-26
- **Fuente**: SPEC §2 (M6, analítica básica)
- **Estado**: Por confirmar en Fase 0

### 4.7 M7 Encuestas

### RF-33: Crear encuestas
- **Módulo**: M7 Encuestas
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir crear encuestas con preguntas de selección única, selección múltiple y escala, definiendo si son anónimas.
- **Criterio de aceptación**: Una encuesta creada queda en borrador y es editable; al publicarla se congela su estructura y se habilita para aplicación.
- **CU asociados**: CU-27
- **Fuente**: SPEC §2 (M7); matriz §3 (Encuestas)
- **Estado**: Por confirmar en Fase 0

### RF-34: Aplicar encuestas con anonimato por diseño
- **Módulo**: M7 Encuestas
- **Prioridad**: Media
- **Descripción**: El sistema debe aplicar encuestas a segmentos (fichas, jornadas) garantizando el anonimato cuando la encuesta esté marcada como anónima (sin identificador de usuario).
- **Criterio de aceptación**: En modo anónimo, la respuesta no almacena identificador de usuario; el sistema evita mostrar resultados de segmentos con menos de un mínimo de respuestas configurable.
- **CU asociados**: CU-28
- **Fuente**: SPEC §5 (anonimato por diseño); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-35: Consolidar resultados de encuestas
- **Módulo**: M7 Encuestas
- **Prioridad**: Media
- **Descripción**: El sistema debe consolidar los resultados de las encuestas en reportes agregados (doble uso: institucional e investigación).
- **Criterio de aceptación**: Los resultados se muestran agregados por pregunta y segmento; son exportables para el informe de investigación.
- **CU asociados**: CU-29
- **Fuente**: SPEC §2 (M7); matriz §3
- **Estado**: Por confirmar en Fase 0

### 4.8 M8 Reuniones y agenda

### RF-36: Agendar reuniones
- **Módulo**: M8 Reuniones y agenda
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir agendar reuniones con fecha, hora, lugar o enlace, y lista de convocados (personas o fichas).
- **Criterio de aceptación**: Una reunión agendada notifica a los convocados; el organizador puede editarla o cancelarla y los convocados reciben la actualización.
- **CU asociados**: CU-30
- **Fuente**: SPEC §2 (M8); matriz §3 (Reuniones)
- **Estado**: Por confirmar en Fase 0

### RF-37: Gestionar confirmaciones de reunión (RSVP)
- **Módulo**: M8 Reuniones y agenda
- **Prioridad**: Baja
- **Descripción**: El sistema debe permitir que los convocados confirmen o rechacen su asistencia a una reunión.
- **Criterio de aceptación**: El organizador ve el estado de confirmación de cada convocado; los cambios se reflejan en tiempo real.
- **CU asociados**: CU-31
- **Fuente**: SPEC §2 (M8, RSVP)
- **Estado**: Por confirmar en Fase 0

### RF-38: Enviar recordatorios de reunión
- **Módulo**: M8 Reuniones y agenda
- **Prioridad**: Baja
- **Descripción**: El sistema debe enviar recordatorios automáticos de las reuniones a los convocados que no han confirmado.
- **Criterio de aceptación**: El recordatorio se envía en el momento configurado; cada envío queda registrado en el historial de notificaciones.
- **CU asociados**: CU-32
- **Fuente**: SPEC §2 (M8, recordatorios)
- **Estado**: Por confirmar en Fase 0

### RF-39: Registrar acta de reunión
- **Módulo**: M8 Reuniones y agenda
- **Prioridad**: Baja
- **Descripción**: El sistema debe permitir registrar el acta de una reunión con asistentes, temas y compromisos.
- **Criterio de aceptación**: El acta queda asociada a la reunión y es consultable por los convocados; los compromisos pueden marcarse como cumplidos.
- **CU asociados**: CU-33
- **Fuente**: SPEC §2 (M8); matriz §3 (generar acta)
- **Estado**: Por confirmar en Fase 0

### 4.9 M5 Informes

### RF-41: Generar informe consolidado periódico
- **Módulo**: M5 Informes
- **Prioridad**: Media
- **Descripción**: El sistema debe generar informes consolidados (semanal o mensual) con los datos ya registrados en la plataforma: fichas y jornadas activas, participación de aprendices, publicaciones, encuestas y reuniones.
- **Criterio de aceptación**: El informe se genera sin doble digitación a partir de los datos registrados; es exportable y comparable entre periodos.
- **CU asociados**: CU-35
- **Fuente**: SPEC §2 (M5); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-42: Consultar tablero de indicadores
- **Módulo**: M5 Informes
- **Prioridad**: Media
- **Descripción**: El sistema debe ofrecer un tablero con indicadores operativos del área (participación por jornada, publicaciones, encuestas, reuniones y uso de la IA Local).
- **Criterio de aceptación**: El tablero muestra los indicadores del periodo seleccionado y respeta el ámbito del rol; los datos coinciden con los reportes exportables.
- **CU asociados**: CU-36
- **Fuente**: SPEC §2 (M5, tablero); matriz §3
- **Estado**: Por confirmar en Fase 0

### 4.10 M11 IA Local

### RF-43: Consultar la normativa y los manuales del área
- **Módulo**: M11 IA Local
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir consultar la normativa y los manuales del área mediante la aplicación de IA Local, con respuestas citadas a la fuente (RNF-03 consentimiento y minimización; RNF-10 trazabilidad de la consulta).
- **Criterio de aceptación**: Cada respuesta incluye la referencia del documento y el fragmento de origen; si no hay evidencia suficiente en la base indexada, el sistema lo indica en lugar de responder; cada consulta queda registrada.
- **CU asociados**: CU-37
- **Fuente**: SPEC.md §2 (M11); alcance acordado con el área (2026-10-27)
- **Estado**: Por confirmar en Fase 0

### RF-44: Clasificar mensajes por tema y tono
- **Módulo**: M11 IA Local
- **Prioridad**: Media
- **Descripción**: El sistema debe clasificar cada mensaje entrante por tema y por tono, con un resultado auditable y sin envío de datos a servicios externos (RNF-06 residencia de datos).
- **Criterio de aceptación**: Cada mensaje queda con tema y tono asignado; la clasificación es reproducible, auditable y queda registrada con su entrada y su salida.
- **CU asociados**: CU-38
- **Fuente**: SPEC.md §2 (M11); alcance acordado con el área (2026-10-27)
- **Estado**: Por confirmar en Fase 0

### RF-45: Ejecutar la inferencia en la infraestructura del área
- **Módulo**: M11 IA Local
- **Prioridad**: Alta
- **Descripción**: El sistema debe ejecutar la inferencia de la IA Local en la infraestructura del área, sin que los datos de la consulta salgan de ella (RNF-06 residencia de datos; RNF-11 observabilidad).
- **Criterio de aceptación**: La consulta no sale del equipo del área y queda registrada; el sistema no invoca servicios externos de IA para atenderla.
- **CU asociados**: CU-39
- **Fuente**: SPEC.md §2 (M11); alcance acordado con el área (2026-10-27)
- **Estado**: Por confirmar en Fase 0

### RF-46: Indexar la base documental local
- **Módulo**: M11 IA Local
- **Prioridad**: Alta
- **Descripción**: El sistema debe indexar la base documental local del área (manuales y normativa) en fragmentos y vectores, dentro de la infraestructura del área (RNF-03 minimización; RNF-12 compatibilidad de la PWA con la instalación local).
- **Criterio de aceptación**: Los documentos indexados son los del área y no incluyen datos personales; cada documento indexado queda registrado con su versión y su fecha de indexación.
- **CU asociados**: CU-40
- **Fuente**: SPEC.md §2 (M11); alcance acordado con el área (2026-10-27)
- **Estado**: Por confirmar en Fase 0

## 5. Requisitos no funcionales

### RNF-01: Usabilidad para baja alfabetización digital
- **Categoría**: Usabilidad
- **Descripción**: La interfaz debe ser operable por personas con baja alfabetización digital sin capacitación extensa.
- **Métrica**: Prueba de usabilidad con 3 a 5 aprendices: porcentaje de tareas clave completadas sin ayuda, tiempo por tarea y escala SUS.
- **Criterio de aceptación (propuesto)**: Al menos 80% de los participantes completa las tareas clave sin ayuda y SUS mayor o igual a 70. Umbrales a validar en Fase 0.
- **Fuente**: matriz §4 (RNF-01)

### RNF-02: Operación con conectividad intermitente (offline-first)
- **Categoría**: Disponibilidad
- **Descripción**: Las operaciones críticas que el área ejecuta en campo (registro de jornada, consulta de fichas y confirmación de asistencia) deben funcionar sin conexión y sincronizar al recuperar la red.
- **Métrica**: Prueba en modo offline: registros creados sin conexión y sincronizados al reconectar; pérdida de datos.
- **Criterio de aceptación (propuesto)**: 100% de los registros creados offline se sincronizan sin pérdida ni duplicados al recuperar la conexión.
- **Fuente**: matriz §4 (RNF-02); SPEC §4 (PWA offline-first)

### RNF-03: Cumplimiento de la Ley 1581 de 2012
- **Categoría**: Seguridad
- **Descripción**: El sistema debe cumplir consentimiento, finalidad, minimización y acceso restringido sobre datos personales. Aplica también a la base documental de la IA Local: solo se indexan documentos del área que no contienen datos personales.
- **Métrica**: Auditoría de datos: porcentaje de datos personales con consentimiento registrado; porcentaje de accesos a datos sensibles auditados; revisión del corpus indexado.
- **Criterio de aceptación (propuesto)**: 100% de los datos personales tratados tienen consentimiento vigente y 100% de los accesos a datos sensibles quedan auditados.
- **Fuente**: matriz §4 (RNF-03); SPEC §5

### RNF-04: Accesibilidad WCAG 2.1 AA
- **Categoría**: Usabilidad
- **Descripción**: La interfaz debe cumplir criterios de accesibilidad AA: contraste, tamaño de letra, navegación por teclado y compatibilidad con lector de pantalla en flujos clave.
- **Métrica**: Auditoría con herramientas automáticas y revisión manual de los flujos clave.
- **Criterio de aceptación (propuesto)**: Contraste mínimo 4.5:1 en texto normal; flujos clave navegables por teclado; sin errores críticos de accesibilidad en la auditoría.
- **Fuente**: matriz §4 (RNF-04)

### RNF-05: Rendimiento y disponibilidad
- **Categoría**: Performance
- **Descripción**: El sistema debe responder con tiempos adecuados para la operación en jornada y estar disponible en horario operativo.
- **Métrica**: Latencia P95 de operaciones de lectura y escritura; disponibilidad mensual en horario operativo.
- **Criterio de aceptación (propuesto)**: Latencia P95 menor a 300 ms en operaciones de lectura y disponibilidad mayor o igual a 99% en horario operativo. Valores a confirmar con la medición de línea base.
- **Fuente**: matriz §4 (RNF-05)

### RNF-06: Residencia y tratamiento de datos en infraestructura controlada
- **Categoría**: Seguridad
- **Descripción**: Los datos personales no deben salir de la infraestructura del SENA sin base jurídica ni autorización. La inferencia de la IA Local se ejecuta dentro de la infraestructura del área, sin delegar el procesamiento a servicios externos de IA.
- **Métrica**: Revisión de configuración y de terceros que procesan datos; transferencias no autorizadas detectadas; verificación de que las consultas de la IA Local no salen del equipo del área.
- **Criterio de aceptación (propuesto)**: Cero transferencias de datos personales a terceros sin base jurídica documentada.
- **Fuente**: matriz §4 (RNF-06)

### RNF-07: Aislamiento multi-tenant
- **Categoría**: Seguridad
- **Descripción**: El sistema debe garantizar el aislamiento de datos entre centros mediante Row-Level Security.
- **Métrica**: Pruebas de aislamiento entre centros (intentos de acceso cruzado).
- **Criterio de aceptación (propuesto)**: Cero fugas de datos entre centros en las pruebas de aislamiento.
- **Fuente**: SPEC §4 (multi-tenant, RLS)

### RNF-08: Seguridad del acceso administrativo
- **Categoría**: Seguridad
- **Descripción**: Los roles de administración deben usar segundo factor TOTP obligatorio.
- **Métrica**: Porcentaje de cuentas de administración con TOTP activo; bloqueos por intentos fallidos.
- **Criterio de aceptación (propuesto)**: 100% de las cuentas de administración con TOTP activo; bloqueo temporal tras intentos fallidos configurables.
- **Fuente**: SPEC §3 (TOTP obligatorio)

### RNF-09: Respeto de preferencias y horario silencioso
- **Categoría**: Usabilidad
- **Descripción**: Las notificaciones deben respetar las preferencias de canal y el horario silencioso de cada usuario, salvo avisos críticos marcados como excepción.
- **Métrica**: Porcentaje de envíos que respetan preferencias y horario; excepciones registradas con motivo.
- **Criterio de aceptación (propuesto)**: 100% de los envíos no críticos respetan preferencias y horario silencioso; toda excepción queda registrada.
- **Fuente**: SPEC §6 (preferencias, horario silencioso)

### RNF-10: Trazabilidad de notificaciones
- **Categoría**: Disponibilidad
- **Descripción**: Cada notificación debe tener estado consultable (enviado, entregado, leído, fallido) y política de reintentos. La misma trazabilidad aplica a las consultas hechas a la IA Local: cada consulta queda registrada con su resultado.
- **Métrica**: Porcentaje de notificaciones con estado registrado; reintentos ejecutados y resultado; porcentaje de consultas de la IA Local registradas.
- **Criterio de aceptación (propuesto)**: 100% de las notificaciones registran estado final; los fallos reintentan con retroceso progresivo hasta el máximo configurado.
- **Fuente**: SPEC §6 (sent/delivered/read/failed)

### RNF-11: Observabilidad
- **Categoría**: Disponibilidad
- **Descripción**: El sistema debe emitir logs estructurados, métricas y trazas de los componentes críticos (hub de notificaciones, inferencia local y sincronización offline).
- **Métrica**: Cobertura de logs estructurados en componentes críticos; alertas definidas y probadas.
- **Criterio de aceptación (propuesto)**: Los componentes críticos emiten logs estructurados y al menos una alerta operativa probada por componente.
- **Fuente**: SPEC §7 (observabilidad)

### RNF-12: Compatibilidad PWA
- **Categoría**: Compatibilidad
- **Descripción**: La aplicación debe funcionar en navegadores modernos y ser instalable como PWA en Android, iOS y escritorio.
- **Métrica**: Pruebas en las dos últimas versiones de Chrome, Edge, Firefox y Safari; auditoría de instalabilidad.
- **Criterio de aceptación (propuesto)**: Funciona en las dos últimas versiones de los navegadores objetivo e instala como PWA en Android, iOS y escritorio.
- **Fuente**: SPEC §4 (PWA); matriz §4

## 6. Reglas de negocio

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-05 | El horario silencioso por defecto es configurable; solo los avisos críticos pueden exceptuarlo con registro. | SPEC §6 | Por confirmar en Fase 0 |
| RN-06 | La cascada de notificación es push, luego WhatsApp, luego correo. | SPEC §6 | Por confirmar en Fase 0 |
| RN-07 | Los contactos de emergencia solo son visibles para roles autorizados y toda lectura queda auditada. | SPEC §5 | Por confirmar en Fase 0 |
| RN-08 | Las encuestas anónimas no almacenan identificador de usuario y no muestran segmentos con pocas respuestas. | SPEC §5 | Por confirmar en Fase 0 |
| RN-09 | Todo dato personal se trata solo con consentimiento vigente, con finalidad declarada y trazabilidad de origen y acceso. | SPEC §5 (Ley 1581) | Por confirmar en Fase 0 |
| RN-10 | Los datos de cada centro están aislados entre sí mediante Row-Level Security; ninguna consulta de un centro alcanza datos de otro. | SPEC §4 (RLS) | Por confirmar en Fase 0 |
| RN-11 | Cada aviso se emite solo por los canales que el usuario habilitó y dentro de su horario silencioso; toda excepción queda registrada con su motivo. | SPEC §6 | Por confirmar en Fase 0 |
| RN-12 | El uso de la IA Local es responsable: la respuesta se cita con su fuente, la consulta se registra y la validación final la realiza una persona del área. | SPEC §2 (M11) | Por confirmar en Fase 0 |

> **Nota sobre la numeración.** Las reglas RN-01 a RN-04 se retiraron con los módulos fuera de alcance (§10). Como los identificadores no se renumeran, las reglas vigentes conservan sus números (RN-05 a RN-08) y las cuatro reglas nuevas del alcance vigente continúan la serie en RN-09 a RN-12.

## 7. Exclusiones y trabajo futuro

- **Fuera del alcance del proyecto:** el módulo de servicio de alimentación del área (M1) y el módulo de control de equipos (M3). Sus requisitos quedan congelados en §10 y su software permanece en el repositorio sin formar parte del alcance.
- **Integraciones con sistemas institucionales** (Sofía Plus, Territorium): solo se identifican datos y restricciones en Fase 0; no se integran en el piloto.
- **Pendiente con el área:**
  1. Línea base de indicadores acordada con el área de Bienestar al Aprendiz (comunicación y participación) antes del piloto.
  2. Ejecución del piloto en 1–2 fichas (el piloto aún no ha comenzado).
  3. Capa PWA offline de campo conforme a ADR-0008.
  4. Evaluación de usabilidad (SUS) y comparación pre/post de indicadores del piloto.

## 8. Pendientes para el discovery

1. Alcance documental de la IA Local: qué manuales y normativa del área se indexan y quién responde por el índice (RF-43 a RF-46).
2. Reglas de consentimiento y su aplicación efectiva en fichas, contactos de emergencia y encuestas (RN-09).
3. Volumen real de mensajes y consultas repetitivas (baseline C1 a C4) para calibrar rate-limit.
4. Umbrales de usabilidad y accesibilidad con usuarios reales (RNF-01, RNF-04).
5. Valores de rendimiento y disponibilidad a partir de la línea base (RNF-05).
6. Formato actual del informe y del acta (para que los exportables sean compatibles).
7. Capacidad del equipo disponible en el centro para la inferencia local: memoria, disco y tiempo de respuesta (ADR-0009 sigue pendiente de redacción).
8. Confirmación de canales disponibles y estado del trámite de WhatsApp (SPEC §6).

## 9. Trazabilidad resumida (RF a CU)

| RF | CU | RF | CU |
|---|---|---|---|
| RF-01 | CU-01 | RF-02 | CU-02 |
| RF-03 | CU-03 | RF-04 | CU-04 |
| RF-05 | CU-05 | RF-06 | CU-06 |
| RF-07 | CU-06 | RF-08 | CU-07 |
| RF-09 | CU-07 | RF-10 | CU-08 |
| RF-11 | CU-09 | RF-22 | CU-18 |
| RF-23 | CU-19 | RF-24 | CU-20 |
| RF-25 | CU-21 | RF-26 | CU-21 |
| RF-28 | CU-23 | RF-29 | CU-24 |
| RF-30 | CU-25 | RF-31 | CU-26 |
| RF-32 | CU-26 | RF-33 | CU-27 |
| RF-34 | CU-28 | RF-35 | CU-29 |
| RF-36 | CU-30 | RF-37 | CU-31 |
| RF-38 | CU-32 | RF-39 | CU-33 |
| RF-41 | CU-35 | RF-42 | CU-36 |
| RF-43 | CU-37 | RF-44 | CU-38 |
| RF-45 | CU-39 | RF-46 | CU-40 |

**Totales del borrador:** 34 RF, 12 RNF, 30 CU referenciados (los CU se especifican en `02-casos-de-uso.md`; las HU en `03-historias-usuario.md`).

## 10. Requisitos fuera del alcance (congelados)

Los siguientes requisitos se retiraron del alcance del proyecto (reunión con el área de Bienestar al Aprendiz, 2026-10-27) y se conservan aquí con su título original para no perder la trazabilidad ni el histórico. **No se reimplementan ni se renumeran**; el espacio de sus identificadores queda libre.

| RF retirado | Título original | Motivo del retiro |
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

**Módulos excluidos completos:** M1 (servicio de alimentación del área) y M3 (control de equipos). Los casos de uso y las historias de usuario asociados (CU-10 a CU-17, CU-22, CU-34; HU-10 a HU-19, HU-25, HU-37) quedan congelados en sus respectivos documentos.

## 11. Conteo de requisitos

| Artefacto | Conteo | Nota |
|---|---|---|
| Módulos | 9 | Ocho de gestión + IA Local (M11) |
| Requisitos funcionales (RF) | 34 | RF-01 a RF-11, RF-22 a RF-26, RF-28 a RF-39, RF-41 a RF-46 |
| Casos de uso (CU) | 30 | CU-01 a CU-09, CU-18 a CU-21, CU-23 a CU-33, CU-35 a CU-40 |
| Historias de usuario (HU) | 31 | HU-01 a HU-09, HU-20 a HU-24, HU-26 a HU-36, HU-38 a HU-43 |
| Requisitos no funcionales (RNF) | 12 | RNF-01 a RNF-12 |
| Architecture Decision Records (ADR) | 14 | 18 numerados; 14 redactados (`docs/adr/README.md`) |

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación del borrador a partir de SPEC v0.1 y la matriz inicial |
| 0.2 | 2026-10-27 | Ajuste de alcance tras la reunión con el área de Bienestar al Aprendiz: se retiran el módulo de servicio de alimentación (M1) y el de control de equipos (M3), y se incorpora la aplicación de IA Local (M11) con RF-43 a RF-46, CU-37 a CU-40 y HU-40 a HU-43. Actores sin los roles de servicio de alimentación y control de equipos; RN-01 a RN-04 sustituidas por RN-09 a RN-12; trazabilidad RF↔CU reconstruida; conteos 9 módulos · 34 RF · 30 CU · 31 HU · 12 RNF · 14 ADR |
