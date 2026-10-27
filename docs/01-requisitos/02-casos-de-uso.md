# Casos de Uso — BienestarPro (Borrador v0.2)

**Estado:** Borrador v0.2 — derivado del ERS borrador v0.2 (`01-ers-borrador-v0.1.md`). Pendiente de validación con las sesiones de discovery (Fase 0).

**Fecha:** 2026-10-27

**Convenciones:**
- Numeración `CU-01` a `CU-40`. Los identificadores no se renumeran: los CU retirados dejan huecos (CU-10 a CU-17, CU-22 y CU-34) y los nuevos continúan la numeración en CU-37.
- Naming: verbo en infinitivo + sustantivo (regla SENA).
- Actores en sustantivo singular.
- Cada CU referencia su RF (ERS §4) y su HU (`03-historias-usuario.md`).
- Los CU de este borrador se derivan de documentos de proyecto (SPEC, ERS, matriz inicial); las sesiones de discovery pueden ajustar flujos y actores.

**Totales del borrador:** 30 CU, 31 HU referenciadas.

**Módulos cubiertos:** M4 Administración, M9 Fichas por jornada, M2 Notificaciones, M10 Contactos de emergencia, M6 Noticias y campañas, M7 Encuestas, M8 Reuniones y agenda, M5 Informes y M11 IA Local.

> **Nota de alcance (v0.2).** Tras la reunión con el área de Bienestar al Aprendiz (2026-10-27) se retiraron los CU del módulo de servicio de alimentación (CU-10 a CU-17), el de recordatorios de ese módulo (CU-22) y el de planilla de entrega (CU-34); se incorporan CU-37 a CU-40 para la aplicación de IA Local (M11). Los CU retirados se conservan congelados al final del documento.

---

## M4 Administración

### CU-01: Iniciar sesión
- **Actor primario**: Usuario
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El usuario está registrado y activo.
  2. El usuario cuenta con credenciales institucionales.
- **Flujo principal**:
  1. El usuario ingresa su usuario y contraseña.
  2. El sistema valida las credenciales.
  3. El sistema verifica si el rol del usuario exige segundo factor (TOTP).
  4. El usuario ingresa el código TOTP cuando se le solicita.
  5. El sistema valida el código y crea la sesión.
  6. El sistema muestra el panel de inicio según el rol y el ámbito del usuario.
- **Flujos alternos**:
  - FA-1: Si las credenciales son inválidas, el sistema muestra un error genérico e incrementa el contador de intentos fallidos.
  - FA-2: Si el código TOTP es inválido, el sistema muestra error y permite reintentar.
  - FA-3: Si la cuenta está bloqueada por intentos fallidos, el sistema informa el bloqueo temporal y no permite el acceso.
- **Postcondiciones**:
  1. Sesión activa con rol y ámbito asignados.
  2. El acceso queda registrado en la auditoría.
- **RF asociado**: RF-01
- **HU asociada**: HU-01

### CU-02: Gestionar usuarios y roles
- **Actor primario**: Superadmin
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de administración.
- **Flujo principal**:
  1. El actor consulta la lista de usuarios del centro.
  2. El actor crea o selecciona un usuario.
  3. El actor asigna o modifica el rol y su ámbito (centro, programa o ficha).
  4. El sistema valida la asignación y la guarda.
  5. El sistema registra el cambio en la auditoría.
- **Flujos alternos**:
  - FA-1: Si el actor no tiene permiso para el rol solicitado, el sistema rechaza la operación.
  - FA-2: Si el usuario está inactivo, el sistema permite reactivarlo antes de asignar roles.
- **Postcondiciones**:
  1. Usuario con rol y ámbito actualizados.
  2. Cambio auditado.
- **RF asociado**: RF-02
- **HU asociada**: HU-02

