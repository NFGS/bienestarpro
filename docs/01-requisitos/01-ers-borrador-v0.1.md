# ERS — Especificación de Requisitos de Software (Borrador v0.3) — BienestarPro

**Estado:** Borrador v0.3 — derivado de `SPEC.md` v0.4, del ADR-0019 (alcance regional y módulos activables) y de la matriz de trazabilidad. Pendiente de validación con las sesiones de discovery (Fase 0) y, para el alcance regional y los módulos opcionales, con el líder del Semillero E-QUID y el área de Bienestar al Aprendiz.

**Fecha:** 2026-10-30

**Proyecto:** BienestarPro — plataforma de operación integral de bienestar al aprendiz para la Regional Quindío del SENA. El Centro de Comercio y Turismo (CCYT, Armenia) es el centro del piloto y el caso de estudio de la investigación.

**Documentos fuente:** `SPEC.md` v0.4; `docs/adr/ADR-0019-alcance-regional-y-modulos-activables.md` (reemplaza parcialmente a `ADR-0018`); `docs/01-requisitos/00-matriz-trazabilidad-inicial.md`; `docs/sennova/01-protocolo-investigacion.md`; alcance documental de la IA Local en `docs/sennova/ponencia-v2/src/05-alcance-documental-v2.md`; hallazgos de seguridad (SEG-xx) en `docs/04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md`.

> **BORRADOR.** Regla de oro del proyecto: todo requisito nace de evidencia (EV) o de un dolor (DOL) respaldado. Los requisitos de este documento se derivan de documentos de proyecto ya existentes (SPEC, brief, matriz inicial) y quedan marcados como "Por confirmar en Fase 0" cuando dependen de las sesiones de campo. Las sesiones de discovery pueden añadir, modificar o eliminar requisitos; los identificadores no se renumeran (regla de la matriz).

> **Nota de alcance (v0.3).** El producto tiene **once módulos** y sirve a **toda la Regional Quindío**: un solo despliegue multi-centro, con los datos de cada centro aislados y los módulos activables por centro (ADR-0019). El **MVP y la evaluación de la investigación cubren nueve** (M4, M9, M2, M10, M6, M7, M8, M5 y M11, los de la ponencia). **M1 Servicio de alimentación** y **M3 Control de equipos portátiles** son módulos **opcionales, posteriores al MVP**: cada centro decide si los activa y ambos nacen inactivos. El CCYT sigue siendo el centro del piloto y del caso de estudio; la investigación no evalúa a los demás centros ni a M1 y M3.
>
> **Historia del alcance.** v0.1 (2026-10-09): M1 en el piloto; M3 y la IA/RAG diferidos. v0.2 (2026-10-27, ADR-0018): tras la reunión con el área de Bienestar al Aprendiz se retiraron del alcance del proyecto M1 y M3, con sus requisitos congelados en §10, y se incorporó M11. v0.3 (2026-10-30, ADR-0019, que reemplaza parcialmente a ADR-0018): el autor amplió el producto a la Regional y devolvió M1 y M3 como módulos opcionales. Por eso **los requisitos de M1 recuperan su identificador y su texto originales** (§4.3), **M3 recibe requisitos nuevos** (§4.11; hasta ahora no tenía ninguno) y **§10 queda sin requisitos retirados vigentes**. Siguen vigentes de ADR-0018: la ponencia muestra nueve módulos, M11 pertenece al MVP y el software de M1 no se borra. El proyecto sigue **en desarrollo** y el piloto de 1–2 fichas del CCYT **no ha comenzado**.

> **Salvedad sobre la matriz de referencia.** Las skills SENA del entorno (`sena-requirements-builder`, `sena-adso-framework`) validan contra una matriz de 17 módulos / 68 RF / 30 RNF / 66 CU / 69 HU / 6 actores que pertenece al proyecto AgroConnect (otro proyecto ADSO; actores Productor, Comprador). Esa matriz NO aplica a BienestarPro: este proyecto usa sus propios módulos (`SPEC.md` §2), sus propios actores (`SPEC.md` §3) y numeración propia. De las skills se conservan el formato de plantillas, las reglas de naming y las reglas de trazabilidad.

---

## 1. Introducción y propósito

Este documento especifica los requisitos funcionales (RF) y no funcionales (RNF) de BienestarPro, el sistema que integra la operación del área de Bienestar al Aprendiz en la Regional Quindío del SENA. El producto comprende once módulos, activables por centro. Nueve forman el MVP y el piloto: administración, fichas por jornada, notificaciones multicanal, contactos de emergencia, noticias y campañas, encuestas, reuniones y agenda, informes, y la aplicación de IA Local. Dos son opcionales y posteriores al MVP: servicio de alimentación y control de equipos portátiles en portería.

El ERS es la línea base para el diseño (Fase 2), la construcción (Fase 4) y las pruebas. Su trazabilidad completa (RF, CU, HU, criterios de aceptación, pruebas, evidencia y estado de implementación) se mantiene en `05-matriz-trazabilidad.md`; el paso del discovery al requisito candidato, en `00-matriz-trazabilidad-inicial.md`. **Las cifras de requisitos de todo el conjunto de documentos se leen solo en §11 de este ERS.**

## 2. Alcance

### 2.1 Incluido en el MVP (nueve módulos; piloto F4)

| Módulo | Nombre | Contenido en el piloto |
|---|---|---|
| M4 | Administración | Identidad, sesiones, RBAC multi-centro, activación de módulos por centro, auditoría, segundo factor (TOTP) |
| M9 | Fichas por jornada | Directorio maestro: programas, fichas, jornadas, instructores, aprendices y consentimientos |
| M2 | Notificaciones | Hub multicanal (correo, WhatsApp, push), plantillas, preferencias, acuses |
| M10 | Contactos de emergencia | Directorio restringido con auditoría de accesos |
| M6 | Noticias y campañas | Publicación segmentada y analítica básica |
| M7 | Encuestas | Pulso y encuestas con resultados agregados (doble uso: institucional e investigación) |
| M8 | Reuniones y agenda | Programación, RSVP, recordatorios y actas |
| M5 | Informes | Informes consolidados periódicos y tablero de indicadores |
| M11 | IA Local | Consulta de normativa y manuales con citas; clasificación de mensajes por tema y tono; ejecución local e indexación documental |

### 2.2 Módulos opcionales, posteriores al MVP

| Módulo | Nombre | Contenido | Clave | Estado por defecto en un centro nuevo | Requiere | Requisitos |
|---|---|---|---|---|---|---|
| M1 | Servicio de alimentación (refrigerios) | Eventos de refrigerio: convocatoria, cupos por reglas, confirmación, entrega con QR, consolidado para cafetería, cierre y planilla | `snacks` | Inactivo | M2, M9 | RF-12 a RF-21, RF-27, RF-40 (§4.3) |
| M3 | Control de equipos portátiles (portería) | Registro de ingreso y salida en modo kiosco, propietarios y equipos (serial), visitantes, historial y reportes, operación sin conexión | `equipment` | Inactivo y no disponible hasta que exista | M9 | RF-49 a RF-57 (§4.11) |

Los módulos opcionales no forman parte del MVP ni de la evaluación de la investigación. Cada centro los activa por separado y solo el Superadmin puede hacerlo (RF-47).

### 2.3 Registro de módulos y activación por centro (ADR-0019)

