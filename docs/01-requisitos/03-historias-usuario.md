# Historias de Usuario (Borrador v0.3) — BienestarPro

**Estado:** Borrador v0.3 — derivado del ERS v0.3 y de los casos de uso v0.3. Alcance regional y módulos opcionales según el ADR-0019 (que reemplaza parcialmente al ADR-0018). Pendiente de validación con las sesiones de discovery (Fase 0).

**Fecha:** 2026-10-30

**Convenciones:**
- Numeración `HU-NN` consecutiva y sin huecos. Los identificadores no se renumeran: las HU que la v0.2 había retirado (HU-10 a HU-19, HU-25 y HU-37) recuperan su identificador y su texto originales en M1, y las nuevas continúan la serie desde HU-44.
- Formato: Como / Quiero / Para (INVEST).
- Criterios de aceptación en formato BDD (Dado / Cuando / Entonces), mínimo 3 por HU. En la matriz de trazabilidad cada criterio se cita como `HU-NN.k` (criterio k de la historia HU-NN).
- Story points en escala Fibonacci (1, 2, 3, 5, 8). Las estimaciones de las HU nuevas (HU-44 en adelante) son iniciales y se ajustan al planificar.
- Cada HU referencia su CU padre (`02-casos-de-uso.md`) y su módulo.
- Los criterios marcados «Adición v0.3» son nuevos respecto del texto original recuperado.

**Totales:** las cifras vigentes (módulos, RF, CU, HU y RNF) se leen solo en ERS §11. El resumen de story points por módulo está al final de este documento.

> **Nota de alcance (v0.3).** El producto tiene once módulos: el MVP de nueve y, como módulos opcionales posteriores al MVP, M1 y M3 (ADR-0019). Las historias de M1 vuelven como historias vigentes de un módulo opcional; HU-44 a HU-48 cubren los requisitos nuevos de M4 (RF-47 y RF-48) y HU-49 a HU-57 los de M3 (RF-49 a RF-57, hipótesis a la espera del diagnóstico de portería). Las historias de M3 son candidatas a replantearse con el diagnóstico.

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
4. **Dado** un Superadmin autenticado, **Cuando** abre la interfaz «Centros», **Entonces** puede listar, crear y editar centros sin usar la API, y cada centro muestra su código corto.
5. **Dado** un centro con el código corto «CCYT», **Cuando** se intenta crear otro centro con el mismo código, **Entonces** el sistema lo rechaza.
6. **Dado** un usuario que no es Superadmin, **Cuando** intenta abrir la interfaz de centros o crear o editar un centro, **Entonces** el sistema no se la muestra y rechaza la operación.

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

### HU-44: Activar y desactivar módulos de un centro

**Como** Superadmin
**Quiero** activar y desactivar los módulos opcionales de cada centro
**Para** que cada centro vea y use solo lo que necesita sin perder sus datos

#### Criterios de aceptación
1. **Dado** un Superadmin autenticado y un centro con el módulo «Encuestas» activo, **Cuando** lo desactiva y confirma el aviso «los datos se conservan», **Entonces** el módulo queda inactivo, el cambio se audita con el centro, la clave y el usuario, y sus endpoints responden `403` con el código `MODULE_DISABLED`.
2. **Dado** un módulo desactivado, **Cuando** el Superadmin lo vuelve a activar, **Entonces** el módulo funciona de nuevo y recupera todos sus datos anteriores.
3. **Dado** el módulo núcleo «Notificaciones», **Cuando** el Superadmin intenta desactivarlo, **Entonces** el sistema lo rechaza con un mensaje en español.
4. **Dado** un módulo cuya dependencia está inactiva, **Cuando** el Superadmin intenta activarlo, **Entonces** el sistema lo rechaza y nombra el módulo que lo bloquea; lo mismo ocurre al desactivar un módulo del que depende otro módulo activo (verificable con módulos de prueba).
5. **Dado** un módulo que no está disponible en el despliegue, **Cuando** el Superadmin intenta activarlo, **Entonces** el sistema lo rechaza e indica que no está disponible.
6. **Dado** un usuario de Coordinación, **Cuando** intenta activar o desactivar un módulo, **Entonces** el sistema responde `403` y solo le permite consultar el estado de su propio centro.
7. **Dado** un centro con «Reuniones y agenda» desactivado y una reunión próxima con convocados sin confirmar, **Cuando** llega la hora del recordatorio, **Entonces** el planificador no lo encola, los avisos que ya estaban encolados se entregan, y al reactivar el módulo el recordatorio vencido se encola una sola vez.
8. **Dado** dos centros A y B, **Cuando** el Superadmin desactiva «Encuestas» en A, **Entonces** B sigue usando «Encuestas» con normalidad y ningún usuario de B ve ni modifica el estado de A.