### CU-03: Administrar centros
- **Actor primario**: Superadmin
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos globales.
- **Flujo principal**:
  1. El actor consulta la lista de centros.
  2. El actor crea un centro o selecciona uno existente.
  3. El actor configura los datos del centro (nombre, regional, parámetros operativos).
  4. El sistema guarda la configuración y aplica el aislamiento de datos del centro.
  5. El sistema registra la operación en la auditoría.
- **Flujos alternos**:
  - FA-1: Si el nombre del centro ya existe, el sistema solicita confirmación o corrección.
  - FA-2: Si el actor intenta desactivar un centro con operación activa, el sistema advierte y solicita confirmación.
- **Postcondiciones**:
  1. Centro creado o actualizado con datos aislados de otros centros.
  2. Operación auditada.
- **RF asociado**: RF-03
- **HU asociada**: HU-03

### CU-04: Consultar auditoría
- **Actor primario**: Superadmin
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de auditoría.
- **Flujo principal**:
  1. El actor define los filtros de consulta (fecha, usuario, tipo de acción).
  2. El sistema consulta los registros de auditoría.
  3. El sistema muestra los resultados paginados.
  4. El actor exporta o revisa el detalle de un registro.
- **Flujos alternos**:
  - FA-1: Si no hay registros para los filtros, el sistema informa que no hay resultados.
  - FA-2: Si el actor intenta editar o eliminar un registro, el sistema lo impide (solo lectura).
- **Postcondiciones**:
  1. Consulta realizada sin alterar los registros.
- **RF asociado**: RF-04
- **HU asociada**: HU-04

### CU-05: Configurar segundo factor (TOTP)
- **Actor primario**: Usuario
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El usuario tiene sesión activa.
  2. El rol del usuario exige TOTP (administración).
- **Flujo principal**:
  1. El usuario accede a la configuración de seguridad.
  2. El sistema muestra el código QR de enrolamiento.
  3. El usuario escanea el código con su aplicación TOTP.
  4. El usuario ingresa el código generado para verificar.
  5. El sistema valida y activa el segundo factor.
- **Flujos alternos**:
  - FA-1: Si el código de verificación es inválido, el sistema muestra error y permite reintentar.
  - FA-2: Si el usuario pierde el dispositivo, solicita restablecimiento al Superadmin, que queda auditado.
- **Postcondiciones**:
  1. Segundo factor activo para el usuario.
  2. Enrolamiento auditado.
- **RF asociado**: RF-05
- **HU asociada**: HU-05

---

## M9 Fichas por jornada

### CU-06: Gestionar programas y fichas
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M9 Fichas por jornada
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos sobre el centro.
- **Flujo principal**:
  1. El actor registra o selecciona un programa de formación.
  2. El actor crea una ficha con jornada (mañana, tarde, noche), fechas y programa.
  3. El sistema valida los datos y guarda la ficha.
  4. El actor edita o desactiva fichas existentes cuando corresponde.
  5. El sistema refleja los cambios en el directorio.
- **Flujos alternos**:
  - FA-1: Si la ficha ya existe para el programa y jornada, el sistema advierte posible duplicado.
  - FA-2: Si la ficha tiene eventos activos, el sistema impide desactivarla hasta cerrarlos.
- **Postcondiciones**:
  1. Programa y ficha registrados o actualizados.
  2. Directorio actualizado.
- **RF asociado**: RF-06, RF-07
- **HU asociada**: HU-06

### CU-07: Gestionar aprendices e instructores
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M9 Fichas por jornada
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos sobre el centro.
  2. Existe la ficha destino.
- **Flujo principal**:
  1. El actor selecciona la ficha.
  2. El actor registra o importa aprendices y los asigna a la ficha.
  3. El actor registra instructores y los asigna como directores o instructores de ficha.
  4. El sistema valida y guarda las asignaciones.
  5. El sistema actualiza el directorio de la ficha.
- **Flujos alternos**:
  - FA-1: Si un aprendiz ya está asignado a la ficha, el sistema evita el duplicado.
  - FA-2: Si se retira un aprendiz, el sistema conserva su historial y lo excluye de convocatorias nuevas.