| ID | Clave | Nombre en la interfaz | Tipo | Estado por defecto en un centro nuevo | Requiere |
|---|---|---|---|---|---|
| M4 | `administration` | Administración | núcleo | siempre activo | — |
| M9 | `directory` | Fichas por jornada | núcleo | siempre activo | M4 |
| M2 | `notifications` | Notificaciones | núcleo | siempre activo | M9 |
| M10 | `emergency_contacts` | Contactos de emergencia | opcional | activo | M9 |
| M6 | `publications` | Noticias y campañas | opcional | activo | M2, M9 |
| M7 | `surveys` | Encuestas | opcional | activo | M2, M9 |
| M8 | `meetings` | Reuniones y agenda | opcional | activo | M2, M9 |
| M5 | `reports` | Informes | opcional | activo | M9 |
| M11 | `local_ai` | IA Local | opcional | activo solo si el despliegue la tiene disponible | M4 |
| M1 | `snacks` | Servicio de alimentación (refrigerios) | opcional | inactivo | M2, M9 |
| M3 | `equipment` | Control de equipos portátiles (portería) | opcional | inactivo y no disponible hasta que exista | M9 |

Las reglas de activación (núcleo, dependencias, conservación de datos, `MODULE_DISABLED`, auditoría) se especifican en RF-47; su verificación, en RNF-13.

### 2.4 Alcance regional

- El producto sirve a la Regional Quindío: un solo despliegue, varios centros de formación, cada uno con sus datos aislados mediante Row-Level Security (RNF-07, RNF-13). El supuesto de trabajo es de tres centros; la lista, sus códigos y sus coordinadores se confirman con la Regional (§8).
- El Superadmin (TI) es regional y Coordinación es por centro. No hay rol de «coordinación regional» ni reportes agregados entre centros en el MVP (pregunta abierta de ADR-0019).
- El piloto y el caso de estudio son del CCYT (1–2 fichas). Los resultados describen al CCYT y no se extrapolan a otros centros sin evidencia propia.

### 2.5 Excluido

- El rol de coordinación regional y los reportes agregados entre centros (fuera del MVP; pregunta abierta).
- Las integraciones con sistemas institucionales (Sofía Plus, Territorium): ver §7.
- La evaluación, en la investigación, de M1, M3 y de los centros distintos del CCYT.

> **Nota sobre el software de M1 y M3.** M1 existe en el repositorio (`apps/api/src/events` y las páginas de eventos y entrega) y se reutiliza como el módulo `snacks`; antes de activarlo en cualquier centro deben corregirse los hallazgos de seguridad abiertos (SEG-08, resumido en ADR-0019 y detallado en `docs/04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md`). M3 nunca se construyó: no hay código y falta el diagnóstico de portería (`docs/00-discovery/04-as-is-refrigerios.md`, §2, sin diligenciar).

## 3. Actores y roles

| Rol | Alcance | Capacidades principales |
|---|---|---|
| Superadmin (TI) | Regional | Configuración, alta de centros, activación de módulos por centro, reinicio del segundo factor, auditoría |
| Coordinación Bienestar | Centro | Fichas, jornadas, publicar, informes, usuarios, base documental de la IA Local; consultar los módulos activos de su centro |
| Auxiliar Bienestar | Centro | Operar jornadas, registrar asistencia, apoyar actividades del área; con M1 activo, operar entregas, ajustar cupos y marcar con QR |
| Instructor / Director de ficha | Ficha | Ver su ficha, confirmar, resúmenes |
| Vocero / Subvocero | Ficha | Apoyo operativo del grupo |
| Aprendiz | Propio | Confirmar asistencia, historial y participación en encuestas; con M1 activo, confirmar o no asistir al refrigerio, QR e historial de entregas |
| Responsable de la IA Local | Centro | Cargar la base documental, supervisar el índice y revisar la calidad de las respuestas |
| Cafetería (opcional, M1) | Centro | Consolidado diario y marca de preparación. Solo en centros con M1 activo |
| Vigilante / Portería (opcional, M3) | Centro | Registro de ingreso y salida de equipos portátiles en modo kiosco, visitantes e historial. Solo en centros con M1 o M3 activo (regla opcional, RN-16) |
| Visitante (entidad de M3) | — | Persona sin cuenta que registra el vigilante; no es un actor del sistema |

Modelo RBAC + ABAC por ámbito (centro/programa/ficha) con Row-Level Security en PostgreSQL. TOTP obligatorio para los roles de administración y, cuando M3 esté activo, para Vigilante / Portería (RF-57). El Superadmin (TI) es regional y Coordinación es por centro; no hay rol de «coordinación regional» en el MVP.

## 4. Requisitos funcionales

> **Nota de numeración.** Los identificadores no se renumeran. RF-01 a RF-46 están completos y son consecutivos: RF-12 a RF-21, RF-27 y RF-40, que la v0.2 tenía congelados, recuperan su identificador y su texto originales en §4.3 (RF-27 y RF-40 se listaban antes bajo M2 y M5, pero su objeto es el evento de refrigerio y pertenecen a M1). Los requisitos nuevos continúan la serie: RF-47 y RF-48 (M4, §4.1) y RF-49 a RF-57 (M3, §4.11).

> **Condición de módulo.** Los requisitos de un módulo opcional (M1, M3 y los opcionales del MVP) solo están disponibles en los centros donde el módulo está activo; en los demás, el servidor responde `MODULE_DISABLED` (RF-47). M4, M9 y M2 son núcleo y siempre están activos.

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
- **Descripción**: El sistema debe permitir al Superadmin (regional) crear y configurar centros (tenants) desde una interfaz propia («Centros») y garantizar el aislamiento de datos entre centros. La activación de módulos por centro se especifica en RF-47.
- **Criterio de aceptación**: Los datos de un centro no son visibles ni modificables desde otro centro (verificado con pruebas de aislamiento entre dos centros); la creación de un centro queda auditada. Ampliación v0.3 (ADR-0019): (a) el Superadmin lista, crea y edita centros desde una interfaz web («Centros»), sin recurrir a la API; (b) cada centro tiene un código corto único (por ejemplo, «CCYT»), visible en la interfaz, que no se repite entre centros; (c) un usuario que no es Superadmin no ve la interfaz de centros y no puede crear ni editar centros.
- **CU asociados**: CU-03
- **Fuente**: SPEC §4 (multi-tenant desde el día 1); ADR-0019 (página «Centros» y código corto)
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

### RF-47: Activar y desactivar módulos por centro
- **Módulo**: M4 Administración
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir al Superadmin activar y desactivar, por centro, los módulos opcionales del producto, de modo que cada centro vea y use solo los módulos que necesita. Cada despliegue fija además qué módulos están disponibles (`MODULES_AVAILABLE`). Los usuarios consultan los módulos activos de su centro y Coordinación ve el estado de su centro.
- **Criterio de aceptación**:
  1. Los módulos núcleo (M4, M9 y M2) no se pueden desactivar; el intento se rechaza con un mensaje en español.
  2. No se activa un módulo si alguna de sus dependencias está inactiva, ni se desactiva uno del que dependan otros módulos activos; el mensaje nombra el módulo que bloquea.
  3. Desactivar no borra datos: se conservan, y reactivar el módulo los restaura.
  4. Con el módulo inactivo (o no disponible en el despliegue), sus endpoints responden `403` con el cuerpo `{ "statusCode": 403, "code": "MODULE_DISABLED", "module": "<clave>", "message": "El módulo «<nombre>» no está activo para tu centro." }`. Los endpoints públicos, que resuelven el centro desde el recurso, responden `404`. Los planificadores omiten los centros con el módulo inactivo, los avisos ya encolados se entregan y los informes omiten las secciones de los módulos inactivos.
  5. El estado efectivo es el guardado para el centro y, si no existe, el valor por defecto del registro, de modo que agregar un módulo nuevo no exige rellenar filas.
  6. Solo el Superadmin cambia el estado; Coordinación solo consulta el de su centro; cualquier otro rol recibe `403`.
  7. Cada cambio queda auditado (`center_module.enabled` o `center_module.disabled`, con el centro, la clave y el usuario).
  8. El cambio se refleja en 30 segundos o menos; dentro del mismo proceso, de inmediato.
  9. La interfaz oculta lo inactivo en el menú y en las rutas; ante `MODULE_DISABLED` recarga el estado y muestra un aviso amable; la interfaz de «Centros» pide confirmación («los datos se conservan») y muestra los mensajes de dependencias.