#### Metadata
- **CU asociado**: CU-41
- **Módulo**: M4 Administración
- **Story points**: 8
- **Prioridad**: Alta
- **Nota de planificación**: candidata a dividirse al planificar en tres historias: reglas del registro (criterios 1 a 6), efectos en segundo plano (criterio 7) y aislamiento entre centros (criterio 8).

---

### HU-45: Ver los módulos activos de mi centro

**Como** Coordinación Bienestar
**Quiero** ver qué módulos están activos en mi centro y que el menú muestre solo lo que mi centro usa
**Para** no perderme entre opciones que mi centro no necesita

#### Criterios de aceptación
1. **Dado** un centro con el módulo «Encuestas» inactivo, **Cuando** un usuario de ese centro inicia sesión, **Entonces** el menú no muestra «Encuestas» y, si abre su ruta directa, el sistema lo lleva al inicio con un aviso amable.
2. **Dado** una coordinadora autenticada, **Cuando** abre la lista de módulos de su centro, **Entonces** ve el nombre de cada módulo, si es núcleo y si está activo, sin controles para cambiar el estado.
3. **Dado** un módulo que se desactiva mientras el usuario trabaja, **Cuando** el usuario hace una petición a ese módulo y recibe `MODULE_DISABLED`, **Entonces** la aplicación recarga el estado, actualiza el menú y muestra un aviso amable en lugar de un error técnico.
4. **Dado** un usuario del centro B, **Cuando** consulta los módulos, **Entonces** solo ve el estado de su centro y nunca el del centro A.
5. **Dado** que el estado de los módulos no se puede cargar, **Cuando** el usuario abre la aplicación, **Entonces** no se habilitan rutas de módulos opcionales y se muestra un mensaje con la opción de reintentar.

#### Metadata
- **CU asociado**: CU-42
- **Módulo**: M4 Administración
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-46: Mantener y cerrar mi sesión

**Como** usuario de la plataforma
**Quiero** que mi sesión se renueve sola mientras trabajo y poder cerrarla al terminar
**Para** no volver a escribir mi contraseña a cada rato y dejar el equipo seguro

#### Criterios de aceptación
1. **Dado** un usuario con sesión activa cuyo acceso venció, **Cuando** sigue trabajando dentro del plazo de renovación, **Entonces** el sistema renueva su acceso sin pedirle de nuevo las credenciales.
2. **Dado** un usuario que cierra sesión, **Cuando** alguien intenta renovar con su token anterior, **Entonces** el sistema lo rechaza y pide iniciar sesión.
3. **Dado** un token de renovación que ya fue rotado, **Cuando** alguien lo presenta de nuevo, **Entonces** el sistema revoca la sesión y registra el evento en la auditoría.
4. **Dado** un usuario inactivo más allá del plazo de renovación, **Cuando** vuelve a la aplicación, **Entonces** el sistema le pide ingresar de nuevo.
5. **Dado** un usuario cuya contraseña se cambió o cuyo segundo factor se reinició, **Cuando** una sesión anterior intenta renovarse, **Entonces** el sistema la rechaza.

#### Metadata
- **CU asociado**: CU-43
- **Módulo**: M4 Administración
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-47: Cambiar mi contraseña temporal

**Como** usuario nuevo de la plataforma
**Quiero** cambiar la contraseña temporal que me dieron al ingresar por primera vez
**Para** que solo yo conozca mi contraseña

#### Criterios de aceptación
1. **Dado** un usuario con contraseña temporal, **Cuando** ingresa por primera vez, **Entonces** el sistema le muestra solo la pantalla de cambio de contraseña y no le permite usar otras funciones.
2. **Dado** una nueva contraseña válida y distinta de la temporal, **Cuando** el usuario la confirma, **Entonces** el sistema la guarda, revoca las sesiones anteriores, audita el cambio y abre su panel.
3. **Dado** una nueva contraseña que no cumple la política o es igual a la temporal, **Cuando** el usuario intenta guardarla, **Entonces** el sistema explica qué debe corregir y no la cambia.
4. **Dado** una contraseña actual incorrecta, **Cuando** el usuario intenta cambiarla, **Entonces** el sistema cuenta el intento fallido para el bloqueo temporal y no cambia nada.
5. **Dado** una confirmación que no coincide con la nueva contraseña, **Cuando** el usuario intenta guardar, **Entonces** el sistema lo señala y no cambia nada.

