# Casos de Uso — BienestarPro (Borrador v0.3)

**Estado:** Borrador v0.3 — derivado del ERS borrador v0.3 (`01-ers-borrador-v0.1.md`). Pendiente de validación con las sesiones de discovery (Fase 0) y, para los módulos opcionales, con el área de Bienestar al Aprendiz.

**Fecha:** 2026-10-30

**Convenciones:**
- Numeración `CU-NN` consecutiva y sin huecos. Los identificadores no se renumeran: los CU que la v0.2 tenía congelados (CU-10 a CU-17, CU-22 y CU-34) recuperan su identificador y su texto originales en M1, y los nuevos continúan la serie desde CU-41.
- Naming: verbo en infinitivo + sustantivo (regla SENA).
- Actores en sustantivo singular.
- Cada CU referencia su RF (ERS §4) y su HU (`03-historias-usuario.md`).
- Los CU de este borrador se derivan de documentos de proyecto (SPEC, ERS, matriz inicial, ADR); las sesiones de discovery pueden ajustar flujos y actores.
- Los CU nuevos (CU-41 en adelante) separan los **flujos alternos** (FA: caminos válidos distintos del principal) de las **excepciones** (EX: fallos o rechazos que impiden completar el caso de uso). Los CU anteriores agrupan ambos en FA.
- Los CU de los módulos opcionales llevan la etiqueta «opcional, posterior al MVP» y solo están disponibles en los centros donde el módulo está activo (RF-47). Las líneas «Adición v0.3» son flujos nuevos que recogen SEG-08 (M1) y la activación por centro; el resto de los CU recuperados es el texto original.

**Totales:** las cifras vigentes (módulos, RF, CU, HU y RNF) se leen solo en ERS §11.

**Módulos cubiertos:** M4 Administración, M9 Fichas por jornada, M1 Servicio de alimentación (opcional), M2 Notificaciones, M10 Contactos de emergencia, M6 Noticias y campañas, M7 Encuestas, M8 Reuniones y agenda, M5 Informes, M11 IA Local y M3 Control de equipos portátiles en portería (opcional).

> **Nota de alcance (v0.3).** El producto tiene once módulos: el MVP de nueve y, como módulos opcionales posteriores al MVP, M1 y M3 (ADR-0019, que reemplaza parcialmente al ADR-0018). Los CU de M1 que la v0.2 tenía congelados vuelven como casos de uso vigentes de un módulo opcional. CU-41 a CU-45 cubren los requisitos nuevos de M4 (RF-47 y RF-48) y CU-46 a CU-53 los de M3 (RF-49 a RF-57, hipótesis a la espera del diagnóstico de portería). La v0.3 corrige además la trazabilidad con el ERS: RF-25 → CU-20, RF-31 → CU-25, RF-45 → CU-37 y CU-38, y RF-46 → CU-39 y CU-40.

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
  - FA-3: Si la cuenta está bloqueada por intentos fallidos de contraseña o de código TOTP, el sistema informa el bloqueo temporal, no permite el acceso y registra el bloqueo en la auditoría.
  - FA-4: Si la cuenta tiene una contraseña temporal (primer ingreso), el sistema exige el cambio de contraseña (CU-44) antes de abrir el panel.
- **Postcondiciones**:
  1. Sesión activa con rol y ámbito asignados, renovable sin pedir de nuevo las credenciales (CU-43).
  2. El acceso queda registrado en la auditoría.
- **RF asociado**: RF-01, RF-48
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
  1. El actor abre la interfaz «Centros» y consulta la lista de centros con su código corto.
  2. El actor crea un centro o selecciona uno existente.
  3. El actor configura los datos del centro (nombre, código corto, regional, parámetros operativos).
  4. El sistema guarda la configuración y aplica el aislamiento de datos del centro.
  5. El sistema registra la operación en la auditoría.
- **Flujos alternos**:
  - FA-1: Si el nombre del centro ya existe, el sistema solicita confirmación o corrección.
  - FA-2: Si el actor intenta desactivar un centro con operación activa, el sistema advierte y solicita confirmación.
  - FA-3: Si el código corto ya existe en otro centro, el sistema lo rechaza y solicita otro.
  - FA-4: Si el actor no es Superadmin, el sistema no muestra la interfaz de centros y rechaza la creación y la edición.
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
  1. El actor define los filtros de consulta (fecha, usuario, tipo de acción, módulo).
  2. El sistema consulta los registros de auditoría.
  3. El sistema muestra los resultados paginados.
  4. El actor exporta o revisa el detalle de un registro.
- **Flujos alternos**:
  - FA-1: Si no hay registros para los filtros, el sistema informa que no hay resultados.
  - FA-2: Si el actor intenta editar o eliminar un registro, el sistema lo impide (solo lectura).
  - FA-3: Los tipos de acción incluyen los de los módulos activos del centro (por ejemplo, el cambio de estado de un módulo, los ajustes de cupos de M1 y las operaciones de portería de M3).
  - FA-4: Si el actor es Coordinación Bienestar, el sistema limita los registros a los de su centro.
- **Postcondiciones**:
  1. Consulta realizada sin alterar los registros.
- **RF asociado**: RF-04, RF-56
- **HU asociada**: HU-04, HU-57

### CU-05: Configurar segundo factor (TOTP)
- **Actor primario**: Usuario
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El usuario tiene sesión activa.
  2. El rol del usuario exige TOTP (administración; portería, cuando M3 está activo).
- **Flujo principal**:
  1. El usuario accede a la configuración de seguridad.
  2. El sistema muestra el código QR de enrolamiento.
  3. El usuario escanea el código con su aplicación TOTP.
  4. El usuario ingresa el código generado para verificar.
  5. El sistema valida y activa el segundo factor.
- **Flujos alternos**:
  - FA-1: Si el código de verificación es inválido, el sistema muestra error y permite reintentar.
  - FA-2: Si el usuario pierde el dispositivo, solicita el reinicio del segundo factor al Superadmin (CU-45), que queda auditado.
