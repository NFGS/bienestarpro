# Historias de Usuario (Borrador v0.2) — BienestarPro

**Estado:** Borrador v0.2 — derivado del ERS v0.2 y de los casos de uso v0.2. Alcance ajustado tras la reunión con el área de Bienestar al Aprendiz (2026-10-27). Pendiente de validación con las sesiones de discovery (Fase 0).

**Fecha:** 2026-10-27

**Convenciones:**
- Numeración `HU-01` a `HU-43`. Los identificadores no se renumeran: los retirados dejan hueco y los nuevos continúan la numeración.
- Formato: Como / Quiero / Para (INVEST).
- Criterios de aceptación en formato BDD (Dado / Cuando / Entonces), mínimo 3 por HU.
- Story points en escala Fibonacci (1, 2, 3, 5, 8).
- Cada HU referencia su CU padre (`02-casos-de-uso.md`) y su módulo.

**Totales del borrador:** 31 HU (8 módulos de gestión + IA Local); 108 story points.

---

## M4 Administración

### HU-01: Iniciar sesión en la plataforma

**Como** usuario de la plataforma
**Quiero** iniciar sesión con mis credenciales institucionales
**Para** acceder a las funciones que corresponden a mi rol y ámbito

#### Criterios de aceptación
1. **Dado** un usuario registrado y activo, **Cuando** ingresa credenciales válidas, **Entonces** el sistema crea la sesión y muestra el panel según su rol.
2. **Dado** un usuario con credenciales inválidas, **Cuando** intenta ingresar, **Entonces** el sistema muestra un error genérico sin revelar si el usuario existe.
3. **Dado** un usuario que supera el número configurable de intentos fallidos, **Cuando** intenta ingresar de nuevo, **Entonces** el sistema bloquea temporalmente la cuenta y lo informa.

#### Metadata
- **CU asociado**: CU-01
- **Módulo**: M4 Administración
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-02: Gestionar usuarios y roles

**Como** Superadmin
**Quiero** crear usuarios y asignarles roles con ámbito
**Para** que cada persona acceda solo a lo que le corresponde

#### Criterios de aceptación
1. **Dado** un Superadmin autenticado, **Cuando** asigna un rol con ámbito a un usuario, **Entonces** el sistema guarda el cambio y lo registra en la auditoría.
2. **Dado** un usuario sin permisos de administración, **Cuando** intenta asignar roles, **Entonces** el sistema rechaza la operación.
3. **Dado** un usuario inactivo, **Cuando** el Superadmin lo reactiva, **Entonces** el sistema permite asignarle roles nuevamente.

#### Metadata
- **CU asociado**: CU-02
- **Módulo**: M4 Administración
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-03: Administrar centros (multi-tenant)

**Como** Superadmin
**Quiero** crear y configurar centros con datos aislados
**Para** que cada centro opere de forma independiente y segura

#### Criterios de aceptación
1. **Dado** un Superadmin autenticado, **Cuando** crea un centro con sus datos, **Entonces** el sistema lo guarda y aplica el aislamiento de datos.
2. **Dado** dos centros existentes, **Cuando** un usuario de un centro intenta acceder a datos del otro, **Entonces** el sistema deniega el acceso.
3. **Dado** un centro con operación activa, **Cuando** el Superadmin intenta desactivarlo, **Entonces** el sistema advierte y solicita confirmación.

#### Metadata
- **CU asociado**: CU-03
- **Módulo**: M4 Administración
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-04: Consultar auditoría de acciones críticas

**Como** Superadmin
**Quiero** consultar el registro de acciones críticas con filtros
**Para** investigar incidentes y verificar el uso correcto del sistema

#### Criterios de aceptación
1. **Dado** un Superadmin autenticado, **Cuando** consulta la auditoría con filtros de fecha, usuario o tipo de acción, **Entonces** el sistema muestra los registros paginados.
2. **Dado** un registro de auditoría, **Cuando** cualquier usuario intenta editarlo o eliminarlo, **Entonces** el sistema lo impide.
3. **Dado** una consulta sin resultados, **Cuando** el Superadmin la ejecuta, **Entonces** el sistema informa que no hay registros para los filtros.