#### Metadata
- **CU asociado**: CU-44
- **Módulo**: M4 Administración
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-48: Reiniciar el segundo factor de un usuario

**Como** Superadmin
**Quiero** reiniciar el segundo factor de un usuario que perdió su dispositivo
**Para** que recupere el acceso sin debilitar la seguridad de su cuenta

#### Criterios de aceptación
1. **Dado** un usuario con segundo factor activo que perdió su dispositivo, **Cuando** el Superadmin confirma el reinicio con un motivo, **Entonces** el sistema elimina su segundo factor, revoca sus sesiones y registra en la auditoría quién lo reinició, de quién, cuándo y por qué.
2. **Dado** un usuario con el segundo factor reiniciado, **Cuando** vuelve a ingresar, **Entonces** el sistema le exige configurarlo de nuevo antes de operar.
3. **Dado** un usuario de Coordinación, **Cuando** intenta reiniciar el segundo factor de otro usuario, **Entonces** el sistema responde `403`.
4. **Dado** un usuario sin segundo factor activo, **Cuando** el Superadmin intenta reiniciarlo, **Entonces** el sistema informa que no hay nada que reiniciar.
5. **Dado** un Superadmin, **Cuando** intenta reiniciar su propio segundo factor, **Entonces** el sistema lo rechaza y exige a otro Superadmin (propuesta).

#### Metadata
- **CU asociado**: CU-45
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
3. **Dado** una ficha con eventos de refrigerio activos en un centro con M1 activo, **Cuando** se intenta desactivar, **Entonces** el sistema lo impide hasta cerrar los eventos.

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

## M1 Servicio de alimentación (opcional, posterior al MVP)

> **Módulo opcional, posterior al MVP.** Historias recuperadas del historial del repositorio (documento de historias v0.1, commit `e41cf4e`) con su identificador y su texto originales. La v0.2 las retiró del archivo sin conservarlas: el ERS y la matriz decían que quedaban congeladas aquí, pero esa sección nunca existió. HU-25 y HU-37 se listaban bajo M2 y M5; por su objeto, el evento de refrigerio, se agrupan en M1. Respecto del original, la v0.3 cambia solo el módulo y añade los criterios marcados «Adición v0.3» (SEG-08 y activación por centro).

### HU-10: Crear evento de refrigerio

**Como** Coordinación Bienestar
**Quiero** crear un evento de refrigerio con fecha, jornada y fichas convocadas
**Para** organizar la entrega sin planillas manuales

#### Criterios de aceptación
1. **Dado** una coordinadora autenticada, **Cuando** crea un evento con fecha, jornada y fichas, **Entonces** el sistema lo guarda en borrador y permite editarlo.
2. **Dado** un evento en borrador, **Cuando** la coordinadora lo publica, **Entonces** el sistema lo activa y dispara la convocatoria.
3. **Dado** un evento sin fichas seleccionadas, **Cuando** se intenta publicar, **Entonces** el sistema lo impide.

#### Metadata
- **CU asociado**: CU-10
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-11: Calcular cupos por reglas

**Como** Coordinación Bienestar
**Quiero** que el sistema calcule los cupos del evento según reglas configurables
**Para** planificar las cantidades correctas sin cálculos manuales

#### Criterios de aceptación
1. **Dado** un evento con fichas y reglas configuradas, **Cuando** el sistema calcula los cupos, **Entonces** el resultado es reproducible con los mismos datos.
2. **Dado** un cálculo de cupos, **Cuando** la coordinadora revisa el evento, **Entonces** el sistema muestra las reglas aplicadas.
3. **Dado** un cambio en las reglas, **Cuando** se recalcula el evento, **Entonces** el sistema actualiza el consolidado y lo registra.

#### Metadata
- **CU asociado**: CU-10
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-12: Convocar aprendices al evento

**Como** Coordinación Bienestar
**Quiero** convocar a los aprendices de las fichas del evento por los canales disponibles
**Para** que todos se enteren a tiempo y puedan confirmar