- **Postcondiciones**:
  1. Segundo factor activo para el usuario.
  2. Enrolamiento auditado.
- **RF asociado**: RF-05
- **HU asociada**: HU-05

### CU-41: Activar y desactivar módulos de un centro
- **Actor primario**: Superadmin
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El actor tiene sesión activa como Superadmin, con el segundo factor verificado.
  2. Existe el centro objetivo.
  3. El módulo está disponible en el despliegue (`MODULES_AVAILABLE`).
- **Flujo principal**:
  1. El actor abre la interfaz «Centros» y selecciona el centro.
  2. El sistema muestra los módulos con su estado efectivo (activo, inactivo o no disponible), si son núcleo y de qué otros módulos dependen.
  3. El actor elige un módulo opcional y cambia su estado.
  4. El sistema pide confirmación y, al desactivar, indica que los datos se conservan.
  5. El actor confirma.
  6. El sistema valida las reglas: el módulo no es núcleo y sus dependencias (al activar) o sus dependientes activos (al desactivar) lo permiten.
  7. El sistema guarda el estado del módulo para ese centro y recalcula el estado efectivo.
  8. El sistema registra el cambio en la auditoría (`center_module.enabled` o `center_module.disabled`, con el centro, la clave y el usuario).
  9. El sistema muestra el nuevo estado.
- **Flujos alternos**:
  - FA-1: Si el actor cancela la confirmación, el sistema no cambia nada.
  - FA-2: Al desactivar un módulo, el sistema omite al centro en los planificadores del módulo (por ejemplo, los recordatorios de reuniones), entrega los avisos que ya estaban encolados y deja de incluir la sección del módulo en los informes; al reactivarlo restaura el funcionamiento y los datos sin duplicar envíos.
  - FA-3: Si el centro no tiene un estado guardado para el módulo, el sistema muestra como estado efectivo el valor por defecto del registro.
- **Excepciones**:
  - EX-1: Si el módulo es núcleo (M4, M9 o M2), el sistema rechaza la desactivación con un mensaje en español.
  - EX-2: Si activar el módulo exige otro que está inactivo, o desactivarlo afectaría a módulos activos que dependen de él, el sistema rechaza el cambio y nombra el módulo que bloquea.
  - EX-3: Si el módulo no está disponible en el despliegue, el sistema rechaza la activación e indica que no está disponible.
  - EX-4: Si el actor no es Superadmin (por ejemplo, Coordinación), el sistema responde `403`; Coordinación solo puede consultar el estado de su propio centro (CU-42).
  - EX-5: Si el centro objetivo no existe, el sistema responde que no se encontró.
- **Postcondiciones**:
  1. El estado del módulo en el centro queda actualizado y visible para sus usuarios en 30 segundos o menos.
  2. Los datos del módulo se conservan íntegros, esté activo o inactivo.
  3. Con el módulo inactivo, todo acceso a sus endpoints responde `403` con `MODULE_DISABLED` (`404` en los endpoints públicos).
  4. El cambio queda auditado.
- **RF asociado**: RF-47
- **HU asociada**: HU-44

### CU-42: Consultar los módulos activos del centro
- **Actor primario**: Usuario
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El actor tiene sesión activa.
  2. El actor pertenece a un centro (el caso del Superadmin, que no pertenece a uno, se trata en FA-3).
- **Flujo principal**:
  1. El sistema carga el estado de los módulos del centro del actor al iniciar sesión.
  2. El sistema muestra en el menú, y habilita en las rutas, solo los módulos activos.
  3. Si el actor es Coordinación, abre la lista de módulos de su centro.
  4. El sistema muestra, para cada módulo, su nombre, si es núcleo y si está activo, sin controles para cambiarlo.
- **Flujos alternos**:
  - FA-1: Si el actor abre la ruta de un módulo inactivo (por ejemplo, un enlace guardado), el sistema no la muestra y lo lleva al inicio con un aviso amable.
  - FA-2: Si una petición responde `MODULE_DISABLED` porque un módulo se desactivó durante la sesión, el sistema vuelve a cargar el estado, actualiza el menú y muestra un aviso amable en lugar de un error técnico.
  - FA-3: Si el actor es Superadmin, que no pertenece a un centro, el sistema le muestra los módulos disponibles del despliegue y el estado por centro en la interfaz «Centros» (CU-41); el comportamiento definitivo está por confirmar (ERS §8, pregunta 12).
- **Excepciones**:
  - EX-1: Si no se puede cargar el estado de los módulos, el sistema avisa, reintenta y entretanto no habilita las rutas de módulos opcionales.
  - EX-2: Si Coordinación intenta cambiar el estado de un módulo, el sistema lo impide (solo lectura).
  - EX-3: Si el actor consulta el estado de otro centro, el sistema no lo devuelve (aislamiento entre centros).
- **Postcondiciones**:
  1. El menú y las rutas coinciden con los módulos activos del centro.
  2. El servidor sigue siendo la barrera: ocultar un módulo en la interfaz no sustituye el rechazo `MODULE_DISABLED`.
- **RF asociado**: RF-47
- **HU asociada**: HU-45

### CU-43: Renovar y cerrar la sesión
- **Actor primario**: Usuario
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El actor inició sesión (CU-01) y tiene una sesión vigente.
- **Flujo principal**:
  1. El actor trabaja con la sesión iniciada; el acceso dura poco.
  2. Cuando el acceso vence, el sistema solicita uno nuevo con el token de renovación del navegador, sin intervención del actor.
  3. El sistema valida el token de renovación, lo reemplaza por uno nuevo (rotación) e invalida el anterior.
  4. El sistema emite un nuevo acceso y el trabajo del actor continúa sin pedirle de nuevo sus credenciales.
  5. Al terminar, el actor elige «Cerrar sesión».
  6. El sistema invalida en el servidor el token de renovación, descarta el acceso del navegador y muestra la pantalla de ingreso.