- **CU asociados**: CU-41, CU-42
- **Fuente**: ADR-0019 (registro de módulos, reglas 1 a 7 y «Cumplimiento / verificación»); SPEC §2 y §4
- **Estado**: Por confirmar en Fase 0: nace de la decisión del autor (ADR-0019), pendiente de validar con el líder del semillero y el área

### RF-48: Gestionar la sesión y el acceso a la cuenta
- **Módulo**: M4 Administración
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir al usuario mantener y cerrar su sesión de forma segura, obligarlo a cambiar la contraseña temporal en su primer ingreso, permitir al Superadmin reiniciar el segundo factor de un usuario que perdió su dispositivo, y limitar los intentos fallidos con bloqueo temporal.
- **Criterio de aceptación**:
  1. Renovar la sesión: mientras el usuario siga activo, el sistema renueva su acceso sin pedirle de nuevo las credenciales. El acceso dura poco (propuesta: 15 minutos) y la renovación usa un token que rota en cada uso y no es legible desde la página (propuesta: cookie `httpOnly`, `Secure` y `SameSite=Strict`); si se presenta un token ya rotado, el sistema revoca la sesión.
  2. Cerrar la sesión: el sistema invalida el token de renovación en el servidor y la sesión no se puede renovar después.
  3. Primer ingreso: un usuario creado con contraseña temporal debe cambiarla antes de usar cualquier otra función; la nueva contraseña cumple la política vigente y difiere de la temporal; al cambiarla se revocan las sesiones anteriores.
  4. Reinicio del segundo factor: solo el Superadmin reinicia el TOTP de un usuario; el sistema revoca las sesiones del usuario, le exige enrolar de nuevo en su próximo ingreso y audita quién reinició el factor, de quién, cuándo y por qué.
  5. Límites y bloqueo: tras un número configurable de intentos fallidos de contraseña o de código TOTP (valor vigente: 5 intentos en 15 minutos, por confirmar) la cuenta se bloquea temporalmente; el mensaje no revela si la cuenta existe y cada bloqueo queda auditado.
- **CU asociados**: CU-01, CU-43, CU-44, CU-45
- **Fuente**: propuesta de sesiones (ADR-0021, aún sin redactar); SPEC §3 (TOTP); RF-01 y RF-05; hallazgos SEG-04 (bloqueo no atómico y TOTP sin contar), SEG-12 (sin cambio de clave ni reinicio de TOTP) y SEG-19 (mensaje que permite enumerar cuentas) de `docs/04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md`
- **Estado**: Propuesta pendiente de confirmación del autor (valores por defecto propuestos al redactar ADR-0021)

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

### 4.3 M1 Servicio de alimentación (opcional, posterior al MVP)

> **Módulo opcional, posterior al MVP.** Requisitos recuperados de la v0.1 del documento (commit `b74e1ef`) con su identificador y su texto originales: la v0.2 los congeló por el ADR-0018, solo conservó sus títulos en una tabla, y el ADR-0019 los devuelve al alcance del producto. El módulo (`snacks`) nace inactivo y se activa por centro (RF-47). Reutiliza el código existente (`apps/api/src/events` y las páginas de eventos y entrega); antes de activarlo en cualquier centro deben corregirse los hallazgos de seguridad abiertos (SEG-08). Respecto del texto original, la v0.3 cambia solo el módulo y el estado de cada requisito y añade las líneas «Adición v0.3» (criterios nuevos que recogen SEG-08 y la activación por centro). RF-27 y RF-40 se listaban bajo M2 y M5; por su objeto, el evento de refrigerio, se agrupan aquí y solo están disponibles con M1 activo.

### RF-12: Crear evento de refrigerio
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir crear un evento de refrigerio con fecha, jornada, fichas convocadas y reglas de cupo.
- **Criterio de aceptación**: Un evento creado queda en estado borrador y es editable; al publicarlo pasa a estado activo y dispara la convocatoria.
- **CU asociados**: CU-10
- **Fuente**: SPEC §2 (M1); matriz §3 (Registro de refrigerios)
- **Estado**: Por confirmar con el área; módulo opcional

### RF-13: Calcular cupos por reglas
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe calcular los cupos del evento según reglas configurables (derecho por jornada y ficha, cupo por aprendiz).
- **Criterio de aceptación**: El cálculo es reproducible: dado el mismo conjunto de reglas y fichas, el sistema produce el mismo consolidado; las reglas aplicadas quedan registradas en el evento.
- **CU asociados**: CU-10
- **Fuente**: SPEC §2 (M1); matriz §3
- **Estado**: Por confirmar con el área; módulo opcional (reglas exactas por validar con el área)

### RF-14: Convocar aprendices al evento
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe convocar a los aprendices de las fichas del evento mediante el hub de notificaciones, con enlace o código para confirmar.
- **Criterio de aceptación**: La convocatoria se envía por los canales disponibles según preferencias; el evento registra cuántos convocados, notificados y confirmados hay en todo momento.
- **CU asociados**: CU-11
- **Fuente**: SPEC §2 (M1, M2); matriz §3 (Notificaciones)
- **Estado**: Por confirmar con el área; módulo opcional

### RF-15: Confirmar o rechazar asistencia (RSVP)
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir que el aprendiz confirme o rechace su asistencia al evento dentro de una ventana de tiempo definida.
- **Criterio de aceptación**: La confirmación actualiza el consolidado del evento en tiempo real; fuera de la ventana, el sistema informa que el plazo venció.
- **CU asociados**: CU-12
- **Fuente**: SPEC §2 (M1); matriz §3
- **Estado**: Por confirmar con el área; módulo opcional (ventana de confirmación por definir)
- **Adición v0.3 (ADR-0019, SEG-08)**: La confirmación pública no modifica a un participante que ya figura como «entregado». El enlace público resuelve el centro desde el evento; si M1 está inactivo en ese centro, responde `404` sin revelar el centro.

### RF-16: Ajustar cupos manualmente
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir que el auxiliar ajuste los cupos de un evento (aumentar o reducir) con motivo obligatorio.
- **Criterio de aceptación**: Todo ajuste queda auditado con usuario, fecha, valor anterior, valor nuevo y motivo; el consolidado se recalcula.
- **CU asociados**: CU-13
- **Fuente**: SPEC §3 (Auxiliar Bienestar); matriz §3
- **Estado**: Por confirmar con el área; módulo opcional

### RF-17: Registrar entrega con QR
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe validar la entrega del refrigerio leyendo el QR del aprendiz y verificando su derecho y estado de confirmación.
- **Criterio de aceptación**: Un QR válido y con derecho registra la entrega en menos de 5 segundos; un QR ya usado o sin derecho muestra el motivo del rechazo; la operación funciona sin conexión y sincroniza al recuperar red.
- **CU asociados**: CU-14
- **Fuente**: SPEC §2 (M1, PWA offline-first); matriz §3
- **Estado**: Por confirmar con el área; módulo opcional
- **Adición v0.3 (ADR-0019, SEG-08)**: Un participante tiene como máximo una entrega por evento; la unicidad se garantiza también en la base de datos, no solo en la aplicación.

### RF-18: Registrar entrega manual (excepción)
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir registrar una entrega sin QR (fallback) buscando al aprendiz por documento o nombre, con motivo obligatorio.
- **Criterio de aceptación**: La entrega manual queda auditada con el motivo; el sistema advierte si el aprendiz ya tiene una entrega registrada en el evento.
- **CU asociados**: CU-14
- **Fuente**: SPEC §2 (M1); matriz §3
- **Estado**: Por confirmar con el área; módulo opcional
- **Adición v0.3 (ADR-0019, SEG-08)**: La advertencia de entrega previa no crea una segunda entrega: rige la unicidad de RF-17.