- **Postcondiciones**:
  1. Aprendices e instructores asignados a la ficha.
  2. Historial conservado.
- **RF asociado**: RF-08, RF-09
- **HU asociada**: HU-07

### CU-08: Consultar directorio de fichas
- **Actor primario**: Instructor
- **Módulo**: M9 Fichas por jornada
- **Precondiciones**:
  1. El actor tiene sesión activa.
- **Flujo principal**:
  1. El actor accede al directorio de fichas.
  2. El actor aplica filtros por jornada o programa.
  3. El sistema muestra las fichas dentro del ámbito del actor.
  4. El actor consulta el detalle de una ficha (aprendices, instructores, jornada).
- **Flujos alternos**:
  - FA-1: Si el actor no tiene fichas asignadas, el sistema muestra el directorio vacío con un mensaje informativo.
  - FA-2: Si el actor intenta ver una ficha fuera de su ámbito, el sistema deniega el acceso.
- **Postcondiciones**:
  1. Consulta realizada respetando el ámbito del rol.
- **RF asociado**: RF-10
- **HU asociada**: HU-08

### CU-09: Gestionar consentimientos de datos
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M9 Fichas por jornada
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos sobre el centro.
  2. Existe el aprendiz en el directorio.
- **Flujo principal**:
  1. El actor selecciona un aprendiz.
  2. El sistema muestra el estado del consentimiento de tratamiento de datos.
  3. El actor registra el consentimiento con fecha y versión del aviso de privacidad.
  4. El sistema guarda el consentimiento y habilita al aprendiz para procesos que tratan datos personales.
- **Flujos alternos**:
  - FA-1: Si el aprendiz revoca el consentimiento, el sistema lo registra y excluye al aprendiz de los procesos correspondientes.
  - FA-2: Si el aprendiz no tiene consentimiento, el sistema bloquea su inclusión en notificaciones y procesos con datos personales.
- **Postcondiciones**:
  1. Consentimiento registrado, consultable y revocable.
- **RF asociado**: RF-11
- **HU asociada**: HU-09

---

## M2 Notificaciones

### CU-18: Enviar notificación multicanal
- **Actor primario**: Sistema
- **Módulo**: M2 Notificaciones
- **Precondiciones**:
  1. Existe un aviso, una publicación o una reunión que dispara la notificación.
  2. El destinatario tiene preferencias configuradas o valores por defecto.
- **Flujo principal**:
  1. El sistema determina los destinatarios y el tipo de mensaje.
  2. El sistema selecciona la plantilla vigente y arma el mensaje.
  3. El sistema verifica preferencias y horario silencioso.
  4. El sistema envía por el canal primario disponible.
  5. El sistema registra el estado del envío.
- **Flujos alternos**:
  - FA-1: Si el canal primario falla, el sistema intenta el siguiente canal de la cascada (push, WhatsApp, correo).
  - FA-2: Si el mensaje cae en horario silencioso y no es crítico, el sistema lo pospone a la ventana permitida.
  - FA-3: Si se supera el límite anti-spam, el sistema agrupa o pospone el mensaje.
- **Postcondiciones**:
  1. Notificación enviada o pospuesta con estado registrado.
- **RF asociado**: RF-22
- **HU asociada**: HU-20

### CU-19: Gestionar plantillas de mensajes
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M2 Notificaciones
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de comunicación.
- **Flujo principal**:
  1. El actor consulta las plantillas existentes por tipo y canal.
  2. El actor crea o edita una plantilla con variables dinámicas.
  3. El actor previsualiza el mensaje con datos de ejemplo.
  4. El actor publica la plantilla.
  5. El sistema versiona la plantilla y la deja disponible para envíos.
- **Flujos alternos**:
  - FA-1: Si la plantilla tiene variables no reconocidas, el sistema muestra el error y no permite publicar.
  - FA-2: Si se edita una plantilla en uso, el sistema crea una nueva versión sin alterar los envíos ya realizados.