- **Flujos alternos**:
  - FA-1: Si el actor deja de usar el sistema hasta que el token de renovación vence, el sistema le pide iniciar sesión de nuevo (CU-01).
  - FA-2: Si el actor cierra sesión, el token de renovación deja de servir de inmediato.
- **Excepciones**:
  - EX-1: Si se presenta un token de renovación que ya fue rotado, el sistema revoca la sesión, exige iniciar sesión de nuevo y registra el evento en la auditoría.
  - EX-2: Si el token de renovación es inválido o fue revocado (por ejemplo, por un cambio de contraseña o un reinicio del segundo factor), el sistema informa que la sesión terminó y lleva al actor a la pantalla de ingreso.
  - EX-3: Si se supera el límite de intentos de renovación, el sistema la rechaza temporalmente.
  - EX-4: Si el cierre de sesión no puede contactar con el servidor, el sistema descarta el acceso local, informa que el cierre se completará al recuperar la conexión y lo reintenta.
- **Postcondiciones**:
  1. La sesión se renueva sin pedir credenciales mientras haya actividad dentro del plazo.
  2. Tras cerrar sesión, el token de renovación no permite acceder.
  3. Los eventos de seguridad (reutilización y revocación) quedan auditados.
- **RF asociado**: RF-48
- **HU asociada**: HU-46

### CU-44: Cambiar la contraseña en el primer ingreso
- **Actor primario**: Usuario
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. La cuenta fue creada con una contraseña temporal y tiene la marca de cambio obligatorio.
  2. El actor conoce su contraseña temporal.
- **Flujo principal**:
  1. El actor ingresa con su contraseña temporal (CU-01).
  2. El sistema detecta la marca de cambio obligatorio y muestra solo la pantalla de cambio de contraseña.
  3. El actor escribe la contraseña actual, la nueva y la confirmación.
  4. El sistema valida que la nueva contraseña cumpla la política vigente y sea distinta de la temporal.
  5. El sistema guarda la nueva contraseña (almacenada como hash), quita la marca de cambio obligatorio y revoca las sesiones anteriores del actor.
  6. El sistema registra el cambio en la auditoría, sin incluir la contraseña.
  7. El sistema abre el panel según el rol del actor.
- **Flujos alternos**:
  - FA-1: Si el rol del actor exige segundo factor y aún no lo tiene configurado, el sistema lo lleva a configurarlo (CU-05) antes de abrir el panel.
- **Excepciones**:
  - EX-1: Si la confirmación no coincide con la nueva contraseña, el sistema lo señala y no cambia nada.
  - EX-2: Si la nueva contraseña no cumple la política o es igual a la temporal, el sistema explica qué debe corregir y no la cambia.
  - EX-3: Si la contraseña actual es incorrecta, el sistema cuenta el intento fallido para el bloqueo temporal (RF-48) y no cambia nada.
  - EX-4: Si el actor intenta usar otra función antes de cambiar la contraseña, el sistema se lo impide y lo devuelve a la pantalla de cambio.
- **Postcondiciones**:
  1. La cuenta queda sin marca de cambio obligatorio y la contraseña temporal deja de servir.
  2. Las sesiones anteriores quedan revocadas.
  3. El cambio queda auditado.
- **RF asociado**: RF-48
- **HU asociada**: HU-47

### CU-45: Reiniciar el segundo factor de un usuario
- **Actor primario**: Superadmin
- **Módulo**: M4 Administración
- **Precondiciones**:
  1. El actor tiene sesión activa como Superadmin, con el segundo factor verificado.
  2. El usuario afectado tiene el segundo factor activo y comunicó la pérdida de su dispositivo; la verificación de su identidad se hace fuera del sistema (procedimiento por definir).
- **Flujo principal**:
  1. El actor busca al usuario en la lista de usuarios.
  2. El actor elige «Reiniciar segundo factor» y escribe el motivo.
  3. El sistema pide confirmación e indica que el usuario deberá configurar el segundo factor de nuevo.
  4. El actor confirma.
  5. El sistema elimina el secreto TOTP del usuario, desactiva su segundo factor y revoca sus sesiones.
  6. El sistema registra en la auditoría quién reinició el factor, de quién, cuándo y por qué.
  7. El sistema confirma el reinicio al actor.
- **Flujos alternos**:
  - FA-1: En su siguiente ingreso, el usuario debe configurar de nuevo el segundo factor (CU-05) antes de operar.
  - FA-2: Si el actor cancela la confirmación, el sistema no cambia nada.
- **Excepciones**:
  - EX-1: Si el actor no es Superadmin, el sistema responde `403`.
  - EX-2: Si el usuario no tiene el segundo factor activo, el sistema informa que no hay nada que reiniciar.
  - EX-3: Si el actor intenta reiniciar su propio segundo factor, el sistema lo rechaza y exige a otro Superadmin (propuesta; el procedimiento para el último Superadmin está por definir, ERS §8, pregunta 14).
- **Postcondiciones**:
  1. El usuario queda sin segundo factor activo hasta que lo configure de nuevo.
  2. Las sesiones del usuario quedan revocadas.
  3. La operación queda auditada.
- **RF asociado**: RF-48
- **HU asociada**: HU-48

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
  - FA-2: Si M1 está activo en el centro y la ficha tiene eventos de refrigerio activos, el sistema impide desactivarla hasta cerrarlos.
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

## M1 Servicio de alimentación (opcional, posterior al MVP)

> **Módulo opcional, posterior al MVP.** Casos de uso recuperados de la v0.1 del documento (commit `23e160d`) con su identificador y su texto originales: la v0.2 solo conservó sus títulos en una tabla de congelados. CU-22 y CU-34 se listaban bajo M2 y M5; por su objeto, el evento de refrigerio, se agrupan aquí. Respecto del original, la v0.3 cambia solo el módulo y añade las líneas «Adición v0.3» (SEG-08 y activación por centro).

### CU-10: Crear evento de refrigerio
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos sobre el centro.
  2. Existen fichas activas con aprendices.