#### Metadata
- **CU asociado**: CU-04
- **Módulo**: M4 Administración
- **Story points**: 3
- **Prioridad**: Media

---

### HU-05: Configurar segundo factor (TOTP)

**Como** usuario con rol administrativo
**Quiero** configurar mi segundo factor TOTP
**Para** proteger mi cuenta con un nivel adicional de seguridad

#### Criterios de aceptación
1. **Dado** un usuario con rol que exige TOTP, **Cuando** accede a la configuración de seguridad, **Entonces** el sistema muestra el código QR de enrolamiento.
2. **Dado** un usuario que escaneó el código, **Cuando** ingresa el código de verificación correcto, **Entonces** el sistema activa el segundo factor.
3. **Dado** un usuario de administración sin TOTP configurado, **Cuando** intenta operar, **Entonces** el sistema le exige configurarlo antes de continuar.

#### Metadata
- **CU asociado**: CU-05
- **Módulo**: M4 Administración
- **Story points**: 3
- **Prioridad**: Alta

---

## M9 Fichas por jornada
### HU-06: Gestionar programas y fichas

**Como** Coordinación Bienestar
**Quiero** registrar programas y fichas con su jornada
**Para** mantener actualizado el directorio maestro del centro

#### Criterios de aceptación
1. **Dado** una coordinadora autenticada, **Cuando** crea una ficha con programa, jornada y fechas, **Entonces** el sistema la guarda y la muestra en el directorio.
2. **Dado** una ficha existente, **Cuando** se intenta crear otra igual para el mismo programa y jornada, **Entonces** el sistema advierte el posible duplicado.
3. **Dado** una ficha con eventos activos, **Cuando** se intenta desactivar, **Entonces** el sistema lo impide hasta cerrar los eventos.

#### Metadata
- **CU asociado**: CU-06
- **Módulo**: M9 Fichas por jornada
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-07: Gestionar aprendices e instructores

**Como** Coordinación Bienestar
**Quiero** registrar aprendices e instructores y asignarlos a las fichas
**Para** que las convocatorias y comunicaciones lleguen a las personas correctas

#### Criterios de aceptación
1. **Dado** una ficha existente, **Cuando** la coordinadora asigna aprendices, **Entonces** el sistema los muestra en el directorio de la ficha sin duplicados.
2. **Dado** un aprendiz retirado, **Cuando** se consulta su historial, **Entonces** el sistema conserva sus registros y lo excluye de convocatorias nuevas.
3. **Dado** un instructor asignado a una ficha, **Cuando** consulta el sistema, **Entonces** solo ve las fichas de su ámbito.

#### Metadata
- **CU asociado**: CU-07
- **Módulo**: M9 Fichas por jornada
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-08: Consultar directorio de fichas

**Como** Instructor
**Quiero** consultar el directorio de fichas con filtros por jornada y programa
**Para** encontrar rápidamente la información de mis grupos

#### Criterios de aceptación
1. **Dado** un instructor autenticado, **Cuando** consulta el directorio, **Entonces** el sistema muestra solo las fichas de su ámbito.
2. **Dado** el directorio abierto, **Cuando** se aplica un filtro por jornada o programa, **Entonces** el sistema actualiza los resultados.
3. **Dado** un instructor sin fichas asignadas, **Cuando** abre el directorio, **Entonces** el sistema muestra un mensaje informativo.

#### Metadata
- **CU asociado**: CU-08
- **Módulo**: M9 Fichas por jornada
- **Story points**: 2
- **Prioridad**: Media

---

### HU-09: Gestionar consentimientos de datos

**Como** Coordinación Bienestar
**Quiero** registrar y consultar el consentimiento de tratamiento de datos de cada aprendiz
**Para** cumplir la Ley 1581 de 2012 y proteger los datos personales