#### Criterios de aceptación
1. **Dado** un evento publicado, **Cuando** el sistema dispara la convocatoria, **Entonces** los aprendices con consentimiento reciben el mensaje por sus canales preferidos.
2. **Dado** un evento activo, **Cuando** la coordinadora consulta el consolidado, **Entonces** ve convocados, notificados y confirmados en tiempo real.
3. **Dado** un aprendiz sin consentimiento, **Cuando** se dispara la convocatoria, **Entonces** el sistema lo excluye y lo reporta.

#### Metadata
- **CU asociado**: CU-11
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-13: Confirmar asistencia

**Como** Aprendiz
**Quiero** confirmar o rechazar mi asistencia al evento desde mi celular
**Para** asegurar mi cupo y evitar filas innecesarias

#### Criterios de aceptación
1. **Dado** un aprendiz convocado con la ventana abierta, **Cuando** confirma su asistencia, **Entonces** el sistema registra la respuesta y actualiza el consolidado.
2. **Dado** un aprendiz que ya respondió, **Cuando** cambia su respuesta dentro de la ventana, **Entonces** el sistema actualiza el registro.
3. **Dado** un aprendiz que abre la convocatoria después de la ventana, **Cuando** intenta confirmar, **Entonces** el sistema informa que el plazo venció.
4. **Dado** un aprendiz que ya recibió su refrigerio (estado «entregado»), **Cuando** abre de nuevo su enlace de confirmación, **Entonces** el estado «entregado» no cambia. *(Adición v0.3, SEG-08.)*
5. **Dado** un centro con M1 inactivo, **Cuando** alguien abre el enlace público de confirmación, **Entonces** el sistema responde que el enlace no existe, sin revelar el centro. *(Adición v0.3, ADR-0019.)*

#### Metadata
- **CU asociado**: CU-12
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-14: Ajustar cupos manualmente

**Como** Auxiliar Bienestar
**Quiero** ajustar los cupos de un evento con un motivo
**Para** corregir imprevistos manteniendo la trazabilidad

#### Criterios de aceptación
1. **Dado** un evento activo, **Cuando** el auxiliar ajusta un cupo con motivo, **Entonces** el sistema recalcula el consolidado y audita el cambio.
2. **Dado** un ajuste menor a las entregas ya registradas, **Cuando** el auxiliar lo intenta, **Entonces** el sistema advierte y solicita confirmación.
3. **Dado** un usuario sin permisos de operación, **Cuando** intenta ajustar cupos, **Entonces** el sistema rechaza la operación.

#### Metadata
- **CU asociado**: CU-13
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 2
- **Prioridad**: Media

---

### HU-15: Entregar refrigerio con QR

**Como** Auxiliar Bienestar
**Quiero** registrar la entrega escaneando el QR del aprendiz
**Para** entregar rápido y sin errores, incluso sin conexión

#### Criterios de aceptación
1. **Dado** un evento activo y un aprendiz con derecho, **Cuando** el auxiliar escanea su QR, **Entonces** el sistema registra la entrega en menos de 5 segundos.
2. **Dado** un QR ya usado en el evento, **Cuando** se escanea de nuevo, **Entonces** el sistema muestra el motivo del rechazo.
3. **Dado** el modo de entrega sin conexión, **Cuando** se registran entregas, **Entonces** el sistema las guarda localmente y las sincroniza al recuperar la red sin duplicados.
4. **Dado** un aprendiz con una entrega ya registrada en el evento, **Cuando** llegan dos intentos de entrega al mismo tiempo, **Entonces** el sistema conserva una sola entrega. *(Adición v0.3, SEG-08.)*

#### Metadata
- **CU asociado**: CU-14
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 8
- **Prioridad**: Alta

---

### HU-16: Registrar entrega manual (excepción)

**Como** Auxiliar Bienestar
**Quiero** registrar una entrega sin QR buscando al aprendiz por documento o nombre
**Para** no dejar sin refrigerio a quien tiene derecho pero no puede mostrar su código

#### Criterios de aceptación
1. **Dado** un aprendiz sin QR disponible, **Cuando** el auxiliar lo busca por documento o nombre y registra la entrega con motivo, **Entonces** el sistema la guarda y la audita.
2. **Dado** un aprendiz con entrega ya registrada en el evento, **Cuando** se intenta registrar otra, **Entonces** el sistema advierte el duplicado.
3. **Dado** un registro manual, **Cuando** la coordinadora revisa el cierre, **Entonces** el sistema muestra el motivo y el responsable del registro.

#### Metadata
- **CU asociado**: CU-14
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 3
- **Prioridad**: Media

---

### HU-17: Generar consolidado para cafetería