- **Flujo principal**:
  1. El actor crea un evento con fecha, jornada y fichas convocadas.
  2. El sistema calcula los cupos según las reglas configuradas.
  3. El actor revisa el consolidado de cupos y ajusta si es necesario.
  4. El actor publica el evento.
  5. El sistema activa el evento y dispara la convocatoria.
- **Flujos alternos**:
  - FA-1: Si no hay fichas seleccionadas, el sistema impide publicar el evento.
  - FA-2: Si el cálculo de cupos no coincide con lo esperado, el actor ajusta cupos (CU-13) antes de publicar.
- **Postcondiciones**:
  1. Evento activo con cupos calculados y reglas registradas.
  2. Convocatoria disparada.
- **RF asociado**: RF-12, RF-13
- **HU asociada**: HU-10, HU-11

### CU-11: Convocar aprendices
- **Actor primario**: Sistema
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. Existe un evento publicado.
  2. Los aprendices convocados tienen consentimiento vigente.
- **Flujo principal**:
  1. El sistema identifica los aprendices de las fichas del evento.
  2. El sistema genera la convocatoria con enlace o código de confirmación.
  3. El sistema envía la convocatoria por el hub de notificaciones según preferencias.
  4. El sistema registra convocados, notificados y confirmados.
- **Flujos alternos**:
  - FA-1: Si un canal falla, el hub aplica la cascada de fallback (CU-18).
  - FA-2: Si un aprendiz no tiene consentimiento, el sistema lo excluye de la convocatoria y lo reporta.
- **Postcondiciones**:
  1. Convocatoria enviada y registrada.
  2. Consolidado del evento actualizado.
- **RF asociado**: RF-14
- **HU asociada**: HU-12

### CU-12: Confirmar asistencia
- **Actor primario**: Aprendiz
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El aprendiz recibió la convocatoria.
  2. La ventana de confirmación está abierta.
- **Flujo principal**:
  1. El aprendiz abre el enlace o ingresa el código de la convocatoria.
  2. El sistema muestra el detalle del evento (fecha, jornada, lugar).
  3. El aprendiz confirma o rechaza su asistencia.
  4. El sistema registra la respuesta y actualiza el consolidado.
- **Flujos alternos**:
  - FA-1: Si la ventana de confirmación venció, el sistema informa que el plazo terminó.
  - FA-2: Si el aprendiz cambia su respuesta dentro de la ventana, el sistema actualiza el registro.
  - FA-3 (Adición v0.3, ADR-0019): Si M1 no está activo para el centro del evento, el enlace público responde que no existe (`404`) sin revelar el centro.
  - FA-4 (Adición v0.3, SEG-08): Si el aprendiz ya figura como «entregado», la confirmación posterior no cambia su estado.
- **Postcondiciones**:
  1. Respuesta registrada en el evento.
  2. Consolidado actualizado en tiempo real.
- **RF asociado**: RF-15
- **HU asociada**: HU-13

### CU-13: Ajustar cupos
- **Actor primario**: Auxiliar Bienestar
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de operación.
  2. Existe un evento en borrador o activo.
- **Flujo principal**:
  1. El actor selecciona el evento y el ítem de cupo a ajustar.
  2. El actor ingresa el nuevo valor y el motivo del ajuste.
  3. El sistema valida el cambio y recalcula el consolidado.
  4. El sistema registra el ajuste en la auditoría.
- **Flujos alternos**:
  - FA-1: Si el nuevo valor es menor a las entregas ya registradas, el sistema advierte y solicita confirmación.
  - FA-2: Si el actor no tiene permiso, el sistema rechaza la operación.
- **Postcondiciones**:
  1. Cupo ajustado con motivo auditado.
  2. Consolidado recalculado.
- **RF asociado**: RF-16
- **HU asociada**: HU-14

### CU-14: Registrar entrega de refrigerio
- **Actor primario**: Auxiliar Bienestar
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de operación.
  2. Existe un evento activo en la jornada actual.
- **Flujo principal**:
  1. El actor abre el modo de entrega del evento.
  2. El actor escanea el QR del aprendiz.
  3. El sistema valida el código, el derecho y el estado de confirmación.
  4. El sistema registra la entrega y muestra la confirmación visual.
  5. El actor repite el proceso con cada aprendiz.
- **Flujos alternos**:
  - FA-1: Si el QR ya fue usado en el evento, el sistema muestra el motivo del rechazo.
  - FA-2: Si el aprendiz no tiene derecho o no confirmó, el sistema muestra la advertencia correspondiente y permite continuar solo con autorización.
  - FA-3: Si no hay conexión, el sistema registra la entrega localmente y la sincroniza al recuperar la red.
  - FA-4: Si el aprendiz no tiene QR disponible, el actor registra la entrega manual buscando por documento o nombre, con motivo obligatorio.
  - FA-5 (Adición v0.3, SEG-08): Un aprendiz tiene como máximo una entrega por evento; si ya existe, el sistema rechaza la segunda sin crear otro registro, aun si dos entregas llegan a la vez.
- **Postcondiciones**:
  1. Entrega registrada y auditada.
  2. Consolidado del evento actualizado.
- **RF asociado**: RF-17, RF-18
- **HU asociada**: HU-15, HU-16

### CU-15: Generar consolidado para cafetería
- **Actor primario**: Cafetería
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El actor tiene sesión activa con rol de cafetería.
  2. Existen eventos activos para el día siguiente.
- **Flujo principal**:
  1. El actor consulta el consolidado del día.
  2. El sistema muestra las cantidades por jornada y evento, con los ajustes y confirmaciones vigentes.
  3. El actor marca la preparación del consolidado.
  4. El sistema registra la marca de preparación.
- **Flujos alternos**:
  - FA-1: Si el consolidado cambia después de marcado, el sistema notifica la actualización a la cafetería.
  - FA-2: Si no hay eventos para el día, el sistema muestra el consolidado vacío.