#### Criterios de aceptación
1. **Dado** un aprendiz en el directorio, **Cuando** la coordinadora registra su consentimiento con fecha y versión del aviso, **Entonces** el sistema lo guarda y lo hace consultable.
2. **Dado** un aprendiz sin consentimiento, **Cuando** se intenta incluirlo en notificaciones o procesos con datos personales, **Entonces** el sistema lo bloquea y lo reporta.
3. **Dado** un aprendiz que revoca su consentimiento, **Cuando** la coordinadora lo registra, **Entonces** el sistema lo excluye de los procesos correspondientes.

#### Metadata
- **CU asociado**: CU-09
- **Módulo**: M9 Fichas por jornada
- **Story points**: 3
- **Prioridad**: Alta

---

## M2 Notificaciones

### HU-20: Enviar notificación multicanal

**Como** sistema de notificaciones
**Quiero** enviar mensajes por correo, WhatsApp o push con fallback en cascada
**Para** que la información llegue por el canal disponible de cada persona

#### Criterios de aceptación
1. **Dado** un mensaje a enviar, **Cuando** el canal primario está disponible, **Entonces** el sistema lo envía y registra el estado.
2. **Dado** un fallo del canal primario, **Cuando** el sistema aplica la cascada, **Entonces** intenta el siguiente canal y registra cada intento.
3. **Dado** un mensaje no crítico en horario silencioso, **Cuando** se intenta enviar, **Entonces** el sistema lo pospone a la ventana permitida.

#### Metadata
- **CU asociado**: CU-18
- **Módulo**: M2 Notificaciones
- **Story points**: 8
- **Prioridad**: Alta

---

### HU-21: Gestionar plantillas de mensajes

**Como** Coordinación Bienestar
**Quiero** crear y versionar plantillas de mensajes con variables dinámicas
**Para** comunicar de forma consistente sin redactar cada mensaje

#### Criterios de aceptación
1. **Dado** una coordinadora autenticada, **Cuando** crea una plantilla con variables y la publica, **Entonces** el sistema la versiona y la deja disponible.
2. **Dado** una plantilla con variables no reconocidas, **Cuando** se intenta publicar, **Entonces** el sistema muestra el error y lo impide.
3. **Dado** una plantilla en uso, **Cuando** se edita, **Entonces** el sistema crea una nueva versión sin alterar los envíos ya realizados.

#### Metadata
- **CU asociado**: CU-19
- **Módulo**: M2 Notificaciones
- **Story points**: 3
- **Prioridad**: Media

---

### HU-22: Configurar preferencias de notificación

**Como** usuario de la plataforma
**Quiero** elegir mis canales preferidos y mi horario silencioso
**Para** recibir solo lo que me interesa y en momentos adecuados

#### Criterios de aceptación
1. **Dado** un usuario autenticado, **Cuando** configura sus canales y horario silencioso, **Entonces** el sistema guarda las preferencias y las aplica a los envíos siguientes.
2. **Dado** un usuario que desactiva todos los canales, **Cuando** guarda, **Entonces** el sistema advierte que no recibirá avisos no críticos.
3. **Dado** un aviso crítico en horario silencioso, **Cuando** se envía, **Entonces** el sistema lo entrega y registra la excepción.

#### Metadata
- **CU asociado**: CU-20
- **Módulo**: M2 Notificaciones
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-23: Aplicar límites anti-spam

**Como** sistema de notificaciones
**Quiero** aplicar límites de envío por usuario y canal
**Para** evitar la saturación de mensajes sin perder avisos críticos

#### Criterios de aceptación
1. **Dado** un usuario que supera el límite configurado, **Cuando** se generan más mensajes, **Entonces** el sistema los agrupa o pospone según la política.
2. **Dado** un aviso crítico, **Cuando** se alcanza el límite, **Entonces** el sistema lo envía igualmente y lo registra.
3. **Dado** un envío agrupado, **Cuando** el usuario lo recibe, **Entonces** el mensaje incluye los avisos agrupados de forma legible.