- **Postcondiciones**:
  1. Plantilla versionada y disponible.
- **RF asociado**: RF-23
- **HU asociada**: HU-21

### CU-20: Configurar preferencias de notificación
- **Actor primario**: Usuario
- **Módulo**: M2 Notificaciones
- **Precondiciones**:
  1. El actor tiene sesión activa.
- **Flujo principal**:
  1. El actor accede a sus preferencias de notificación.
  2. El actor selecciona los canales preferidos.
  3. El actor configura su horario silencioso.
  4. El sistema guarda las preferencias y las aplica a los envíos siguientes.
- **Flujos alternos**:
  - FA-1: Si el actor desactiva todos los canales, el sistema advierte que no recibirá avisos no críticos.
  - FA-2: Si un aviso es crítico, el sistema lo envía aunque esté en horario silencioso y registra la excepción.
- **Postcondiciones**:
  1. Preferencias guardadas y aplicadas.
- **RF asociado**: RF-24, RF-25
- **HU asociada**: HU-22, HU-23

### CU-21: Consultar acuses de entrega
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M2 Notificaciones
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de comunicación.
- **Flujo principal**:
  1. El actor consulta el historial de notificaciones de un aviso, una publicación o una reunión.
  2. El sistema muestra el estado de cada envío (enviado, entregado, leído, fallido).
  3. El actor filtra por estado o canal.
  4. El actor revisa el detalle de un envío fallido.
- **Flujos alternos**:
  - FA-1: Si un envío falló definitivamente, el sistema muestra el motivo y sugiere canal alternativo.
  - FA-2: Si no hay envíos para el filtro, el sistema informa que no hay resultados.
- **Postcondiciones**:
  1. Acuses consultados.
- **RF asociado**: RF-26
- **HU asociada**: HU-24

---

## M10 Contactos de emergencia

### CU-23: Registrar contactos de emergencia
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M10 Contactos de emergencia
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos sobre el centro.
  2. El aprendiz tiene consentimiento vigente.
- **Flujo principal**:
  1. El actor selecciona un aprendiz.
  2. El actor registra los contactos de emergencia (nombre, parentesco, teléfono).
  3. El sistema valida los datos y los guarda asociados a la ficha del aprendiz.
  4. El sistema registra la operación en la auditoría.
- **Flujos alternos**:
  - FA-1: Si el aprendiz no tiene consentimiento, el sistema bloquea el registro.
  - FA-2: Si el teléfono no tiene formato válido, el sistema muestra el error y solicita corrección.
- **Postcondiciones**:
  1. Contactos registrados y asociados al aprendiz.
- **RF asociado**: RF-28
- **HU asociada**: HU-26

### CU-24: Consultar contactos de emergencia
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M10 Contactos de emergencia
- **Precondiciones**:
  1. El actor tiene sesión activa con rol autorizado para datos sensibles.
- **Flujo principal**:
  1. El actor busca al aprendiz por documento o nombre.
  2. El sistema valida que el rol esté autorizado.
  3. El sistema muestra los contactos de emergencia del aprendiz.
  4. El sistema registra la lectura en la auditoría (usuario, fecha, aprendiz consultado).
- **Flujos alternos**:
  - FA-1: Si el rol no está autorizado, el sistema deniega el acceso y registra el intento.
  - FA-2: Si el aprendiz no tiene contactos registrados, el sistema lo informa.
- **Postcondiciones**:
  1. Consulta realizada y auditada.
- **RF asociado**: RF-29
- **HU asociada**: HU-27

---

## M6 Noticias y campañas

### CU-25: Publicar noticia o campaña
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M6 Noticias y campañas
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de comunicación.
- **Flujo principal**:
  1. El actor redacta la noticia o campaña.
  2. El actor selecciona el segmento (centro, programa, ficha o jornada).
  3. El actor previsualiza el alcance y el contenido.
  4. El actor publica de inmediato o programa la publicación.
  5. El sistema publica y notifica al segmento según las reglas del hub.