- **Postcondiciones**:
  1. Consolidado consultado y preparación marcada.
- **RF asociado**: RF-19
- **HU asociada**: HU-17

### CU-16: Cerrar evento de refrigerio
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos sobre el centro.
  2. El evento está activo y la jornada terminó.
- **Flujo principal**:
  1. El actor selecciona el evento y solicita el cierre.
  2. El sistema calcula planificados, entregados, no reclamados y porcentaje de desperdicio.
  3. El sistema genera el reporte de cierre.
  4. El actor confirma el cierre.
  5. El sistema bloquea nuevas entregas del evento.
- **Flujos alternos**:
  - FA-1: Si hay entregas pendientes de sincronización offline, el sistema espera la sincronización antes de cerrar.
  - FA-2: Si el actor intenta cerrar un evento sin jornada terminada, el sistema advierte y solicita confirmación.
- **Postcondiciones**:
  1. Evento cerrado con reporte de cierre.
  2. Datos disponibles para informes.
- **RF asociado**: RF-20
- **HU asociada**: HU-18

### CU-17: Consultar historial de entregas
- **Actor primario**: Aprendiz
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El actor tiene sesión activa.
- **Flujo principal**:
  1. El actor accede a su historial de entregas.
  2. El sistema muestra los eventos con fecha, estado y resultado.
  3. El actor consulta el detalle de una entrega.
- **Flujos alternos**:
  - FA-1: Si un rol autorizado consulta el historial de otro aprendiz, el sistema registra la lectura en la auditoría.
  - FA-2: Si no hay entregas registradas, el sistema muestra el historial vacío.
- **Postcondiciones**:
  1. Historial consultado según el ámbito del rol.
- **RF asociado**: RF-21
- **HU asociada**: HU-19

### CU-22: Programar recordatorios de evento
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos sobre el evento.
  2. Existe un evento activo con convocados sin confirmar.
- **Flujo principal**:
  1. El actor configura los momentos de recordatorio (por ejemplo, 24 horas y 2 horas antes).
  2. El sistema programa los recordatorios.
  3. En cada momento, el sistema identifica a los convocados sin confirmar.
  4. El sistema envía el recordatorio y registra el envío.
- **Flujos alternos**:
  - FA-1: Si el evento se cancela, el sistema cancela los recordatorios pendientes.
  - FA-2: Si un convocado confirma antes del recordatorio, el sistema lo excluye del envío.
  - FA-3 (Adición v0.3, ADR-0019): Si M1 está inactivo para el centro, el planificador omite el evento; los avisos ya encolados se entregan y, al reactivar el módulo, los recordatorios vencidos no se duplican.
- **Postcondiciones**:
  1. Recordatorios programados y enviados según configuración.
- **RF asociado**: RF-27
- **HU asociada**: HU-25

### CU-34: Generar planilla de entrega exportable
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Precondiciones**:
  1. El actor tiene sesión activa con permisos de informes.
  2. Existe un evento con datos de entrega.
- **Flujo principal**:
  1. El actor selecciona el evento.
  2. El sistema genera la planilla (convocados, confirmados, entregados).
  3. El actor exporta la planilla en PDF o Excel.
  4. El sistema registra la exportación.
- **Flujos alternos**:
  - FA-1: Si el evento aún está activo, el sistema advierte que la planilla es preliminar.
  - FA-2: Si no hay datos de entrega, el sistema genera la planilla con los convocados.
  - FA-3 (Adición v0.3, ADR-0019): La planilla solo está disponible con M1 activo en el centro, aunque M5 esté activo; con M1 inactivo el sistema responde `MODULE_DISABLED`.
- **Postcondiciones**:
  1. Planilla exportada y consistente con los datos del evento.
- **RF asociado**: RF-40
- **HU asociada**: HU-37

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
  3. Si es anónima, la encuesta está cerrada y alcanza k ≥ 5 respuestas.
- **Flujo principal**:
  1. El actor selecciona la encuesta.
  2. Si es anónima y sigue abierta, el sistema informa que debe cerrarla.
  3. El actor cierra la encuesta; el sistema lo confirma y lo audita.
  4. El sistema muestra los resultados agregados por pregunta y por segmento.
  5. El actor exporta los resultados para el informe.
- **Flujos alternos**:
  - FA-1: Si la encuesta anónima no alcanza k ≥ 5 respuestas, no se muestra ningún agregado (ni global ni por ficha).
  - FA-2: Si un segmento queda por debajo de k, sus respuestas se fusionan con el grupo visible más pequeño en «Otros»; nunca se publica el segmento aislado ni se permite deducirlo por resta.
  - FA-3: Si no hay respuestas, el sistema lo informa.
- **Postcondiciones**:
  1. Encuesta cerrada; resultados consultados y exportables solo si cumplen el umbral.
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
  - FA-3: Si un módulo opcional está inactivo para el centro, el sistema omite su sección del informe; con M1 activo, incluye también los eventos, las entregas, los no reclamados y el desperdicio.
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
  - FA-3: Si un módulo opcional está inactivo para el centro, el sistema omite sus indicadores; con M1 activo, muestra también entregas, no reclamados y desperdicio.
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
- **RF asociado**: RF-43, RF-45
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
- **RF asociado**: RF-44, RF-45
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
- **RF asociado**: RF-46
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

## M3 Control de equipos portátiles en portería (opcional, posterior al MVP)

> **Módulo opcional, posterior al MVP; sin diagnóstico.** Los CU de M3 son hipótesis derivadas de RF-49 a RF-57, que a su vez parten de la SPEC v0.2 y del modelo de amenazas (T-27 a T-29). Se confirman, ajustan o descartan con el diagnóstico de portería, que está pendiente (`docs/00-discovery/04-as-is-refrigerios.md`, §2). Todos los CU de este módulo exigen M3 activo en el centro; con M3 inactivo el sistema responde `MODULE_DISABLED`.