#### Metadata
- **CU asociado**: CU-20
- **Módulo**: M2 Notificaciones
- **Story points**: 3
- **Prioridad**: Media

---

### HU-24: Consultar acuses de entrega

**Como** Coordinación Bienestar
**Quiero** consultar el estado de cada notificación enviada
**Para** verificar quién recibió la información y actuar sobre los fallos

#### Criterios de aceptación
1. **Dado** un evento o publicación con envíos, **Cuando** la coordinadora consulta los acuses, **Entonces** el sistema muestra el estado de cada notificación.
2. **Dado** un envío fallido definitivo, **Cuando** se revisa su detalle, **Entonces** el sistema muestra el motivo y sugiere un canal alternativo.
3. **Dado** un filtro sin resultados, **Cuando** se aplica, **Entonces** el sistema informa que no hay envíos para el filtro.

#### Metadata
- **CU asociado**: CU-21
- **Módulo**: M2 Notificaciones
- **Story points**: 3
- **Prioridad**: Alta

---

## M10 Contactos de emergencia

### HU-26: Registrar contactos de emergencia

**Como** Coordinación Bienestar
**Quiero** registrar los contactos de emergencia de cada aprendiz con su consentimiento
**Para** actuar rápido ante una emergencia

#### Criterios de aceptación
1. **Dado** un aprendiz con consentimiento vigente, **Cuando** la coordinadora registra sus contactos, **Entonces** el sistema los guarda asociados a su ficha.
2. **Dado** un aprendiz sin consentimiento, **Cuando** se intenta registrar contactos, **Entonces** el sistema lo bloquea.
3. **Dado** un teléfono con formato inválido, **Cuando** se guarda, **Entonces** el sistema muestra el error y solicita corrección.

#### Metadata
- **CU asociado**: CU-23
- **Módulo**: M10 Contactos de emergencia
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-27: Consultar contactos de emergencia

**Como** Coordinación Bienestar
**Quiero** consultar los contactos de emergencia solo con rol autorizado y con auditoría
**Para** proteger datos sensibles y saber quién los consulta

#### Criterios de aceptación
1. **Dado** un rol autorizado, **Cuando** consulta los contactos de un aprendiz, **Entonces** el sistema los muestra y registra la lectura en la auditoría.
2. **Dado** un rol no autorizado, **Cuando** intenta consultar contactos, **Entonces** el sistema deniega el acceso y registra el intento.
3. **Dado** un aprendiz sin contactos registrados, **Cuando** se consulta, **Entonces** el sistema lo informa.

#### Metadata
- **CU asociado**: CU-24
- **Módulo**: M10 Contactos de emergencia
- **Story points**: 3
- **Prioridad**: Alta

---

## M6 Noticias y campañas
### HU-28: Publicar noticia o campaña

**Como** Coordinación Bienestar
**Quiero** publicar noticias y campañas segmentadas por ficha o jornada
**Para** que cada grupo reciba solo la información que le corresponde

#### Criterios de aceptación
1. **Dado** una coordinadora autenticada, **Cuando** publica una noticia para un segmento, **Entonces** solo ese segmento la recibe.
2. **Dado** una campaña programada, **Cuando** llega la fecha y hora, **Entonces** el sistema la publica automáticamente.
3. **Dado** una campaña programada, **Cuando** se cancela antes de su publicación, **Entonces** el sistema no la publica.

#### Metadata
- **CU asociado**: CU-25
- **Módulo**: M6 Noticias y campañas
- **Story points**: 5
- **Prioridad**: Media

---

### HU-29: Consultar analítica de campañas

**Como** Coordinación Bienestar
**Quiero** ver métricas de alcance y lectura de mis publicaciones
**Para** saber si la información está llegando

#### Criterios de aceptación
1. **Dado** una publicación con datos, **Cuando** la coordinadora consulta su analítica, **Entonces** el sistema muestra vistas, lecturas y clics agregados por día.
2. **Dado** dos publicaciones, **Cuando** se comparan, **Entonces** el sistema muestra el alcance de cada una.
3. **Dado** cualquier consulta de analítica, **Cuando** se muestran métricas, **Entonces** estas nunca exponen datos personales de los lectores.