### RF-19: Generar consolidado diario para cafetería
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe generar el consolidado de cantidades a preparar por jornada y día para la cafetería, y permitir marcar la preparación.
- **Criterio de aceptación**: La cafetería consulta el consolidado del día siguiente con las cantidades por jornada; el consolidado refleja los ajustes y confirmaciones vigentes.
- **CU asociados**: CU-15
- **Fuente**: SPEC §2 (M1); matriz §3 (Cafetería)
- **Estado**: Por confirmar con el área; módulo opcional

### RF-20: Cerrar evento de refrigerio
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe cerrar el evento calculando entregados, no reclamados y desperdicio, y generando el reporte de cierre.
- **Criterio de aceptación**: El cierre produce un reporte con planificados, entregados, no reclamados y porcentaje de desperdicio; el evento cerrado no admite nuevas entregas.
- **CU asociados**: CU-16
- **Fuente**: SPEC §2 (M1); matriz §3; baseline §1 (R3, R4)
- **Estado**: Por confirmar con el área; módulo opcional

### RF-21: Consultar historial de entregas por aprendiz
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir consultar el historial de entregas de un aprendiz (fecha, evento, estado).
- **Criterio de aceptación**: El aprendiz ve su propio historial; los roles autorizados ven el historial de su ámbito; el acceso queda auditado.
- **CU asociados**: CU-17
- **Fuente**: SPEC §2 (M1); matriz §3
- **Estado**: Por confirmar con el área; módulo opcional

### RF-27: Programar recordatorios de eventos
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP); listado en la v0.1 bajo M2 Notificaciones (usa el hub de M2)
- **Prioridad**: Media
- **Descripción**: El sistema debe programar recordatorios automáticos de eventos de refrigerio (por ejemplo, 24 horas y 2 horas antes) para los convocados que no han confirmado.
- **Criterio de aceptación**: Los recordatorios se envían en los momentos configurados solo a quienes no han confirmado; cada envío queda registrado.
- **CU asociados**: CU-22
- **Fuente**: SPEC §2 (M1, M2); matriz §3
- **Estado**: Por confirmar con el área; módulo opcional
- **Adición v0.3 (ADR-0019)**: El planificador omite los centros con M1 inactivo; los avisos ya encolados se entregan y, al reactivar el módulo, los recordatorios vencidos no se duplican.

### RF-40: Generar planilla de entrega exportable
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP); listado en la v0.1 bajo M5 Informes (se exporta como los informes de M5)
- **Prioridad**: Alta
- **Descripción**: El sistema debe generar la planilla de entrega de un evento (convocados, confirmados, entregados) exportable en PDF y Excel.
- **Criterio de aceptación**: La planilla exportada coincide con los datos del evento al momento de la exportación; el formato es legible e imprimible.
- **CU asociados**: CU-34
- **Fuente**: SPEC §2 (M5); matriz §3 (Informes)
- **Estado**: Por confirmar con el área; módulo opcional
- **Adición v0.3 (ADR-0019)**: La planilla solo está disponible con M1 activo en el centro, aunque M5 esté activo; con M1 inactivo el sistema responde `MODULE_DISABLED`.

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
- **CU asociados**: CU-20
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
- **CU asociados**: CU-25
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
- **Criterio de aceptación**: En encuestas anónimas, los resultados solo se publican con la encuesta cerrada y k ≥ 5 respuestas; los segmentos bajo k se fusionan en «Otros» para impedir la reidentificación por resta. Los resultados se muestran agregados por pregunta y segmento y son exportables para el informe de investigación.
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
- **Descripción**: El sistema debe generar informes consolidados (semanal o mensual) con los datos ya registrados en la plataforma: fichas y jornadas activas, participación de aprendices, publicaciones, encuestas y reuniones. Con M1 activo en el centro, el informe incluye también los eventos, las entregas, los no reclamados y el desperdicio; las secciones de los módulos inactivos se omiten (RF-47).
- **Criterio de aceptación**: El informe se genera sin doble digitación a partir de los datos registrados; es exportable y comparable entre periodos.
- **CU asociados**: CU-35
- **Fuente**: SPEC §2 (M5); matriz §3
- **Estado**: Por confirmar en Fase 0

### RF-42: Consultar tablero de indicadores
- **Módulo**: M5 Informes
- **Prioridad**: Media
- **Descripción**: El sistema debe ofrecer un tablero con indicadores operativos del área (participación por jornada, publicaciones, encuestas, reuniones y uso de la IA Local). Con M1 activo, el tablero incluye también entregas, no reclamados y desperdicio; los indicadores de los módulos inactivos se omiten (RF-47).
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
- **CU asociados**: CU-37, CU-38
- **Fuente**: SPEC.md §2 (M11); alcance acordado con el área (2026-10-27)
- **Estado**: Por confirmar en Fase 0

### RF-46: Indexar la base documental local
- **Módulo**: M11 IA Local
- **Prioridad**: Alta
- **Descripción**: El sistema debe indexar la base documental local del área (manuales y normativa) en fragmentos y vectores, dentro de la infraestructura del área (RNF-03 minimización; RNF-12 compatibilidad de la PWA con la instalación local).
- **Criterio de aceptación**: Los documentos indexados son los del área y no incluyen datos personales; cada documento indexado queda registrado con su versión y su fecha de indexación.
- **CU asociados**: CU-39, CU-40
- **Fuente**: SPEC.md §2 (M11); alcance acordado con el área (2026-10-27)
- **Estado**: Por confirmar en Fase 0

> **Nota de trazabilidad (v0.3).** La v0.2 asociaba RF-45 con CU-39 y RF-46 con CU-40, pero CU-39 es «Indexar la base documental local» y CU-40 es «Supervisar la base de conocimiento de la IA Local». Corrección mínima elegida: se conservan los títulos de RF-45 (inferencia local) y RF-46 (indexación), que otros documentos ya citan (ADR-0020, alcance documental de la IA Local) y que expresan el compromiso central de RNF-06, y se corrigen las trazas. RF-45 se cumple en los casos de uso que ejecutan la inferencia local, CU-37 y CU-38; RF-46, en los que construyen y mantienen el índice, CU-39 y CU-40. No se renumera ningún RF, CU ni HU. Las historias correspondientes son HU-40 y HU-41 (RF-45) y HU-42 y HU-43 (RF-46).

### 4.11 M3 Control de equipos portátiles en portería (opcional, posterior al MVP)

> **Módulo opcional, posterior al MVP; sin diagnóstico.** M3 (`equipment`) nunca se construyó: no hay código ni requisitos previos, y el diagnóstico de portería está pendiente (`docs/00-discovery/04-as-is-refrigerios.md`, §2, sin diligenciar). RF-49 a RF-57 parten de lo que describía la SPEC v0.2 (registro de ingreso y salida en modo kiosco, visitantes y reportes; rol Vigilante / Portería con TOTP obligatorio; PWA offline-first) y de las amenazas T-27 a T-29 del modelo de amenazas. Son **hipótesis de requisito**: la regla de oro (todo requisito nace de evidencia) se cumple solo cuando el diagnóstico los confirme, ajuste o elimine, y todos llevan el estado «Por confirmar: diagnóstico de portería pendiente». Los valores marcados «umbral propuesto» son de partida y se calibran con el diagnóstico. M3 nace inactivo y no disponible hasta que exista (RF-47).