### CU-46: Registrar el ingreso de un equipo portátil
- **Actor primario**: Vigilante / Portería
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Precondiciones**:
  1. M3 está activo en el centro y el actor tiene la sesión de portería iniciada con segundo factor (CU-53).
  2. El kiosco tiene conexión o, si no, cola local disponible (CU-52).
- **Flujo principal**:
  1. El actor elige «Registrar ingreso» en el kiosco.
  2. El actor identifica al propietario y al equipo (CU-48, caso de uso incluido).
  3. El sistema verifica que el equipo no tenga un ingreso abierto.
  4. El actor revisa en pantalla el propietario y el equipo, y confirma.
  5. El sistema registra el ingreso con fecha y hora, propietario, equipo y vigilante, y registra la operación en la auditoría en la misma transacción.
  6. El sistema muestra una confirmación visual y deja el kiosco listo para el siguiente registro.
- **Flujos alternos**:
  - FA-1: Si el propietario es una persona externa sin registro, el actor la registra como visitante (CU-49) y continúa.
  - FA-2: Si no hay conexión, el sistema guarda el ingreso en la cola local con un identificador generado en el dispositivo y lo muestra como «pendiente de sincronizar»; se envía después (CU-52).
  - FA-3: Si el propietario ingresa varios equipos, el actor repite los pasos 2 a 6 sin volver a identificar al propietario.
- **Excepciones**:
  - EX-1: Si el equipo ya figura dentro del centro, el sistema lo advierte, no crea un segundo ingreso abierto y ofrece consultar el historial (CU-50).
  - EX-2: Si el actor no confirma los datos, el sistema descarta el registro sin guardar nada.
  - EX-3: Si la sesión de kiosco venció por inactividad, el sistema la cierra y exige iniciar sesión de nuevo (CU-53).
  - EX-4: Si no se puede registrar la auditoría, el sistema no confirma el ingreso y pide reintentar.
  - EX-5: Si M3 está inactivo en el centro, el sistema responde `MODULE_DISABLED` y no registra nada.
- **Postcondiciones**:
  1. Ingreso abierto registrado, con propietario, equipo, hora y vigilante.
  2. Operación auditada.
  3. A lo sumo un ingreso abierto por equipo.
- **RF asociado**: RF-49
- **HU asociada**: HU-49

### CU-47: Registrar la salida de un equipo portátil
- **Actor primario**: Vigilante / Portería
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Precondiciones**:
  1. M3 está activo en el centro y el actor tiene la sesión de portería iniciada con segundo factor (CU-53).
  2. El kiosco tiene conexión o, si no, cola local disponible (CU-52).
- **Flujo principal**:
  1. El actor elige «Registrar salida» en el kiosco.
  2. El actor identifica al propietario y al equipo (CU-48, caso de uso incluido).
  3. El sistema localiza el ingreso abierto del equipo y verifica que quien lo retira es el propietario registrado.
  4. El actor revisa la información y confirma la salida.
  5. El sistema cierra el ingreso con fecha, hora y vigilante, y registra la operación en la auditoría en la misma transacción.
  6. El sistema muestra una confirmación visual.
- **Flujos alternos**:
  - FA-1: Si no hay conexión, el sistema guarda la salida en la cola local y la sincroniza después (CU-52).
  - FA-2: Si el equipo no tiene ingreso abierto (por ejemplo, entró antes de que existiera el sistema), el actor registra la salida con un motivo y el sistema la marca como anomalía en el historial y en los reportes.
  - FA-3: Si quien retira el equipo no es el propietario registrado, el actor continúa solo con un motivo (por ejemplo, una autorización del propietario) y el sistema marca la salida como anomalía. El criterio exacto está por confirmar con el diagnóstico.
- **Excepciones**:
  - EX-1: Si el actor no confirma, el sistema no guarda nada.
  - EX-2: Si la sesión de kiosco venció por inactividad, el sistema la cierra y exige iniciar sesión de nuevo (CU-53).
  - EX-3: Si no se puede registrar la auditoría, el sistema no confirma la salida y pide reintentar.
  - EX-4: Si M3 está inactivo en el centro, el sistema responde `MODULE_DISABLED` y no registra nada.
- **Postcondiciones**:
  1. Ingreso cerrado con la salida registrada, o salida anómala marcada con su motivo.
  2. Operación auditada.
- **RF asociado**: RF-50
- **HU asociada**: HU-50

### CU-48: Identificar al propietario y al equipo
- **Actor primario**: Vigilante / Portería
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Precondiciones**:
  1. M3 está activo en el centro y el actor tiene la sesión de portería iniciada (CU-53).
  2. Es un caso de uso incluido: lo ejecutan CU-46 y CU-47.
- **Flujo principal**:
  1. El actor busca por el serial del equipo, por el documento o por el nombre del propietario.
  2. El sistema muestra los datos mínimos del propietario y los equipos asociados a él.
  3. El actor selecciona el equipo.
  4. El sistema devuelve el propietario y el equipo identificados al caso de uso que lo incluyó.
- **Flujos alternos**:
  - FA-1: Si el equipo no está registrado, el actor lo registra con serial, marca, modelo y propietario; el sistema valida que el serial sea único en el centro y audita el alta.
  - FA-2: Si el propietario no figura en el directorio (persona externa), el actor lo registra como visitante (CU-49).
  - FA-3: Si el actor cambia el propietario de un equipo, el sistema exige un motivo y audita el cambio.
- **Excepciones**:
  - EX-1: Si el serial ya está asignado a otro propietario vigente, el sistema lo rechaza y no crea un duplicado.
  - EX-2: Si la búsqueda no devuelve resultados, el sistema lo informa y ofrece registrar el equipo o al visitante.
  - EX-3: Si la búsqueda por nombre devuelve demasiadas coincidencias, el sistema pide el documento o el serial y no muestra listas extensas de personas (minimización de datos).
- **Postcondiciones**:
  1. Propietario y equipo identificados sin duplicados.
  2. Solo se mostraron los datos mínimos del propietario.
  3. Las altas y los cambios quedan auditados.