#### Metadata
- **CU asociado**: CU-26
- **Módulo**: M6 Noticias y campañas
- **Story points**: 3
- **Prioridad**: Baja

---

## M7 Encuestas
### HU-30: Crear encuesta

**Como** Coordinación Bienestar
**Quiero** crear encuestas con preguntas y modo anónimo
**Para** recoger opiniones de los aprendices de forma ordenada

#### Criterios de aceptación
1. **Dado** una coordinadora autenticada, **Cuando** crea una encuesta con preguntas y la publica, **Entonces** el sistema congela su estructura y la habilita.
2. **Dado** una encuesta sin preguntas, **Cuando** se intenta publicar, **Entonces** el sistema lo impide.
3. **Dado** una encuesta marcada como anónima, **Cuando** se publica, **Entonces** el sistema advierte que no se podrá identificar a los respondientes.

#### Metadata
- **CU asociado**: CU-27
- **Módulo**: M7 Encuestas
- **Story points**: 3
- **Prioridad**: Media

---

### HU-31: Aplicar encuesta

**Como** Aprendiz
**Quiero** responder las encuestas desde mi celular
**Para** dar mi opinión de forma rápida y segura

#### Criterios de aceptación
1. **Dado** un aprendiz del segmento con encuesta publicada, **Cuando** responde y envía, **Entonces** el sistema registra la respuesta.
2. **Dado** una encuesta anónima, **Cuando** se registra la respuesta, **Entonces** el sistema no almacena identificador de usuario.
3. **Dado** un envío con preguntas obligatorias sin responder, **Cuando** se intenta enviar, **Entonces** el sistema las señala antes de continuar.

#### Metadata
- **CU asociado**: CU-28
- **Módulo**: M7 Encuestas
- **Story points**: 3
- **Prioridad**: Media

---

### HU-32: Consultar resultados de encuesta

**Como** Coordinación Bienestar
**Quiero** consultar y exportar los resultados agregados de las encuestas
**Para** tomar decisiones y alimentar el informe de investigación

#### Criterios de aceptación
1. **Dado** una encuesta con respuestas, **Cuando** la coordinadora consulta los resultados, **Entonces** el sistema muestra los agregados por pregunta y segmento.
2. **Dado** un segmento con menos respuestas que el mínimo configurado, **Cuando** se consultan resultados, **Entonces** el sistema oculta ese desglose.
3. **Dado** resultados consultados, **Cuando** se exportan, **Entonces** el archivo es apto para el informe.

#### Metadata
- **CU asociado**: CU-29
- **Módulo**: M7 Encuestas
- **Story points**: 3
- **Prioridad**: Media

---

## M8 Reuniones y agenda
### HU-33: Agendar reunión

**Como** Coordinación Bienestar
**Quiero** agendar reuniones con convocados y notificación automática
**Para** asegurar la asistencia sin perseguir a cada persona

#### Criterios de aceptación
1. **Dado** una coordinadora autenticada, **Cuando** agenda una reunión con convocados, **Entonces** el sistema la guarda y notifica a los convocados.
2. **Dado** una reunión agendada, **Cuando** se edita o cancela, **Entonces** el sistema notifica la actualización.
3. **Dado** un conflicto de horario del organizador, **Cuando** se agenda, **Entonces** el sistema advierte el conflicto.

#### Metadata
- **CU asociado**: CU-30
- **Módulo**: M8 Reuniones y agenda
- **Story points**: 3
- **Prioridad**: Media

---

### HU-34: Gestionar confirmaciones de reunión

**Como** Instructor
**Quiero** confirmar o rechazar mi asistencia a una reunión
**Para** que el organizador sepa quién asistirá