### RF-49: Registrar el ingreso de un equipo portátil en modo kiosco
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir al vigilante registrar el ingreso de un equipo portátil al centro desde una pantalla de kiosco (pantalla fija, pocos pasos, textos y botones grandes), asociando el equipo a su propietario, la fecha y hora y el vigilante que registra.
- **Criterio de aceptación**: El ingreso queda registrado con propietario y equipo identificados (RF-51), fecha y hora y vigilante, y el vigilante ve una confirmación visual; si el equipo ya figura dentro del centro, el sistema lo advierte y no crea un segundo ingreso abierto; el registro de un equipo ya conocido se completa en menos de 15 segundos (umbral propuesto).
- **CU asociados**: CU-46
- **Fuente**: SPEC v0.2 (M3, en el historial del repositorio); ADR-0019 (M1 y M3); ADR-0008 D4 (modo kiosco)
- **Estado**: Por confirmar: diagnóstico de portería pendiente

### RF-50: Registrar la salida de un equipo portátil
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir al vigilante registrar la salida de un equipo portátil que tiene un ingreso abierto, verificando que quien lo retira corresponde al propietario registrado.
- **Criterio de aceptación**: La salida cierra el ingreso abierto del equipo con fecha, hora y vigilante, y el vigilante ve una confirmación visual; si el equipo no tiene ingreso abierto, o quien lo retira no es su propietario registrado, el sistema lo advierte, exige un motivo para continuar y marca el registro como anomalía visible en el historial y en los reportes.
- **CU asociados**: CU-47
- **Fuente**: SPEC v0.2 (M3, en el historial del repositorio); modelo de amenazas T-28 (reportes de anomalías)
- **Estado**: Por confirmar: diagnóstico de portería pendiente

### RF-51: Identificar al propietario y al equipo por su serial
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe identificar al propietario del equipo (aprendiz, instructor, funcionario o visitante) y al equipo por su serial, y permitir registrar equipos nuevos, de modo que cada ingreso y salida quede asociado a una persona y a un equipo concretos.
- **Criterio de aceptación**: La búsqueda por serial o por documento devuelve al propietario y sus equipos; un equipo nuevo se registra con un serial único dentro del centro y un serial repetido se advierte sin crear un duplicado; un equipo no puede estar asignado a dos propietarios vigentes a la vez; el vigilante accede solo a los datos mínimos del propietario necesarios para identificarlo (minimización, RNF-03); todo cambio de propietario o de datos del equipo exige un motivo y queda auditado.
- **CU asociados**: CU-48
- **Fuente**: SPEC v0.2 (M3, en el historial del repositorio); Ley 1581 (minimización)
- **Estado**: Por confirmar: diagnóstico de portería pendiente

### RF-52: Registrar visitantes
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir al vigilante registrar a un visitante sin cuenta, con los datos mínimos necesarios, y asociarlo al ingreso de los equipos que porta.
- **Criterio de aceptación**: El visitante se registra con documento, nombre y motivo o destino de la visita, con el aviso de privacidad y la finalidad declarados (Ley 1581) y sin crear una cuenta; un visitante ya registrado se reutiliza por documento; si el visitante no acepta el tratamiento de sus datos, no se registra; los datos se conservan según la política de retención que se defina (pendiente) y solo los consultan roles autorizados, con auditoría de la consulta.
- **CU asociados**: CU-49
- **Fuente**: SPEC v0.2 (M3, en el historial del repositorio); ERS v0.1 (actor Visitante); RNF-03
- **Estado**: Por confirmar: diagnóstico de portería pendiente

### RF-53: Consultar el historial de ingresos y salidas
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Media
- **Descripción**: El sistema debe permitir consultar los equipos que están dentro del centro y el historial de ingresos y salidas.
- **Criterio de aceptación**: La consulta se filtra por fecha, propietario, serial, estado (dentro, fuera o anomalía) y vigilante; el vigilante ve los equipos que están dentro y el historial dentro del alcance que defina el diagnóstico (turno, día o centro); Coordinación Bienestar ve el historial completo de su centro; ningún rol ve registros de otro centro; la consulta de datos personales queda auditada.
- **CU asociados**: CU-50
- **Fuente**: SPEC v0.2 (M3, en el historial del repositorio); modelo de amenazas T-28; RNF-07
- **Estado**: Por confirmar: diagnóstico de portería pendiente

### RF-54: Generar reportes de portería
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Baja
- **Descripción**: El sistema debe generar reportes de portería por periodo (ingresos, salidas, equipos que permanecen dentro, anomalías y visitantes) y permitir exportarlos. El reporte lo produce el propio módulo M3, sin depender de M5.
- **Criterio de aceptación**: El reporte del periodo coincide con el historial (RF-53) al momento de la exportación; incluye las anomalías (salidas sin ingreso, retiros por una persona distinta del propietario y equipos que superan un plazo sin salida, por definir); los exportables no incluyen datos personales que no sean necesarios; cada exportación queda auditada.
- **CU asociados**: CU-51
- **Fuente**: SPEC v0.2 (M3, en el historial del repositorio); modelo de amenazas T-28 y T-30
- **Estado**: Por confirmar: diagnóstico de portería pendiente

### RF-55: Operar la portería sin conexión y sincronizar sin duplicados
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir registrar ingresos, salidas y visitantes sin conexión y sincronizarlos al recuperar la red, sin perder ni duplicar registros (ADR-0008).
- **Criterio de aceptación**: Los registros hechos sin conexión se guardan en el dispositivo con un identificador generado en el cliente y se sincronizan al reconectar sin pérdida ni duplicados (reenviar el mismo identificador no altera el estado); el vigilante ve cuántos registros esperan sincronización y cuáles fallaron; un registro sincronizado que contradice el estado del servidor (por ejemplo, la salida de un equipo sin ingreso) se conserva y se marca como anomalía para revisión, no se descarta.
- **CU asociados**: CU-52
- **Fuente**: ADR-0008 (D2 y D3); RNF-02; modelo de amenazas T-29
- **Estado**: Por confirmar: diagnóstico de portería pendiente

### RF-56: Auditar las operaciones de portería
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Media
- **Descripción**: El sistema debe registrar en la auditoría todas las operaciones de portería: ingresos, salidas, altas y cambios de equipos y propietarios, registros de visitantes, anulaciones y consultas de datos personales.
- **Criterio de aceptación**: Cada operación genera un registro consultable (usuario, fecha, acción, centro y dispositivo) por el Superadmin y por Coordinación en su centro; los registros de portería no se editan ni se eliminan desde la aplicación: la corrección se hace con una anulación que exige un motivo y conserva el original; el registro de auditoría y la operación que audita se confirman juntos, de modo que si la auditoría falla la operación no se confirma (RNF-14).
- **CU asociados**: CU-04
- **Fuente**: RF-04; modelo de amenazas T-28; ADR-0011 (auditoría de lecturas de datos sensibles)
- **Estado**: Por confirmar: diagnóstico de portería pendiente

### RF-57: Gestionar el acceso del rol Vigilante / Portería con TOTP
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Prioridad**: Alta
- **Descripción**: El sistema debe permitir crear usuarios con el rol Vigilante / Portería, exigirles segundo factor TOTP y limitar su sesión al modo kiosco de su centro.
- **Criterio de aceptación**: Un vigilante sin TOTP configurado no opera (RF-05); la sesión de kiosco tiene duración limitada y se cierra sola tras un periodo de inactividad (valores por definir con el diagnóstico); el vigilante solo accede a las funciones de portería de su centro (mínimo privilegio) y no ve fichas, contactos de emergencia ni informes; los intentos fallidos se limitan y bloquean como en RF-48; el rol solo se asigna en centros con el módulo correspondiente activo (RN-16).
- **CU asociados**: CU-53
- **Fuente**: SPEC v0.4 §3; modelo de amenazas T-27; RNF-08
- **Estado**: Por confirmar: diagnóstico de portería pendiente

## 5. Requisitos no funcionales