- **RF asociado**: RF-51
- **HU asociada**: HU-51

### CU-49: Registrar un visitante
- **Actor primario**: Vigilante / Portería
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Precondiciones**:
  1. M3 está activo en el centro y el actor tiene la sesión de portería iniciada (CU-53).
- **Flujo principal**:
  1. El actor elige «Registrar visitante».
  2. El actor ingresa el documento, el nombre y el motivo o destino de la visita.
  3. El sistema muestra el aviso de privacidad y la finalidad del tratamiento de los datos.
  4. El actor informa al visitante y confirma el registro.
  5. El sistema guarda al visitante, sin crear una cuenta, y lo asocia al ingreso en curso.
  6. El sistema registra la operación en la auditoría.
- **Flujos alternos**:
  - FA-1: Si el visitante ya está registrado (mismo documento), el sistema reutiliza su registro y solo actualiza el motivo de la visita.
  - FA-2: Si no hay conexión, el sistema guarda el registro en la cola local y lo sincroniza después (CU-52).
- **Excepciones**:
  - EX-1: Si falta el documento o el nombre, el sistema señala el dato faltante y no guarda.
  - EX-2: Si el visitante no acepta el tratamiento de sus datos, el sistema no lo registra y el actor sigue el procedimiento de portería del centro (por definir con el diagnóstico).
  - EX-3: Si el actor no tiene un rol autorizado, el sistema deniega la operación.
- **Postcondiciones**:
  1. Visitante registrado con los datos mínimos y la finalidad declarada, sin cuenta de usuario.
  2. Operación auditada.
- **RF asociado**: RF-52
- **HU asociada**: HU-52

### CU-50: Consultar el historial de ingresos y salidas
- **Actor primario**: Vigilante / Portería
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Precondiciones**:
  1. M3 está activo en el centro y el actor tiene sesión activa con un rol autorizado.
- **Flujo principal**:
  1. El actor abre «Historial».
  2. El actor aplica filtros (fecha, propietario, serial, estado, vigilante).
  3. El sistema muestra los equipos que están dentro y los registros que corresponden al alcance del rol del actor.
  4. El actor abre el detalle de un registro.
  5. El sistema registra en la auditoría la consulta de datos personales y entrega el dato solo si el registro de auditoría se confirma.
- **Flujos alternos**:
  - FA-1: Si el actor es Coordinación Bienestar, el sistema muestra el historial completo de su centro.
  - FA-2: Si hay anomalías abiertas, el sistema las destaca.
  - FA-3: Si no hay registros para los filtros, el sistema lo informa.
- **Excepciones**:
  - EX-1: Si el actor intenta ver registros de otro centro, el sistema no los devuelve (aislamiento entre centros).
  - EX-2: Si no se puede registrar la auditoría de la consulta, el sistema no entrega los datos personales.
- **Postcondiciones**:
  1. Consulta realizada dentro del alcance del rol.
  2. Consulta auditada.
- **RF asociado**: RF-53
- **HU asociada**: HU-53

### CU-51: Generar el reporte de portería
- **Actor primario**: Coordinación Bienestar
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Precondiciones**:
  1. M3 está activo en el centro y el actor tiene sesión activa con permisos sobre el centro.
  2. Existen registros de portería en el periodo.
- **Flujo principal**:
  1. El actor selecciona el periodo (diario, semanal o mensual) y, si lo desea, filtros.
  2. El sistema consolida los ingresos, las salidas, los equipos que permanecen dentro, las anomalías y los visitantes del periodo.
  3. El actor revisa el reporte en pantalla.
  4. El actor lo exporta (formatos por definir con el diagnóstico; por analogía con M5, PDF y Excel).
  5. El sistema registra la exportación en la auditoría.
- **Flujos alternos**:
  - FA-1: Si hay registros sin sincronizar de algún dispositivo, el sistema lo advierte y marca el reporte como preliminar.
  - FA-2: Si el periodo no tiene registros, el sistema lo informa.
- **Excepciones**:
  - EX-1: Si el actor no tiene permisos sobre el centro, el sistema deniega la operación.
  - EX-2: Si M3 está inactivo en el centro, el sistema responde `MODULE_DISABLED`.
- **Postcondiciones**:
  1. Reporte consistente con el historial (RF-53).
  2. Exportación auditada.
  3. Exportables sin datos personales innecesarios.
- **RF asociado**: RF-54
- **HU asociada**: HU-54

### CU-52: Sincronizar los registros de portería sin conexión
- **Actor primario**: Sistema
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Precondiciones**:
  1. El kiosco guardó registros en la cola local mientras no había conexión.
  2. Se recuperó la conexión.
- **Flujo principal**:
  1. El sistema detecta que hay conexión y registros pendientes en la cola local.
  2. El sistema envía los registros en el orden en que se crearon, cada uno con su identificador generado en el dispositivo.
  3. El servidor guarda cada registro una sola vez (idempotencia por identificador) y responde su resultado.
  4. El sistema marca como sincronizados los registros aceptados y muestra al vigilante cuántos quedan pendientes.
  5. El sistema registra la sincronización en la auditoría.
- **Flujos alternos**:
  - FA-1: Si el servidor ya tiene un registro (reintento), responde que se aceptó sin crear un duplicado.
  - FA-2: Si un registro contradice el estado del servidor (por ejemplo, la salida de un equipo sin ingreso abierto), el servidor lo conserva y lo marca como anomalía para revisión.
  - FA-3: Si la conexión se pierde durante la sincronización, el sistema conserva los pendientes y reanuda desde el primero sin confirmar.
- **Excepciones**:
  - EX-1: Si el servidor rechaza un registro por un dato inválido, el sistema lo deja en una lista «con error» visible para el vigilante, sin descartarlo.
  - EX-2: Si la sesión de kiosco venció, el sistema pide iniciar sesión (CU-53) antes de sincronizar y no pierde la cola.
  - EX-3: Si el almacenamiento local está lleno, el sistema avisa y no acepta nuevos registros sin conexión hasta sincronizar.