#### Criterios de aceptación
1. **Dado** un convocado a una reunión, **Cuando** confirma o rechaza, **Entonces** el sistema registra la respuesta y actualiza el estado.
2. **Dado** un convocado que cambia su respuesta, **Cuando** la actualiza, **Entonces** el sistema refleja el cambio.
3. **Dado** una reunión cancelada, **Cuando** el convocado intenta confirmar, **Entonces** el sistema deshabilita la confirmación.

#### Metadata
- **CU asociado**: CU-31
- **Módulo**: M8 Reuniones y agenda
- **Story points**: 2
- **Prioridad**: Baja

---

### HU-35: Enviar recordatorios de reunión

**Como** sistema de agenda
**Quiero** enviar recordatorios a los convocados sin confirmar
**Para** reducir las ausencias a las reuniones

#### Criterios de aceptación
1. **Dado** una reunión próxima con convocados sin confirmar, **Cuando** llega el momento configurado, **Entonces** el sistema envía el recordatorio y lo registra.
2. **Dado** un convocado que ya confirmó, **Cuando** se envían recordatorios, **Entonces** el sistema lo excluye.
3. **Dado** una reunión cancelada, **Cuando** había recordatorios pendientes, **Entonces** el sistema los cancela.

#### Metadata
- **CU asociado**: CU-32
- **Módulo**: M8 Reuniones y agenda
- **Story points**: 3
- **Prioridad**: Baja

---

### HU-36: Registrar acta de reunión

**Como** Coordinación Bienestar
**Quiero** registrar el acta de la reunión con asistentes y compromisos
**Para** dejar constancia y hacer seguimiento

#### Criterios de aceptación
1. **Dado** una reunión realizada, **Cuando** la coordinadora registra el acta, **Entonces** el sistema la guarda asociada a la reunión.
2. **Dado** un acta publicada, **Cuando** se edita, **Entonces** el sistema conserva el historial de cambios.
3. **Dado** un compromiso registrado, **Cuando** se marca como cumplido, **Entonces** el sistema actualiza su estado.

#### Metadata
- **CU asociado**: CU-33
- **Módulo**: M8 Reuniones y agenda
- **Story points**: 3
- **Prioridad**: Baja

---

## M5 Informes
### HU-38: Generar informe consolidado periódico

**Como** Coordinación Bienestar
**Quiero** generar informes semanales o mensuales sin doble digitación
**Para** reportar resultados con datos confiables

#### Criterios de aceptación
1. **Dado** el periodo seleccionado, **Cuando** la coordinadora genera el informe, **Entonces** el sistema consolida la información registrada del periodo (comunicación, población y satisfacción) y la muestra por jornada.
2. **Dado** un informe generado, **Cuando** se exporta, **Entonces** el archivo es comparable entre periodos.
3. **Dado** un periodo con eventos sin cerrar, **Cuando** se genera el informe, **Entonces** el sistema los excluye y lo advierte.

#### Metadata
- **CU asociado**: CU-35
- **Módulo**: M5 Informes
- **Story points**: 5
- **Prioridad**: Media

---

### HU-39: Consultar tablero de indicadores

**Como** Coordinación Bienestar
**Quiero** ver un tablero con los indicadores operativos del área
**Para** monitorear el desempeño sin armar reportes manuales

#### Criterios de aceptación
1. **Dado** datos del periodo seleccionado, **Cuando** la coordinadora abre el tablero, **Entonces** el sistema muestra los indicadores del periodo (comunicación, población y satisfacción) agrupados por jornada.
2. **Dado** el tablero abierto, **Cuando** se filtra por jornada o ficha, **Entonces** los indicadores se actualizan.
3. **Dado** un rol con ámbito limitado, **Cuando** consulta el tablero, **Entonces** el sistema limita los datos a su alcance.

#### Metadata
- **CU asociado**: CU-36
- **Módulo**: M5 Informes
- **Story points**: 5
- **Prioridad**: Media

---

## M11 IA Local

### HU-40: Consultar la normativa del área con la IA Local

**Como** Coordinación de Bienestar
**Quiero** consultar la normativa y los manuales del área con la IA Local
**Para** responder con la fuente a la que puedo remitir