### RNF-01: Usabilidad para baja alfabetización digital
- **Categoría**: Usabilidad
- **Descripción**: La interfaz debe ser operable por personas con baja alfabetización digital sin capacitación extensa.
- **Métrica**: Prueba de usabilidad con 3 a 5 aprendices: porcentaje de tareas clave completadas sin ayuda, tiempo por tarea y escala SUS.
- **Criterio de aceptación (propuesto)**: Al menos 80% de los participantes completa las tareas clave sin ayuda y SUS mayor o igual a 70. Umbrales a validar en Fase 0.
- **Fuente**: matriz §4 (RNF-01)

### RNF-02: Operación con conectividad intermitente (offline-first)
- **Categoría**: Disponibilidad
- **Descripción**: Las operaciones críticas que el área ejecuta en campo (registro de jornada, consulta de fichas y confirmación de asistencia) deben funcionar sin conexión y sincronizar al recuperar la red. En los módulos opcionales se suman la entrega de refrigerios (M1) y la portería (M3).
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
- **Descripción**: El sistema debe garantizar el aislamiento de datos entre centros mediante Row-Level Security. La verificación por módulo, con dos centros en cada uno, se especifica en RNF-13.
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
- **Descripción**: El sistema debe emitir logs estructurados, métricas y trazas de los componentes críticos (hub de notificaciones, inferencia local, sincronización offline y, con M1 activo, entregas).
- **Métrica**: Cobertura de logs estructurados en componentes críticos; alertas definidas y probadas.
- **Criterio de aceptación (propuesto)**: Los componentes críticos emiten logs estructurados y al menos una alerta operativa probada por componente.
- **Fuente**: SPEC §7 (observabilidad)

### RNF-12: Compatibilidad PWA
- **Categoría**: Compatibilidad
- **Descripción**: La aplicación debe funcionar en navegadores modernos y ser instalable como PWA en Android, iOS y escritorio.
- **Métrica**: Pruebas en las dos últimas versiones de Chrome, Edge, Firefox y Safari; auditoría de instalabilidad.
- **Criterio de aceptación (propuesto)**: Funciona en las dos últimas versiones de los navegadores objetivo e instala como PWA en Android, iOS y escritorio.
- **Fuente**: SPEC §4 (PWA); matriz §4

### RNF-13: Modularidad y aislamiento regional
- **Categoría**: Seguridad
- **Descripción**: Cada módulo opcional debe poder activarse y desactivarse por centro sin afectar a los demás, y cada módulo con datos por centro debe aislarlos entre centros. Un módulo inactivo no responde aunque la interfaz falle o alguien llame a la API directamente, y activar o desactivar un módulo en un centro no afecta a otro.
- **Métrica**: (1) Porcentaje de módulos opcionales con una prueba que verifique `MODULE_DISABLED` (`403`; `404` en los endpoints públicos) con el módulo inactivo y su funcionamiento normal con el módulo activo; (2) porcentaje de módulos con datos por centro con una prueba de aislamiento entre **dos** centros (el centro B no ve ni modifica los datos del A, y desactivar un módulo en A no afecta a B); (3) cantidad de endpoints de módulos opcionales sin `@ModuleGate`, medida con una prueba de arquitectura; (4) tiempo que tarda un cambio de estado en reflejarse.
- **Criterio de aceptación (propuesto)**: 100% de los módulos opcionales con prueba de `MODULE_DISABLED` y 100% de los módulos con datos por centro (M4, M9, M2, M10, M6, M7, M8, M5, M11 y, cuando existan o se activen, M1 y M3) con prueba de aislamiento entre dos centros, antes de activar el módulo en un segundo centro con datos reales; cero endpoints de módulos opcionales sin `@ModuleGate`; cambio de estado reflejado en 30 segundos o menos. Línea base al 2026-10-30: aislamiento entre dos centros probado solo en M9; ninguna prueba de `MODULE_DISABLED` (el registro de módulos aún no está implementado).
- **Fuente**: ADR-0019 («Cumplimiento / verificación» y riesgos); RNF-07; SPEC §9

### RNF-14: Seguridad operativa
- **Categoría**: Seguridad
- **Descripción**: El sistema debe operar con configuración segura y controles verificables: (a) validar su configuración al arrancar y negarse a iniciar si falta una variable obligatoria o hay un secreto ausente, débil o de ejemplo; (b) limitar los intentos de inicio de sesión, de código TOTP y de renovación de sesión, y los envíos; (c) enviar cabeceras de seguridad HTTP en todas las respuestas; (d) registrar la lectura de datos sensibles y entregarlos de forma atómica, de modo que si la auditoría falla no se entregue el dato; (e) mantener las dependencias de producción sin vulnerabilidades conocidas de severidad alta o crítica.
- **Métrica**: (a) casos de configuración inválida que el sistema rechaza al arrancar, sobre los casos definidos; (b) límite alcanzado y respuesta `429` o bloqueo temporal en las pruebas de cada punto limitado; (c) cabeceras presentes en una verificación automática de las respuestas (Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, Referrer-Policy y política de frames); (d) lecturas sensibles entregadas sin su registro de auditoría en una prueba con fallo inyectado de la auditoría; (e) hallazgos de severidad alta o crítica en `pnpm audit --prod` y alertas abiertas de Dependabot.
- **Criterio de aceptación (propuesto)**: 100% de los casos de configuración inválida rechazados al arrancar; límite o bloqueo efectivo en el 100% de los puntos limitados; 100% de las cabeceras listadas presentes; cero lecturas sensibles sin auditoría; cero vulnerabilidades altas o críticas en las dependencias de producción en cada ejecución de la integración continua. Umbrales y listas a confirmar con el autor. Línea base al 2026-10-30: la lectura de contactos de emergencia se audita después de leerla (RF-29, SEG-09), no de forma atómica.
- **Fuente**: hallazgos SEG-01 a SEG-04 (configuración y secretos), SEG-09 (auditoría de lecturas en la misma transacción), SEG-10 (límites de intentos), SEG-11 (cabeceras) y SEG-13 (dependencias) de `docs/04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md`; ADR-0019 (deuda técnica); ADR-0011 (auditoría de lecturas); OWASP Top 10

## 6. Reglas de negocio

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-01 | El derecho a refrigerio se define por jornada y ficha según el lineamiento del centro. | matriz §3 | Por confirmar con el área; módulo opcional (M1) |
| RN-02 | Los cupos se calculan por reglas configurables; todo ajuste manual requiere rol autorizado y queda auditado. | SPEC §2 (M1) | Por confirmar con el área; módulo opcional (M1) |
| RN-03 | La confirmación de asistencia tiene una ventana de tiempo; sin confirmación no se garantiza cupo. | SPEC §2 (M1) | Por confirmar con el área; módulo opcional (M1) |
| RN-04 | La entrega se valida con QR único por aprendiz y evento; el fallback manual queda auditado con motivo. | SPEC §2 (M1) | Por confirmar con el área; módulo opcional (M1) |
| RN-05 | El horario silencioso por defecto es configurable; solo los avisos críticos pueden exceptuarlo con registro. | SPEC §6 | Por confirmar en Fase 0 |
| RN-06 | La cascada de notificación es push, luego WhatsApp, luego correo. | SPEC §6 | Por confirmar en Fase 0 |
| RN-07 | Los contactos de emergencia solo son visibles para roles autorizados y toda lectura queda auditada. | SPEC §5 | Por confirmar en Fase 0 |
| RN-08 | Las encuestas anónimas no almacenan identificador de usuario y no muestran segmentos con pocas respuestas. | SPEC §5 | Por confirmar en Fase 0 |
| RN-09 | Todo dato personal se trata solo con consentimiento vigente, con finalidad declarada y trazabilidad de origen y acceso. | SPEC §5 (Ley 1581) | Por confirmar en Fase 0 |
| RN-10 | Los datos de cada centro están aislados entre sí mediante Row-Level Security; ninguna consulta de un centro alcanza datos de otro. | SPEC §4 (RLS) | Por confirmar en Fase 0 |
| RN-11 | Cada aviso se emite solo por los canales que el usuario habilitó y dentro de su horario silencioso; toda excepción queda registrada con su motivo. | SPEC §6 | Por confirmar en Fase 0 |
| RN-12 | El uso de la IA Local es responsable: la respuesta se cita con su fuente, la consulta se registra y la validación final la realiza una persona del área. | SPEC §2 (M11) | Por confirmar en Fase 0 |
| RN-13 | Los módulos núcleo (M4, M9 y M2) no se desactivan; un módulo no se activa con dependencias inactivas ni se desactiva si otros módulos activos dependen de él. | ADR-0019 | Decisión del autor; pendiente de validar |
| RN-14 | Desactivar un módulo no borra datos: se conservan y reactivar los restaura; mientras está inactivo, el servidor lo rechaza con `MODULE_DISABLED`. | ADR-0019 | Decisión del autor; pendiente de validar |
| RN-15 | Solo el Superadmin activa o desactiva módulos; Coordinación solo ve el estado de su centro y cada cambio queda auditado. | ADR-0019 | Decisión del autor; pendiente de validar |
| RN-16 | El rol Cafetería solo se asigna en centros con M1 activo, y el rol Vigilante / Portería en centros con M1 o M3 activo. | ADR-0019 (regla 7) | Regla opcional (mejora que no bloquea el MVP) |
| RN-17 | Un equipo portátil tiene a lo sumo un ingreso abierto; toda salida cierra un ingreso abierto o se registra como anomalía con motivo. | SPEC v0.2 (M3); RF-49 y RF-50 | Por confirmar: diagnóstico de portería pendiente |