- **Flujos alternos**:
  - FA-1: Si el segmento no tiene destinatarios, el sistema advierte antes de publicar.
  - FA-2: Si la campaña está programada, el actor puede cancelarla antes de su publicación.
- **Postcondiciones**:
  1. Publicación visible para el segmento.
  2. Notificaciones disparadas según reglas.
- **RF asociado**: RF-30, RF-31
- **HU asociada**: HU-28

### CU-26: Consultar analítica de campañas
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M6 Noticias y campañas
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de comunicación.
  2. Existen publicaciones previas.
- **Flujo principal**:
  1. El actor selecciona una publicación.
  2. El sistema muestra métricas agregadas (vistas, lecturas, clics) por día.
  3. El actor compara el alcance entre publicaciones.
- **Flujos alternos**:
  - FA-1: Si la publicación no tiene datos suficientes, el sistema lo informa.
  - FA-2: Las métricas nunca exponen datos personales de los lectores.
- **Postcondiciones**:
  1. Analítica consultada.
- **RF asociado**: RF-32
- **HU asociada**: HU-29

---

## M7 Encuestas

### CU-27: Crear encuesta
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M7 Encuestas
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de encuestas.
- **Flujo principal**:
  1. El actor crea una encuesta con título y descripción.
  2. El actor agrega preguntas (selección única, múltiple o escala).
  3. El actor define si la encuesta es anónima.
  4. El actor previsualiza la encuesta.
  5. El actor publica la encuesta y el sistema congela su estructura.
- **Flujos alternos**:
  - FA-1: Si la encuesta no tiene preguntas, el sistema impide publicarla.
  - FA-2: Si la encuesta es anónima, el sistema advierte que no se podrá identificar a los respondientes.
- **Postcondiciones**:
  1. Encuesta publicada y habilitada para aplicación.
- **RF asociado**: RF-33
- **HU asociada**: HU-30

### CU-28: Aplicar encuesta
- **Actor primario**: Aprendiz
- **Módulo**: M7 Encuestas
- **Precondiciones**:
  1. La encuesta está publicada y el actor pertenece al segmento.
- **Flujo principal**:
  1. El actor recibe la invitación a responder la encuesta.
  2. El actor abre la encuesta y responde las preguntas.
  3. El sistema valida las respuestas obligatorias.
  4. El actor envía sus respuestas.
  5. El sistema registra la respuesta (sin identificador de usuario si es anónima).
- **Flujos alternos**:
  - FA-1: Si faltan respuestas obligatorias, el sistema las señala antes de enviar.
  - FA-2: Si el actor ya respondió y la encuesta no permite repetir, el sistema lo informa.
- **Postcondiciones**:
  1. Respuesta registrada según el modo de la encuesta.
- **RF asociado**: RF-34
- **HU asociada**: HU-31

### CU-29: Consultar resultados de encuesta
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M7 Encuestas
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de encuestas.
  2. La encuesta tiene respuestas registradas.
- **Flujo principal**:
  1. El actor selecciona la encuesta.
  2. El sistema muestra los resultados agregados por pregunta y segmento.
  3. El actor exporta los resultados para el informe.
- **Flujos alternos**:
  - FA-1: Si un segmento tiene menos respuestas que el mínimo configurado, el sistema oculta ese desglose para proteger el anonimato.
  - FA-2: Si no hay respuestas, el sistema lo informa.
- **Postcondiciones**:
  1. Resultados consultados y exportables.
- **RF asociado**: RF-35
- **HU asociada**: HU-32

---

## M8 Reuniones y agenda

### CU-30: Agendar reunión
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M8 Reuniones y agenda
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de agenda.
- **Flujo principal**:
  1. El actor crea una reunión con fecha, hora y lugar o enlace.
  2. El actor selecciona los convocados (personas o fichas).
  3. El sistema valida los datos y guarda la reunión.
  4. El sistema notifica a los convocados.