#### Criterios de aceptación
1. **Dado** que el área ha cargado sus manuales y normativa en la base local, **Cuando** un funcionario pregunta algo del área, **Entonces** el asistente responde con la cita del documento del que proviene.
2. **Dado** que un documento tiene varias secciones, **Cuando** el asistente responde, **Entonces** la cita señala el fragmento exacto, no solo el archivo.
3. **Dado** que la consulta se hace en el equipo del área, **Cuando** termina, **Entonces** ni la pregunta ni la respuesta salen a un servicio externo.

#### Metadata
- **CU asociado**: CU-37
- **Módulo**: M11 IA Local
- **Story points**: 5
- **Prioridad**: Media

---

### HU-41: Clasificar mensajes por tema y tono

**Como** Coordinación de Bienestar
**Quiero** que los mensajes se clasifiquen por tema y tono
**Para** saber en qué se concentra la conversación del área

#### Criterios de aceptación
1. **Dado** que llega un mensaje sobre la operación del área, **Cuando** se clasifica, **Entonces** queda con un tema y un tono.
2. **Dado** que un mensaje es ambiguo, **Cuando** se clasifica, **Entonces** la clasificación queda pendiente de revisión humana, no se asigna por defecto.
3. **Dado** que se revisa una clasificación, **Cuando** se corrige, **Entonces** el cambio queda registrado para poder auditarlo.

#### Metadata
- **CU asociado**: CU-38
- **Módulo**: M11 IA Local
- **Story points**: 3
- **Prioridad**: Media

---

### HU-42: Indexar la base documental local

**Como** Coordinación de Bienestar
**Quiero** indexar la base documental local del área
**Para** que el asistente responda con base en nuestros documentos

#### Criterios de aceptación
1. **Dado** que el área tiene manuales y normativa en documentos, **Cuando** se indexa la base, **Entonces** cada documento queda dividido en fragmentos con su vector.
2. **Dado** que un documento contiene datos personales, **Cuando** se indexa, **Entonces** se excluye del índice.
3. **Dado** que se agrega un documento nuevo, **Cuando** se indexa, **Entonces** el índice queda actualizado sin intervención del área.

#### Metadata
- **CU asociado**: CU-39
- **Módulo**: M11 IA Local
- **Story points**: 5
- **Prioridad**: Media

---

### HU-43: Administrar la base de conocimiento de la IA Local

**Como** Coordinación de Bienestar
**Quiero** administrar la base de conocimiento de la IA Local
**Para** mantenerla vigente y auditable

#### Criterios de aceptación
1. **Dado** que el responsable designa un documento o lo retira, **Cuando** actualiza la base, **Entonces** el índice refleja el cambio en la siguiente consulta.
2. **Dado** que se revisan las consultas del asistente, **Cuando** una respuesta no sirve, **Entonces** se puede quitar el documento de la base.
3. **Dado** que la base documental está bajo control del área, **Cuando** se audita, **Entonces** se puede revisar qué documentos y qué consultas hubo.

#### Metadata
- **CU asociado**: CU-40
- **Módulo**: M11 IA Local
- **Story points**: 3
- **Prioridad**: Media

---

## Resumen de story points por módulo

| Módulo | HU | Story points |
|---|---|---|
| M4 Administración | HU-01 a HU-05 | 17 |
| M9 Fichas por jornada | HU-06 a HU-09 | 13 |
| M2 Notificaciones | HU-20 a HU-24 | 18 |
| M10 Contactos de emergencia | HU-26, HU-27 | 6 |
| M6 Noticias y campañas | HU-28, HU-29 | 8 |
| M7 Encuestas | HU-30 a HU-32 | 9 |
| M8 Reuniones y agenda | HU-33 a HU-36 | 11 |
| M5 Informes | HU-38, HU-39 | 10 |
| M11 IA Local | HU-40 a HU-43 | 16 |
| **Total** | **31 HU** | **108** |

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación del borrador a partir del ERS y los CU v0.1 |