> **Nota sobre la numeración.** La v0.2 retiró RN-01 a RN-04 junto con M1 y las sustituyó por RN-09 a RN-12. En la v0.3 RN-01 a RN-04 recuperan su identificador porque M1 vuelve como módulo opcional; las reglas vigentes conservan su numeración (RN-05 a RN-12) y las reglas nuevas continúan la serie en RN-13 a RN-17.

## 7. Exclusiones y trabajo futuro

- **Posterior al MVP:** los módulos opcionales M1 (servicio de alimentación; reutiliza el código existente y exige corregir antes el hallazgo de seguridad SEG-08) y M3 (control de equipos portátiles; nunca se construyó y espera el diagnóstico de portería). Ambos nacen inactivos y se activan por centro (RF-47).
- **Fuera del MVP, sin fecha:** el rol de «coordinación regional» y los reportes agregados entre centros (pregunta abierta de ADR-0019); la política de retención de los datos de módulos inactivos.
- **Fuera de la evaluación de la investigación:** M1, M3 y los centros distintos del CCYT.
- **Integraciones con sistemas institucionales** (Sofía Plus, Territorium): solo se identifican datos y restricciones en Fase 0; no se integran en el piloto.
- **Pendiente con el área:**
  1. Línea base de indicadores acordada con el área de Bienestar al Aprendiz (comunicación y participación) antes del piloto.
  2. Ejecución del piloto en 1–2 fichas del CCYT (el piloto aún no ha comenzado).
  3. Capa PWA offline de campo conforme a ADR-0008.
  4. Evaluación de usabilidad (SUS) y comparación pre/post de indicadores del piloto.

## 8. Pendientes para el discovery

Cada pendiente indica el supuesto con el que se redactó el requisito mientras no haya respuesta, de modo que ningún requisito descanse sobre un supuesto invisible.

| # | Pregunta concreta | Supuesto vigente | Afecta |
|---|---|---|---|
| 1 | ¿Qué manuales y normativa del área se indexan y quién responde por el índice? | Lo define el Responsable de la IA Local; solo se indexa lo que no contiene datos personales | RF-43 a RF-46 |
| 2 | ¿Cómo se aplican en la práctica las reglas de consentimiento en fichas, contactos de emergencia y encuestas? | El consentimiento vigente es condición de inclusión (RN-09); hoy solo M10 lo exige | RF-11, RF-28, RN-09 |
| 3 | ¿Cuál es el volumen real de mensajes y de consultas repetitivas (baseline C1 a C4) para calibrar el rate-limit? | Se conserva el límite vigente (10 envíos por hora por correo) hasta medir | RF-25 |
| 4 | ¿Qué umbrales de usabilidad y accesibilidad se miden con usuarios reales? | 80% de tareas sin ayuda y SUS mayor o igual a 70; contraste 4.5:1 | RNF-01, RNF-04 |
| 5 | ¿Qué valores de rendimiento y disponibilidad salen de la línea base? | Latencia P95 menor a 300 ms y disponibilidad mayor o igual a 99% en horario operativo | RNF-05 |
| 6 | ¿Cuál es el formato actual del informe, del acta y de la planilla de entrega, para que los exportables sean compatibles? | Formatos propios en PDF y Excel hasta ver los del área | RF-39, RF-40, RF-41 |
| 7 | ¿Qué capacidad tiene el equipo del centro para la inferencia local (memoria, disco y tiempo de respuesta)? ADR-0009 sigue pendiente de redacción | Mínimo orientativo de un servidor de 16 GB de RAM sin GPU (ADR-0020) | RF-45, RNF-05, RNF-06 |
| 8 | ¿Qué canales hay disponibles y cómo va el trámite de WhatsApp (SPEC §6)? | Correo y push operan; WhatsApp se enciende cuando cierre el trámite | RF-22 |
| 9 | ¿Cuáles son los centros que se incorporan a la Regional, cuál es su código y quién coordina cada uno? | Tres centros de trabajo; solo el CCYT carga datos reales hasta cerrar el aislamiento entre centros (RNF-13) | RF-03, RF-47, RNF-13 |
| 10 | ¿Se necesita un rol de coordinación regional y reportes agregados entre centros? | No en el MVP | ADR-0019 |
| 11 | ¿Cuánto tiempo se conservan los datos de los módulos inactivos, de los visitantes y de los equipos? | Se conservan hasta definir la política de retención (R-02 del modelo de amenazas) | RF-47, RF-52, RNF-03 |
| 12 | ¿Qué estado de módulos ve el Superadmin, que no pertenece a un centro? | Sin centro propio, ve el estado por centro desde «Centros» (ADR-0019, pregunta 3) | RF-47 |
| 13 | ¿Cuál es la duración del acceso, la política de contraseñas (longitud mínima y contraseñas comunes), el número de intentos y la duración del bloqueo? ¿Puede Coordinación reiniciar el TOTP de los usuarios de su centro? | Acceso de 15 minutos; bloqueo tras 5 intentos en 15 minutos; solo el Superadmin reinicia el TOTP | RF-48 |
| 14 | ¿Cómo se recupera la cuenta del último Superadmin si pierde su dispositivo TOTP? | Procedimiento fuera del sistema, por definir | RF-48 |
| 15 | M1: ¿cuáles son las reglas exactas de derecho a refrigerio por jornada y ficha (RN-01), la ventana de confirmación y la política de cupos sin confirmación (RN-03)? | Reglas configurables por evento; el cálculo vigente es una ración por aprendiz activo | RF-13, RF-15 |
| 16 | M3, diagnóstico de portería: ¿qué se registra de un equipo (serial, marca, modelo, fotografía), quién opera el kiosco y con qué dispositivo y conectividad, cómo se verifica la salida, cuánto puede permanecer un equipo y qué pasa con uno que no tiene salida? | RF-49 a RF-57 son hipótesis; no se construye M3 antes del diagnóstico | RF-49 a RF-57 |
| 17 | M3 y Ley 1581: si los vigilantes pertenecen a una empresa contratista, ¿qué papel tienen frente al tratamiento de datos y quién crea sus cuentas? ¿Qué datos del propietario ve el vigilante para identificarlo? | Cuentas creadas por Coordinación del centro; el vigilante ve solo documento y nombre | RF-51, RF-57, RNF-03 |