- **Postcondiciones**:
  1. Cola local vacía, o con los errores visibles.
  2. Cero duplicados.
  3. Sincronización auditada.
- **RF asociado**: RF-55
- **HU asociada**: HU-55

### CU-53: Iniciar la sesión de portería
- **Actor primario**: Vigilante / Portería
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Precondiciones**:
  1. La cuenta del actor tiene el rol Vigilante / Portería en un centro con M3 activo.
  2. El actor tiene el segundo factor configurado (CU-05).
- **Flujo principal**:
  1. El actor ingresa su usuario y su contraseña en el kiosco.
  2. El sistema valida las credenciales (CU-01, caso de uso incluido).
  3. El sistema solicita el código TOTP y el actor lo ingresa.
  4. El sistema valida el código y abre la sesión en modo kiosco: pantalla fija con solo las funciones de portería del centro del actor.
  5. El sistema inicia el temporizador de inactividad y lo reinicia con cada actividad.
  6. Al terminar el turno o por inactividad, el sistema cierra la sesión.
- **Flujos alternos**:
  - FA-1: Si el actor no tiene el segundo factor configurado, el sistema lo lleva a configurarlo (CU-05) antes de operar.
  - FA-2: Si el actor cierra la sesión al terminar su turno, el sistema invalida la sesión de kiosco.
- **Excepciones**:
  - EX-1: Si el código TOTP es inválido, el sistema lo informa y permite reintentar un número limitado de veces; tras superarlo, bloquea temporalmente la cuenta (RF-48).
  - EX-2: Si M3 está inactivo en el centro del actor, el sistema rechaza el ingreso al kiosco con un mensaje claro (`MODULE_DISABLED`).
  - EX-3: Si el actor intenta abrir funciones ajenas a la portería (fichas, contactos de emergencia, informes), el sistema se lo impide (`403`).
- **Postcondiciones**:
  1. Sesión de kiosco con segundo factor verificado y alcance mínimo.
  2. Cierre automático por inactividad.
  3. Acceso auditado.
- **RF asociado**: RF-57
- **HU asociada**: HU-56

---

## Trazabilidad CU a RF (resumen)

| CU | RF | CU | RF |
|---|---|---|---|
| CU-01 | RF-01, RF-48 | CU-02 | RF-02 |
| CU-03 | RF-03 | CU-04 | RF-04, RF-56 |
| CU-05 | RF-05 | CU-06 | RF-06, RF-07 |
| CU-07 | RF-08, RF-09 | CU-08 | RF-10 |
| CU-09 | RF-11 | CU-10 | RF-12, RF-13 |
| CU-11 | RF-14 | CU-12 | RF-15 |
| CU-13 | RF-16 | CU-14 | RF-17, RF-18 |
| CU-15 | RF-19 | CU-16 | RF-20 |
| CU-17 | RF-21 | CU-18 | RF-22 |
| CU-19 | RF-23 | CU-20 | RF-24, RF-25 |
| CU-21 | RF-26 | CU-22 | RF-27 |
| CU-23 | RF-28 | CU-24 | RF-29 |
| CU-25 | RF-30, RF-31 | CU-26 | RF-32 |
| CU-27 | RF-33 | CU-28 | RF-34 |
| CU-29 | RF-35 | CU-30 | RF-36 |
| CU-31 | RF-37 | CU-32 | RF-38 |
| CU-33 | RF-39 | CU-34 | RF-40 |
| CU-35 | RF-41 | CU-36 | RF-42 |
| CU-37 | RF-43, RF-45 | CU-38 | RF-44, RF-45 |
| CU-39 | RF-46 | CU-40 | RF-46 |
| CU-41 | RF-47 | CU-42 | RF-47 |
| CU-43 | RF-48 | CU-44 | RF-48 |
| CU-45 | RF-48 | CU-46 | RF-49 |
| CU-47 | RF-50 | CU-48 | RF-51 |
| CU-49 | RF-52 | CU-50 | RF-53 |
| CU-51 | RF-54 | CU-52 | RF-55 |
| CU-53 | RF-57 |  |  |

## Casos de uso retirados: ninguno vigente

No hay casos de uso retirados vigentes. CU-10 a CU-17, CU-22 y CU-34 estuvieron congelados entre el 2026-10-27 (ADR-0018) y el 2026-10-30 (ADR-0019) y volvieron como casos de uso del módulo opcional M1, con su identificador y su texto originales. Nada se renumeró ni se reutilizó. Cuando un caso de uso salga del alcance se registrará aquí con su título original y su motivo, sin borrarlo.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación del borrador a partir del ERS v0.1 |
| 0.2 | 2026-10-27 | Ajuste de alcance: se retiran CU-10 a CU-17, CU-22 y CU-34 (congelados) y se incorporan CU-37 a CU-40 para M11 IA Local. Actores y flujos de M4, M2 y M5 ajustados al alcance vigente. Totales de esa versión: 30 CU y 31 HU referenciadas (cifras históricas; las vigentes están en el ERS §11) |
| 0.3 | 2026-10-30 | Alcance regional y módulos opcionales (ADR-0019): CU-10 a CU-17, CU-22 y CU-34 recuperan su identificador y su texto originales como casos de uso del módulo opcional M1, con las adiciones por SEG-08 y por activación por centro. Se añaden CU-41 a CU-45 (M4: módulos por centro, sesión, primer ingreso y reinicio del segundo factor) y CU-46 a CU-53 (M3: portería, hipótesis sin diagnóstico), con las excepciones (EX) separadas de los flujos alternos. Se actualizan CU-01, CU-03, CU-04, CU-05, CU-06, CU-35 y CU-36. Trazabilidad corregida con el ERS: RF-25 → CU-20, RF-31 → CU-25, RF-45 → CU-37 y CU-38, RF-46 → CU-39 y CU-40. Sin totales propios: las cifras vigentes están en el ERS §11 |