**Como** Cafetería
**Quiero** consultar el consolidado de cantidades por jornada y marcar la preparación
**Para** preparar exactamente lo necesario y reducir el desperdicio

#### Criterios de aceptación
1. **Dado** eventos activos para el día siguiente, **Cuando** la cafetería consulta el consolidado, **Entonces** el sistema muestra las cantidades por jornada y evento.
2. **Dado** un consolidado consultado, **Cuando** la cafetería marca la preparación, **Entonces** el sistema registra la marca.
3. **Dado** un consolidado marcado que cambia después, **Cuando** hay una actualización, **Entonces** el sistema notifica a la cafetería.

#### Metadata
- **CU asociado**: CU-15
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-18: Cerrar evento de refrigerio

**Como** Coordinación Bienestar
**Quiero** cerrar el evento con el cálculo de entregados, no reclamados y desperdicio
**Para** medir el resultado y alimentar los informes

#### Criterios de aceptación
1. **Dado** un evento activo con la jornada terminada, **Cuando** la coordinadora lo cierra, **Entonces** el sistema genera el reporte con planificados, entregados, no reclamados y porcentaje de desperdicio.
2. **Dado** un evento cerrado, **Cuando** se intenta registrar una entrega nueva, **Entonces** el sistema lo impide.
3. **Dado** entregas pendientes de sincronización offline, **Cuando** se intenta cerrar, **Entonces** el sistema espera la sincronización antes de continuar.

#### Metadata
- **CU asociado**: CU-16
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-19: Consultar historial de entregas

**Como** Aprendiz
**Quiero** consultar mi historial de entregas de refrigerios
**Para** verificar mi participación y resolver dudas

#### Criterios de aceptación
1. **Dado** un aprendiz autenticado, **Cuando** consulta su historial, **Entonces** el sistema muestra sus eventos con fecha y estado.
2. **Dado** un rol autorizado, **Cuando** consulta el historial de un aprendiz, **Entonces** el sistema registra la lectura en la auditoría.
3. **Dado** un aprendiz sin entregas, **Cuando** abre su historial, **Entonces** el sistema muestra el historial vacío.

#### Metadata
- **CU asociado**: CU-17
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 2
- **Prioridad**: Media

---

### HU-25: Programar recordatorios de evento

**Como** Coordinación Bienestar
**Quiero** programar recordatorios automáticos para los convocados sin confirmar
**Para** aumentar la confirmación sin enviar mensajes manuales

#### Criterios de aceptación
1. **Dado** un evento activo, **Cuando** la coordinadora configura los momentos de recordatorio, **Entonces** el sistema los programa.
2. **Dado** un momento de recordatorio, **Cuando** llega la hora, **Entonces** el sistema envía solo a los convocados sin confirmar y registra el envío.
3. **Dado** un evento cancelado, **Cuando** se cancela, **Entonces** el sistema cancela los recordatorios pendientes.
4. **Dado** un centro con M1 inactivo, **Cuando** llega el momento de un recordatorio, **Entonces** el planificador no lo envía y los avisos que ya estaban encolados se entregan. *(Adición v0.3, ADR-0019.)*

#### Metadata
- **CU asociado**: CU-22
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
- **Story points**: 3
- **Prioridad**: Media

---

### HU-37: Generar planilla de entrega exportable

**Como** Coordinación Bienestar
**Quiero** generar y exportar la planilla de entrega de un evento
**Para** imprimirla o compartirla cuando se necesite

#### Criterios de aceptación
1. **Dado** un evento con datos de entrega, **Cuando** la coordinadora genera la planilla, **Entonces** el sistema la produce con convocados, confirmados y entregados.
2. **Dado** una planilla generada, **Cuando** se exporta, **Entonces** el archivo PDF o Excel coincide con los datos del evento.
3. **Dado** un evento aún activo, **Cuando** se genera la planilla, **Entonces** el sistema advierte que es preliminar.
4. **Dado** un centro con M1 inactivo y M5 activo, **Cuando** se intenta generar una planilla, **Entonces** el sistema responde `MODULE_DISABLED`. *(Adición v0.3, ADR-0019.)*

#### Metadata
- **CU asociado**: CU-34
- **Módulo**: M1 Servicio de alimentación (opcional, posterior al MVP)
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
3. **Dado** un periodo con eventos de refrigerio sin cerrar en un centro con M1 activo, **Cuando** se genera el informe, **Entonces** el sistema los excluye y lo advierte.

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
4. **Dado** que la inferencia local no está disponible, **Cuando** llega un mensaje, **Entonces** el mensaje queda pendiente de clasificar y no se envía a ningún servicio externo.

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