- **Flujos alternos**:
  - FA-1: Si la reunión se edita o cancela, el sistema notifica la actualización a los convocados.
  - FA-2: Si hay conflicto de horario con otra reunión del mismo organizador, el sistema advierte.
- **Postcondiciones**:
  1. Reunión agendada y convocados notificados.
- **RF asociado**: RF-36
- **HU asociada**: HU-33

### CU-31: Gestionar confirmaciones de reunión
- **Actor primario**: Instructor
- **Módulo**: M8 Reuniones y agenda
- **Precondiciones**:
  1. El actor fue convocado a una reunión.
- **Flujo principal**:
  1. El actor abre la invitación de la reunión.
  2. El actor confirma o rechaza su asistencia.
  3. El sistema registra la respuesta.
  4. El organizador ve el estado de confirmación actualizado.
- **Flujos alternos**:
  - FA-1: Si el actor cambia su respuesta, el sistema actualiza el estado.
  - FA-2: Si la reunión fue cancelada, el sistema deshabilita la confirmación.
- **Postcondiciones**:
  1. Estado de confirmación actualizado.
- **RF asociado**: RF-37
- **HU asociada**: HU-34

### CU-32: Enviar recordatorios de reunión
- **Actor primario**: Sistema
- **Módulo**: M8 Reuniones y agenda
- **Precondiciones**:
  1. Existe una reunión agendada con convocados sin confirmar.
- **Flujo principal**:
  1. El sistema identifica las reuniones próximas.
  2. El sistema identifica a los convocados sin confirmar.
  3. El sistema envía el recordatorio por el hub de notificaciones.
  4. El sistema registra el envío.
- **Flujos alternos**:
  - FA-1: Si la reunión se cancela, el sistema cancela los recordatorios pendientes.
  - FA-2: Si el convocado ya confirmó, el sistema lo excluye del recordatorio.
- **Postcondiciones**:
  1. Recordatorios enviados y registrados.
- **RF asociado**: RF-38
- **HU asociada**: HU-35

### CU-33: Registrar acta de reunión
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M8 Reuniones y agenda
- **Precondiciones**:
  1. La reunión se realizó.
  2. El actor tiene permisos sobre la reunión.
- **Flujo principal**:
  1. El actor abre la reunión y registra el acta (asistentes, temas, compromisos).
  2. El sistema guarda el acta asociada a la reunión.
  3. El sistema notifica a los convocados que el acta está disponible.
  4. El actor marca los compromisos como cumplidos cuando corresponde.
- **Flujos alternos**:
  - FA-1: Si el acta se edita después de publicada, el sistema conserva el historial de cambios.
  - FA-2: Si un convocado no asistió, el sistema lo refleja en la lista de asistentes.
- **Postcondiciones**:
  1. Acta registrada y consultable.
  2. Compromisos con seguimiento.
- **RF asociado**: RF-39
- **HU asociada**: HU-36

---

## M5 Informes

### CU-35: Generar informe consolidado periódico
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M5 Informes
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de informes.
  2. Existen datos registrados en el periodo.
- **Flujo principal**:
  1. El actor selecciona el periodo (semanal o mensual).
  2. El sistema consolida fichas, jornadas, participación de aprendices, publicaciones, encuestas y reuniones.
  3. El actor revisa el informe y lo exporta.
  4. El sistema registra la generación del informe.
- **Flujos alternos**:
  - FA-1: Si el periodo no tiene datos registrados, el sistema lo informa.
  - FA-2: Si hay actividades sin consolidar en el periodo, el sistema las excluye y lo advierte.
- **Postcondiciones**:
  1. Informe consolidado generado sin doble digitación.
- **RF asociado**: RF-41
- **HU asociada**: HU-38

### CU-36: Consultar tablero de indicadores
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M5 Informes
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de informes.
- **Flujo principal**:
  1. El actor accede al tablero y selecciona el periodo.
  2. El sistema muestra los indicadores operativos (participación por jornada, publicaciones, encuestas, reuniones y uso de la IA Local).
  3. El actor filtra por jornada o ficha.
  4. El sistema respeta el ámbito del rol en los datos mostrados.