## 9. Trazabilidad resumida (RF a CU)

| RF | CU | RF | CU |
|---|---|---|---|
| RF-01 | CU-01 | RF-02 | CU-02 |
| RF-03 | CU-03 | RF-04 | CU-04 |
| RF-05 | CU-05 | RF-06 | CU-06 |
| RF-07 | CU-06 | RF-08 | CU-07 |
| RF-09 | CU-07 | RF-10 | CU-08 |
| RF-11 | CU-09 | RF-12 | CU-10 |
| RF-13 | CU-10 | RF-14 | CU-11 |
| RF-15 | CU-12 | RF-16 | CU-13 |
| RF-17 | CU-14 | RF-18 | CU-14 |
| RF-19 | CU-15 | RF-20 | CU-16 |
| RF-21 | CU-17 | RF-22 | CU-18 |
| RF-23 | CU-19 | RF-24 | CU-20 |
| RF-25 | CU-20 | RF-26 | CU-21 |
| RF-27 | CU-22 | RF-28 | CU-23 |
| RF-29 | CU-24 | RF-30 | CU-25 |
| RF-31 | CU-25 | RF-32 | CU-26 |
| RF-33 | CU-27 | RF-34 | CU-28 |
| RF-35 | CU-29 | RF-36 | CU-30 |
| RF-37 | CU-31 | RF-38 | CU-32 |
| RF-39 | CU-33 | RF-40 | CU-34 |
| RF-41 | CU-35 | RF-42 | CU-36 |
| RF-43 | CU-37 | RF-44 | CU-38 |
| RF-45 | CU-37, CU-38 | RF-46 | CU-39, CU-40 |
| RF-47 | CU-41, CU-42 | RF-48 | CU-01, CU-43, CU-44, CU-45 |
| RF-49 | CU-46 | RF-50 | CU-47 |
| RF-51 | CU-48 | RF-52 | CU-49 |
| RF-53 | CU-50 | RF-54 | CU-51 |
| RF-55 | CU-52 | RF-56 | CU-04 |
| RF-57 | CU-53 |  |  |

Las cifras se leen en §11. La trazabilidad completa (CU, HU, criterios de aceptación, pruebas, evidencia y estado de implementación) está en `05-matriz-trazabilidad.md`; los CU se especifican en `02-casos-de-uso.md` y las HU en `03-historias-usuario.md`.

## 10. Requisitos retirados: ninguno vigente

No hay requisitos retirados vigentes. Los requisitos RF-12 a RF-21, RF-27 y RF-40 (con los CU-10 a CU-17, CU-22 y CU-34 y las HU-10 a HU-19, HU-25 y HU-37) estuvieron congelados entre el 2026-10-27 (ADR-0018) y el 2026-10-30 (ADR-0019, que reemplaza parcialmente a ADR-0018 y devuelve M1 y M3 al alcance del producto como módulos opcionales posteriores al MVP). Recuperaron su identificador y su texto originales (§4.3). Nada se renumeró ni se reutilizó.

Esta sección se conserva como espacio para futuros retiros: cuando un requisito salga del alcance, se registra aquí con su título original y su motivo, sin borrarlo ni renumerar.

## 11. Conteo de requisitos (fuente única de las cifras del proyecto)

Las cifras de este cuadro son la **única fuente de verdad** de los documentos de `docs/01-requisitos/`: los demás documentos las citan o remiten aquí y no las repiten. Se recalcularon el 2026-10-30 contando los encabezados de cada archivo (comandos en `README.md`).

| Artefacto | Conteo | Rango y nota |
|---|---|---|
| Módulos | 11 | MVP: 9 (M4, M9, M2, M10, M6, M7, M8, M5 y M11); opcionales posteriores al MVP: 2 (M1 y M3) |
| Requisitos funcionales (RF) | 57 | RF-01 a RF-57, consecutivos y sin huecos |
| Casos de uso (CU) | 53 | CU-01 a CU-53 |
| Historias de usuario (HU) | 57 | HU-01 a HU-57 |
| Requisitos no funcionales (RNF) | 14 | RNF-01 a RNF-14 |
| Reglas de negocio (RN) | 17 | RN-01 a RN-17 |
| Architecture Decision Records (ADR) | 21 numerados | Conteo de `docs/adr/README.md` |
| Decision Records redactados | 18 | Archivos de `docs/adr/` sin contar la plantilla (verificado el 2026-11-02) |

Desglose por módulo:

| Módulo | RF | CU | HU |
|---|---|---|---|
| M4 Administración | 7 | 10 | 10 |
| M9 Fichas por jornada | 6 | 4 | 4 |
| M1 Servicio de alimentación (opcional) | 12 | 10 | 12 |
| M2 Notificaciones | 5 | 4 | 5 |
| M10 Contactos de emergencia | 2 | 2 | 2 |
| M6 Noticias y campañas | 3 | 2 | 2 |
| M7 Encuestas | 3 | 3 | 3 |
| M8 Reuniones y agenda | 4 | 4 | 4 |
| M5 Informes | 2 | 2 | 2 |
| M11 IA Local | 4 | 4 | 4 |
| M3 Control de equipos portátiles (opcional) | 9 | 8 | 9 |
| **Subtotal MVP (9 módulos)** | **36** | **35** | **36** |
| **Subtotal opcionales posteriores al MVP (M1 y M3)** | **21** | **18** | **21** |
| **Total (11 módulos)** | **57** | **53** | **57** |

RF-27 y RF-40 (y sus CU-22, CU-34 y HU-25, HU-37) cuentan en M1, que es su módulo funcional; la v0.1 los listaba bajo M2 y M5. Los RNF (14) y las reglas de negocio (17) aplican a todo el producto y no se desglosan por módulo. El piloto y la evaluación de la investigación cubren solo los nueve módulos del MVP: para citar sus cifras se usa el subtotal MVP.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación del borrador a partir de SPEC v0.1 y la matriz inicial |
| 0.2 | 2026-10-27 | Ajuste de alcance tras la reunión con el área de Bienestar al Aprendiz: se retiran el módulo de servicio de alimentación (M1) y el de control de equipos (M3), y se incorpora la aplicación de IA Local (M11) con RF-43 a RF-46, CU-37 a CU-40 y HU-40 a HU-43. Actores sin los roles de servicio de alimentación y control de equipos; RN-01 a RN-04 sustituidas por RN-09 a RN-12; trazabilidad RF↔CU reconstruida; conteos 9 módulos · 34 RF · 30 CU · 31 HU · 12 RNF · 14 ADR (cifras históricas de esa versión; las vigentes están en §11) |
| 0.3 | 2026-10-30 | Alcance regional y módulos opcionales (ADR-0019): once módulos, con el MVP de nueve y M1 y M3 como módulos opcionales posteriores al MVP. M1 recupera RF-12 a RF-21, RF-27 y RF-40 con su identificador y su texto originales (§4.3; estado «Por confirmar con el área; módulo opcional») y RN-01 a RN-04. M3 recibe RF-49 a RF-57 (hipótesis; «Por confirmar: diagnóstico de portería pendiente»). M4 suma RF-47 (activar y desactivar módulos por centro) y RF-48 (sesión y acceso a la cuenta), y RF-03 amplía sus criterios con la interfaz «Centros» y el código corto. RNF-13 (modularidad y aislamiento regional) y RNF-14 (seguridad operativa); RN-13 a RN-17; actores Cafetería y Vigilante / Portería. Trazabilidad corregida: RF-25 → CU-20, RF-31 → CU-25, RF-45 → CU-37 y CU-38, RF-46 → CU-39 y CU-40 (se conservan los títulos de RF-45 y RF-46). §10 sin requisitos retirados. §11 pasa a ser la única fuente de las cifras del proyecto |