## M3 Control de equipos portátiles en portería (opcional, posterior al MVP)

> **Módulo opcional, posterior al MVP; sin diagnóstico.** Las historias de M3 son hipótesis derivadas de RF-49 a RF-57 y de la SPEC v0.2. Se confirman, ajustan o descartan con el diagnóstico de portería, que está pendiente. Todas exigen M3 activo en el centro.

### HU-49: Registrar el ingreso de un equipo portátil

**Como** Vigilante / Portería
**Quiero** registrar el ingreso de un portátil en una pantalla de kiosco con pocos pasos
**Para** saber qué equipos hay dentro del centro y de quién son

#### Criterios de aceptación
1. **Dado** un propietario y un equipo identificados, **Cuando** el vigilante confirma el ingreso, **Entonces** el sistema lo registra con fecha, hora, propietario, equipo y vigilante, y muestra una confirmación visual.
2. **Dado** un equipo que ya figura dentro del centro, **Cuando** se intenta registrar otro ingreso, **Entonces** el sistema lo advierte y no crea un segundo ingreso abierto.
3. **Dado** un registro con datos mal identificados, **Cuando** el vigilante no confirma, **Entonces** el sistema no guarda nada.
4. **Dado** que la sesión del kiosco venció por inactividad, **Cuando** el vigilante intenta registrar, **Entonces** el sistema le exige iniciar sesión de nuevo.
5. **Dado** un ingreso que se guarda, **Cuando** la auditoría no puede registrarlo, **Entonces** el sistema no confirma el ingreso y pide reintentar.

#### Metadata
- **CU asociado**: CU-46
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-50: Registrar la salida de un equipo portátil

**Como** Vigilante / Portería
**Quiero** registrar la salida de un portátil verificando que lo retira su propietario
**Para** evitar que un equipo salga sin control

#### Criterios de aceptación
1. **Dado** un equipo con ingreso abierto y su propietario presente, **Cuando** el vigilante confirma la salida, **Entonces** el sistema cierra el ingreso con fecha, hora y vigilante.
2. **Dado** un equipo sin ingreso abierto, **Cuando** se intenta registrar su salida, **Entonces** el sistema lo advierte, pide un motivo y marca la salida como anomalía.
3. **Dado** que quien retira el equipo no es el propietario registrado, **Cuando** el vigilante continúa con un motivo, **Entonces** el sistema marca la salida como anomalía visible en el historial y en los reportes.
4. **Dado** un kiosco sin conexión, **Cuando** se registra la salida, **Entonces** el sistema la guarda en la cola local y la sincroniza después.

#### Metadata
- **CU asociado**: CU-47
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 3
- **Prioridad**: Alta

---

### HU-51: Identificar al propietario y al equipo

**Como** Vigilante / Portería
**Quiero** buscar al propietario y a su equipo por serial, documento o nombre, y registrar equipos nuevos
**Para** que cada ingreso y salida quede asociado a la persona y al equipo correctos

#### Criterios de aceptación
1. **Dado** un equipo registrado, **Cuando** el vigilante busca por serial, **Entonces** el sistema muestra al propietario y sus equipos con los datos mínimos.
2. **Dado** un equipo no registrado, **Cuando** el vigilante lo registra con serial, marca, modelo y propietario, **Entonces** el sistema lo guarda con un serial único en el centro y audita el alta.
3. **Dado** un serial ya asignado a otro propietario vigente, **Cuando** se intenta registrar, **Entonces** el sistema lo rechaza sin crear un duplicado.
4. **Dado** una búsqueda por nombre con muchas coincidencias, **Cuando** el vigilante la ejecuta, **Entonces** el sistema pide el documento o el serial y no muestra listas extensas de personas.
5. **Dado** el cambio de propietario de un equipo, **Cuando** se guarda, **Entonces** el sistema exige un motivo y lo audita.

#### Metadata
- **CU asociado**: CU-48
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-52: Registrar un visitante

**Como** Vigilante / Portería
**Quiero** registrar a un visitante con sus datos mínimos
**Para** dejar constancia de quién entra con un equipo sin crearle una cuenta