- **Flujos alternos**:
  - FA-1: Si no hay datos del periodo, el sistema muestra el tablero vacío con un mensaje.
  - FA-2: Si el actor no tiene permisos sobre un ámbito, el sistema limita los datos a su alcance.
- **Postcondiciones**:
  1. Indicadores consultados y consistentes con los reportes exportables.
- **RF asociado**: RF-42
- **HU asociada**: HU-39

---

## M11 IA Local

### CU-37: Consultar la normativa del área con la IA Local
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M11 IA Local
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de uso de la IA Local.
  2. La base documental del área está indexada en la infraestructura del área.
- **Flujo principal**:
  1. El actor escribe la consulta sobre la normativa o un manual del área.
  2. El sistema ejecuta la consulta en la infraestructura del área, sin enviar la información a servicios externos.
  3. El sistema recupera los fragmentos pertinentes de la base indexada.
  4. El sistema redacta la respuesta con la referencia del documento y el fragmento de origen.
  5. El actor valida la respuesta contra la fuente y decide si la aplica.
  6. El sistema registra la consulta, la respuesta y la validación.
- **Flujos alternos**:
  - FA-1: Si la base indexada no contiene evidencia suficiente, el sistema lo indica y no redacta una respuesta afirmativa.
  - FA-2: Si la consulta incluye datos personales, el sistema la rechaza y lo reporta.
  - FA-3: Si el actor no tiene permisos, el sistema deniega el acceso y registra el intento.
- **Postcondiciones**:
  1. Respuesta citada a su fuente y validada por una persona del área.
  2. Consulta registrada para trazabilidad.
- **RF asociado**: RF-43
- **HU asociada**: HU-40

### CU-38: Clasificar un mensaje por tema y tono
- **Actor primario**: Sistema
- **Módulo**: M11 IA Local
- **Precondiciones**:
  1. Existe un mensaje entrante por clasificar.
  2. El clasificador está disponible en la infraestructura del área.
- **Flujo principal**:
  1. El sistema recibe el mensaje y lo normaliza.
  2. El sistema ejecuta la clasificación local por tema y por tono.
  3. El sistema etiqueta el mensaje con el tema y el tono asignados.
  4. El sistema guarda el mensaje clasificado junto con su resultado.
  5. El sistema registra la clasificación para auditoría.
- **Flujos alternos**:
  - FA-1: Si el mensaje no encaja en ninguna categoría, el sistema lo marca como no clasificado y lo deja en revisión manual.
  - FA-2: Si la inferencia local no está disponible, el sistema no envía el mensaje a servicios externos: lo deja pendiente y lo reporta.
- **Postcondiciones**:
  1. Mensaje con tema y tono, auditable y reproducible.
  2. Sin salida de datos a servicios externos.
- **RF asociado**: RF-44
- **HU asociada**: HU-41

### CU-39: Indexar la base documental local
- **Actor primario**: Responsable de la IA Local
- **Módulo**: M11 IA Local
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de administración de la IA Local.
  2. Los documentos a indexar son manuales y normativa del área, sin datos personales.
- **Flujo principal**:
  1. El actor selecciona los documentos del área que se incorporarán al índice.
  2. El sistema verifica que no contengan datos personales.
  3. El sistema procesa los documentos en la infraestructura del área: fragmentación y vectores.
  4. El sistema verifica que en ningún momento la información salió del equipo del área.
  5. El sistema registra cada documento indexado con su versión y su fecha.
- **Flujos alternos**:
  - FA-1: Si un documento contiene datos personales, el sistema lo rechaza y lo reporta al responsable.
  - FA-2: Si el procesamiento local no está disponible, el sistema detiene la indexación y lo informa; no se habilita un procesamiento remoto.
  - FA-3: Si un documento ya está indexado en otra versión, el sistema lo reindexa y conserva el historial de versiones.