#### Criterios de aceptación
1. **Dado** un visitante nuevo, **Cuando** el vigilante registra su documento, su nombre y el motivo de la visita, **Entonces** el sistema muestra el aviso de privacidad, lo guarda sin crear una cuenta y lo asocia al ingreso.
2. **Dado** un visitante ya registrado, **Cuando** se ingresa su documento, **Entonces** el sistema reutiliza su registro.
3. **Dado** un registro sin documento o sin nombre, **Cuando** se intenta guardar, **Entonces** el sistema señala el dato faltante y no guarda.
4. **Dado** un visitante que no acepta el tratamiento de sus datos, **Cuando** el vigilante lo indica, **Entonces** el sistema no lo registra.
5. **Dado** un usuario sin rol autorizado, **Cuando** intenta consultar visitantes, **Entonces** el sistema lo deniega.

#### Metadata
- **CU asociado**: CU-49
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 3
- **Prioridad**: Media

---

### HU-53: Consultar el historial de ingresos y salidas

**Como** Vigilante / Portería
**Quiero** consultar qué equipos están dentro y el historial de ingresos y salidas
**Para** resolver dudas en la puerta y detectar anomalías

#### Criterios de aceptación
1. **Dado** registros de portería, **Cuando** el vigilante filtra por fecha, propietario, serial o estado, **Entonces** el sistema muestra los equipos que están dentro y los registros que cumplen el filtro.
2. **Dado** una coordinadora autenticada, **Cuando** consulta el historial, **Entonces** ve el historial completo de su centro.
3. **Dado** un usuario de otro centro, **Cuando** consulta el historial, **Entonces** no ve ningún registro de este centro.
4. **Dado** que la auditoría de la consulta falla, **Cuando** se piden datos personales, **Entonces** el sistema no los entrega.
5. **Dado** un filtro sin resultados, **Cuando** se aplica, **Entonces** el sistema informa que no hay registros.

#### Metadata
- **CU asociado**: CU-50
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 3
- **Prioridad**: Media

---

### HU-54: Generar el reporte de portería

**Como** Coordinación Bienestar
**Quiero** generar y exportar un reporte de portería por periodo
**Para** revisar la actividad y las anomalías sin armar listas a mano

#### Criterios de aceptación
1. **Dado** un periodo con registros, **Cuando** la coordinadora genera el reporte, **Entonces** el sistema muestra los ingresos, las salidas, los equipos que permanecen dentro, las anomalías y los visitantes.
2. **Dado** un reporte generado, **Cuando** se exporta, **Entonces** el archivo coincide con el historial en ese momento y la exportación queda auditada.
3. **Dado** un periodo sin registros, **Cuando** se genera el reporte, **Entonces** el sistema informa que no hay datos.
4. **Dado** registros sin sincronizar, **Cuando** se genera el reporte, **Entonces** el sistema advierte que es preliminar.

#### Metadata
- **CU asociado**: CU-51
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 3
- **Prioridad**: Baja

---

### HU-55: Registrar en portería sin conexión

**Como** Vigilante / Portería
**Quiero** seguir registrando ingresos y salidas cuando se cae la red
**Para** no frenar la fila ni perder registros

#### Criterios de aceptación
1. **Dado** un kiosco sin conexión, **Cuando** el vigilante registra un ingreso, **Entonces** el sistema lo guarda en el dispositivo y lo muestra como «pendiente de sincronizar».
2. **Dado** registros pendientes y la conexión recuperada, **Cuando** se sincroniza, **Entonces** cada registro llega una sola vez y el conteo de pendientes baja a cero.
3. **Dado** un registro enviado dos veces por un reintento, **Cuando** el servidor lo recibe, **Entonces** no crea un duplicado.
4. **Dado** un registro que contradice el estado del servidor, **Cuando** se sincroniza, **Entonces** el servidor lo conserva y lo marca como anomalía.
5. **Dado** el almacenamiento local lleno, **Cuando** se intenta registrar sin conexión, **Entonces** el sistema avisa y no acepta nuevos registros hasta sincronizar.

#### Metadata
- **CU asociado**: CU-52
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 8
- **Prioridad**: Alta
- **Nota de planificación**: candidata a dividirse al planificar en cola local de registro (criterios 1 y 5) y sincronización idempotente (criterios 2 a 4).

---

### HU-56: Iniciar la sesión de portería

**Como** Vigilante / Portería
**Quiero** ingresar al kiosco con mi usuario, mi contraseña y mi código TOTP
**Para** que solo yo registre durante mi turno y el equipo quede protegido

#### Criterios de aceptación
1. **Dado** un vigilante con segundo factor configurado, **Cuando** ingresa credenciales y código válidos, **Entonces** el sistema abre la sesión de kiosco con solo las funciones de portería de su centro.
2. **Dado** un vigilante sin segundo factor, **Cuando** ingresa, **Entonces** el sistema lo lleva a configurarlo antes de operar.
3. **Dado** una sesión sin actividad durante el tiempo definido, **Cuando** vence, **Entonces** el sistema la cierra automáticamente.
4. **Dado** un centro con M3 inactivo, **Cuando** el vigilante intenta ingresar al kiosco, **Entonces** el sistema lo rechaza con un mensaje claro.
5. **Dado** un vigilante con sesión de kiosco, **Cuando** intenta abrir fichas, contactos de emergencia o informes, **Entonces** el sistema se lo impide.
6. **Dado** intentos fallidos repetidos del código TOTP, **Cuando** supera el límite, **Entonces** el sistema bloquea la cuenta temporalmente.

#### Metadata
- **CU asociado**: CU-53
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 5
- **Prioridad**: Alta

---

### HU-57: Auditar las operaciones de portería

**Como** Superadmin o Coordinación Bienestar de su centro
**Quiero** consultar la auditoría de las operaciones de portería
**Para** detectar manipulaciones y revisar quién registró qué

#### Criterios de aceptación
1. **Dado** ingresos, salidas, altas de equipos y registros de visitantes, **Cuando** el actor consulta la auditoría filtrando por portería, **Entonces** ve el usuario, la fecha, la acción, el centro y el dispositivo de cada operación.
2. **Dado** un registro de portería, **Cuando** alguien intenta editarlo o eliminarlo, **Entonces** el sistema lo impide; la corrección se hace con una anulación que exige un motivo y conserva el original.
3. **Dado** una coordinadora de un centro, **Cuando** consulta la auditoría de portería, **Entonces** solo ve las operaciones de su centro.

#### Metadata
- **CU asociado**: CU-04
- **Módulo**: M3 Control de equipos portátiles en portería (opcional, posterior al MVP)
- **Story points**: 2
- **Prioridad**: Media

---

## Resumen de story points por módulo

| Módulo | HU | Story points |
|---|---|---|
| M4 Administración | HU-01 a HU-05, HU-44 a HU-48 | 39 |
| M9 Fichas por jornada | HU-06 a HU-09 | 13 |
| M1 Servicio de alimentación (opcional) | HU-10 a HU-19, HU-25, HU-37 | 47 |
| M2 Notificaciones | HU-20 a HU-24 | 20 |
| M10 Contactos de emergencia | HU-26, HU-27 | 6 |
| M6 Noticias y campañas | HU-28, HU-29 | 8 |
| M7 Encuestas | HU-30 a HU-32 | 9 |
| M8 Reuniones y agenda | HU-33 a HU-36 | 11 |
| M5 Informes | HU-38, HU-39 | 10 |
| M11 IA Local | HU-40 a HU-43 | 16 |
| M3 Control de equipos portátiles (opcional) | HU-49 a HU-57 | 37 |
| **Total** | todas las HU de este documento (cantidad: ERS §11) | **216** |

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación del borrador a partir del ERS y los CU v0.1 |
| 0.2 | 2026-10-27 | Ajuste de alcance (ADR-0018): se retiran HU-10 a HU-19, HU-25 y HU-37 y se incorporan HU-40 a HU-43 para M11 IA Local. Fila añadida en la v0.3: la v0.2 no registró su cambio. Cifras de esa versión: 31 HU y 108 story points (cifras históricas; el resumen de story points de esa versión sumaba 18 en M2 cuando sus HU sumaban 20) |
| 0.3 | 2026-10-30 | Alcance regional y módulos opcionales (ADR-0019): HU-10 a HU-19, HU-25 y HU-37 recuperan su identificador y su texto originales (del historial del repositorio) como historias del módulo opcional M1, con adiciones por SEG-08 y por activación por centro. Se añaden HU-44 a HU-48 (M4: módulos por centro, sesión, contraseña temporal y reinicio del segundo factor) y HU-49 a HU-57 (M3: portería, hipótesis sin diagnóstico). Se amplían HU-03 (interfaz «Centros» y código corto) y HU-41 (inferencia local no disponible) y se acotan a M1 activo los criterios de HU-06 y HU-38 que hablan de eventos. Resumen de story points recalculado. Sin totales de HU propios: las cifras vigentes están en el ERS §11 |