- **Postcondiciones**:
  1. Base documental indexada dentro de la infraestructura del área.
  2. Registro de indexación auditable y sin datos personales.
- **RF asociado**: RF-45
- **HU asociada**: HU-42

### CU-40: Supervisar la base de conocimiento de la IA Local
- **Actor primario**: Responsable de la IA Local
- **Módulo**: M11 IA Local
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de supervisión de la IA Local.
  2. Existe al menos un documento indexado.
- **Flujo principal**:
  1. El actor abre la supervisión de la base de conocimiento.
  2. El sistema muestra los documentos indexados, su versión, su fecha y el estado de sus fragmentos y vectores.
  3. El actor revisa las consultas registradas y las respuestas dadas.
  4. El actor retira o corrige los documentos que no correspondan al área o que contengan datos personales.
  5. El sistema aplica el cambio y deja el registro de la intervención.
- **Flujos alternos**:
  - FA-1: Si se retira un documento, el sistema informa su efecto sobre las respuestas ya dadas y rehace el índice.
  - FA-2: Si una respuesta no tiene respaldo en la fuente indexada, el actor la marca para revisión y el sistema la registra como tal.
  - FA-3: Si el actor no tiene permisos, el sistema deniega el acceso y registra el intento.
- **Postcondiciones**:
  1. Base de conocimiento vigente, coherente con la normativa del área y sin datos personales.
  2. Intervenciones registradas para trazabilidad.
- **RF asociado**: RF-46
- **HU asociada**: HU-43

---

## Trazabilidad CU a RF (resumen)

| CU | RF | CU | RF |
|---|---|---|---|
| CU-01 | RF-01 | CU-19 | RF-23 |
| CU-02 | RF-02 | CU-20 | RF-24 |
| CU-03 | RF-03 | CU-21 | RF-25, RF-26 |
| CU-04 | RF-04 | CU-23 | RF-28 |
| CU-05 | RF-05 | CU-24 | RF-29 |
| CU-06 | RF-06, RF-07 | CU-25 | RF-30 |
| CU-07 | RF-08, RF-09 | CU-26 | RF-31, RF-32 |
| CU-08 | RF-10 | CU-27 | RF-33 |
| CU-09 | RF-11 | CU-28 | RF-34 |
| CU-18 | RF-22 | CU-29 | RF-35 |
| CU-30 | RF-36 | CU-31 | RF-37 |
| CU-32 | RF-38 | CU-33 | RF-39 |
| CU-35 | RF-41 | CU-36 | RF-42 |
| CU-37 | RF-43 | CU-38 | RF-44 |
| CU-39 | RF-45 | CU-40 | RF-46 |

## Casos de uso fuera del alcance (congelados)

Los siguientes casos de uso se retiraron del alcance del proyecto (reunión con el área de Bienestar al Aprendiz, 2026-10-27). Se conservan con su título original para no perder la trazabilidad ni el histórico; **no se reimplementan ni se renumeran**.

| CU retirado | Título original | Motivo del retiro |
|---|---|---|
| CU-10 | Crear evento de refrigerio | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-11 | Convocar aprendices | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-12 | Confirmar asistencia | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-13 | Ajustar cupos | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-14 | Registrar entrega de refrigerio | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-15 | Generar consolidado para cafetería | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-16 | Cerrar evento de refrigerio | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-17 | Consultar historial de entregas | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-22 | Programar recordatorios de evento | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |
| CU-34 | Generar planilla de entrega exportable | Módulo M1 (servicio de alimentación): fuera del alcance del proyecto |

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación del borrador a partir del ERS v0.1 |
| 0.2 | 2026-10-27 | Ajuste de alcance: se retiran CU-10 a CU-17, CU-22 y CU-34 (congelados) y se incorporan CU-37 a CU-40 para M11 IA Local. Actores y flujos de M4, M2 y M5 ajustados al alcance vigente. Totales: 30 CU y 31 HU referenciadas |
