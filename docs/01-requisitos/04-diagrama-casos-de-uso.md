# Diagrama de Casos de Uso (PT-DCU-01) — BienestarPro (Borrador v0.3)

**Estado:** Borrador v0.3 — derivado de `02-casos-de-uso.md` v0.3 y del ERS v0.3. Alcance regional y módulos opcionales según el ADR-0019 (que reemplaza parcialmente al ADR-0018). Pendiente de validación con las sesiones de discovery (Fase 0).

**Fecha:** 2026-10-30

**Propósito:** documentar gráficamente los casos de uso del producto de BienestarPro, sus actores y sus relaciones, como entregable PT-DCU-01 de la Fase 1.

**Convenciones (SENA):**

- Actores en sustantivo singular.
- Casos de uso en verbo + sustantivo (nombres exactos del archivo de CU).
- Relaciones `<<include>>` (el caso base siempre ejecuta el incluido) y `<<extend>>` (comportamiento opcional), direccionales y justificadas en la sección 4. Un par de casos de uso no tiene `include` y `extend` a la vez.
- Agrupación por los once módulos del producto: los nueve del MVP y los dos opcionales posteriores al MVP (M1 y M3), que además se dibujan aparte (vista 1.3 y diagramas 2.9 y 2.10).
- Los diagramas nuevos o modificados en la v0.3 (M4, M1 y M3) dibujan las asociaciones del actor primario con cada caso de uso. Los demás conservan el estilo de la v0.2, sin asociaciones; la sección 3 da la trazabilidad actor–CU de todos. Un caso de uso que solo se ejecuta incluido por otros (CU-48) no lleva asociación directa.

**Cifras:** el diagrama dibuja todos los casos de uso del archivo de CU; su cantidad se lee en el ERS §11. Actores y relaciones se cuentan en las secciones 3 y 4: 10 actores, 8 relaciones `<<include>>` y 3 relaciones `<<extend>>`.

**Actores del producto:**

| Actor | Tipo | Descripción |
|---|---|---|
| Usuario | Humano | Cualquier persona con cuenta; actor genérico de los casos de acceso y de preferencias |
| Superadmin (TI) | Humano | Administración regional: usuarios, centros, módulos por centro, auditoría y reinicio del segundo factor |
| Coordinación de Bienestar | Humano | Rol operativo principal del área en su centro |
| Auxiliar de Bienestar | Humano | Operador de las entregas y los cupos de refrigerios (M1, opcional) |
| Instructor / Director de ficha | Humano | Consulta su directorio de fichas y gestiona su asistencia a reuniones |
| Aprendiz | Humano | Destinatario de la información y los servicios |
| Responsable de la IA Local | Humano | Custodia la base documental del área y supervisa el índice |
| Cafetería | Humano | Consulta el consolidado diario y marca la preparación (M1, opcional) |
| Vigilante / Portería | Humano | Registra ingresos, salidas y visitantes en el kiosco (M3, opcional) |
| Sistema | Sistema | Actor de sistema (procesos automáticos y temporizados) |

El Vocero / Subvocero y el Visitante figuran en el ERS §3, pero ninguno es actor primario de un caso de uso (el visitante es una entidad que registra el vigilante): no se dibujan.

---

## 1. Diagrama general

El diagrama siguiente es la vista completa del sistema (todos los casos de uso y los actores del producto). Por su tamaño excede el límite del renderizado automático, así que también se entrega dividido en tres vistas equivalentes: 1.1 Operación y comunicación, 1.2 Atención, servicios e IA Local y 1.3 Módulos opcionales posteriores al MVP, que son las versiones de trabajo para impresión y evidencia.

```plantuml
@startuml dcu-general
skinparam shadowing false
skinparam packageStyle rectangle
left to right direction

actor "Usuario" as USUA
actor "Superadmin (TI)" as SUPE
actor "Coordinación de Bienestar" as COOR
actor "Instructor / Director de ficha" as INST
actor "Auxiliar de Bienestar" as AUXI
actor "Cafetería" as CAFE
actor "Vigilante / Portería" as VIGI
rectangle "Sistema" as SIS <<system>>
actor "Aprendiz" as APRE
actor "Responsable de la IA Local" as RESP

package "M4 Administración" {
  usecase "CU-01\nIniciar sesión" as CU01
  usecase "CU-02\nGestionar usuarios y roles" as CU02
  usecase "CU-03\nAdministrar centros" as CU03
  usecase "CU-04\nConsultar auditoría" as CU04
  usecase "CU-05\nConfigurar segundo factor (TOTP)" as CU05
  usecase "CU-41\nActivar y desactivar módulos de un centro" as CU41
  usecase "CU-42\nConsultar los módulos activos del centro" as CU42
  usecase "CU-43\nRenovar y cerrar la sesión" as CU43
  usecase "CU-44\nCambiar la contraseña en el primer ingreso" as CU44
  usecase "CU-45\nReiniciar el segundo factor de un usuario" as CU45
}
package "M9 Fichas por jornada" {
  usecase "CU-06\nGestionar programas y fichas" as CU06
  usecase "CU-07\nGestionar aprendices e instructores" as CU07
  usecase "CU-08\nConsultar directorio de fichas" as CU08
  usecase "CU-09\nGestionar consentimientos de datos" as CU09
}
package "M1 Servicio de alimentación (opcional)" {
  usecase "CU-10\nCrear evento de refrigerio" as CU10
  usecase "CU-11\nConvocar aprendices" as CU11
  usecase "CU-12\nConfirmar asistencia" as CU12
  usecase "CU-13\nAjustar cupos" as CU13
  usecase "CU-14\nRegistrar entrega de refrigerio" as CU14
  usecase "CU-15\nGenerar consolidado para cafetería" as CU15
  usecase "CU-16\nCerrar evento de refrigerio" as CU16
  usecase "CU-17\nConsultar historial de entregas" as CU17
  usecase "CU-22\nProgramar recordatorios de evento" as CU22
  usecase "CU-34\nGenerar planilla de entrega exportable" as CU34
}
package "M2 Notificaciones" {
  usecase "CU-18\nEnviar notificación multicanal" as CU18
  usecase "CU-19\nGestionar plantillas de mensajes" as CU19
  usecase "CU-20\nConfigurar preferencias de notificación" as CU20
  usecase "CU-21\nConsultar acuses de entrega" as CU21
}
package "M10 Contactos de emergencia" {
  usecase "CU-23\nRegistrar contactos de emergencia" as CU23
  usecase "CU-24\nConsultar contactos de emergencia" as CU24
}
package "M6 Noticias y campañas" {
  usecase "CU-25\nPublicar noticia o campaña" as CU25
  usecase "CU-26\nConsultar analítica de campañas" as CU26
}
package "M7 Encuestas" {
  usecase "CU-27\nCrear encuesta" as CU27
  usecase "CU-28\nAplicar encuesta" as CU28
  usecase "CU-29\nConsultar resultados de encuesta" as CU29
}
package "M8 Reuniones y agenda" {
  usecase "CU-30\nAgendar reunión" as CU30
  usecase "CU-31\nGestionar confirmaciones de reunión" as CU31
  usecase "CU-32\nEnviar recordatorios de reunión" as CU32
  usecase "CU-33\nRegistrar acta de reunión" as CU33
}
package "M5 Informes" {
  usecase "CU-35\nGenerar informe consolidado periódico" as CU35
  usecase "CU-36\nConsultar tablero de indicadores" as CU36
}
package "M11 IA Local" {
  usecase "CU-37\nConsultar la normativa del área con la IA Local" as CU37
  usecase "CU-38\nClasificar un mensaje por tema y tono" as CU38
  usecase "CU-39\nIndexar la base documental local" as CU39
  usecase "CU-40\nSupervisar la base de conocimiento de la IA Local" as CU40
}
package "M3 Control de equipos portátiles (opcional)" {
  usecase "CU-46\nRegistrar el ingreso de un equipo portátil" as CU46
  usecase "CU-47\nRegistrar la salida de un equipo portátil" as CU47
  usecase "CU-48\nIdentificar al propietario y al equipo" as CU48
  usecase "CU-49\nRegistrar un visitante" as CU49
  usecase "CU-50\nConsultar el historial de ingresos y salidas" as CU50
  usecase "CU-51\nGenerar el reporte de portería" as CU51
  usecase "CU-52\nSincronizar los registros de portería sin conexión" as CU52
  usecase "CU-53\nIniciar la sesión de portería" as CU53
}

CU25 ..> CU18 : <<include>>
CU30 ..> CU18 : <<include>>
CU32 ..> CU18 : <<include>>
CU11 ..> CU18 : <<include>>
CU22 ..> CU18 : <<include>>
CU46 ..> CU48 : <<include>>
CU47 ..> CU48 : <<include>>
CU53 ..> CU01 : <<include>>
CU13 ..> CU10 : <<extend>>
CU44 ..> CU01 : <<extend>>
CU49 ..> CU48 : <<extend>>
@enduml
```

---

### 1.1 Vista general A — Operación y comunicación (M4, M9, M2)

```plantuml
@startuml dcu-general-a
skinparam packageStyle rectangle
title DCU-01A — Vista general: operación y comunicación (M4, M9, M2)

actor "Usuario" as USUA
actor "Superadmin (TI)" as SUPE
actor "Coordinación de Bienestar" as COOR
actor "Instructor / Director de ficha" as INST
rectangle "Sistema" as SIS <<system>>

package "M4 Administración" {
  usecase "CU-01\nIniciar sesión" as CU01
  usecase "CU-02\nGestionar usuarios y roles" as CU02
  usecase "CU-03\nAdministrar centros" as CU03
  usecase "CU-04\nConsultar auditoría" as CU04
  usecase "CU-05\nConfigurar segundo factor (TOTP)" as CU05
  usecase "CU-41\nActivar y desactivar módulos de un centro" as CU41
  usecase "CU-42\nConsultar los módulos activos del centro" as CU42
  usecase "CU-43\nRenovar y cerrar la sesión" as CU43
  usecase "CU-44\nCambiar la contraseña en el primer ingreso" as CU44
  usecase "CU-45\nReiniciar el segundo factor de un usuario" as CU45
}
package "M9 Fichas por jornada" {
  usecase "CU-06\nGestionar programas y fichas" as CU06
  usecase "CU-07\nGestionar aprendices e instructores" as CU07
  usecase "CU-08\nConsultar directorio de fichas" as CU08
  usecase "CU-09\nGestionar consentimientos de datos" as CU09
}
package "M2 Notificaciones" {
  usecase "CU-18\nEnviar notificación multicanal" as CU18
  usecase "CU-19\nGestionar plantillas de mensajes" as CU19
  usecase "CU-20\nConfigurar preferencias de notificación" as CU20
  usecase "CU-21\nConsultar acuses de entrega" as CU21
}

CU44 ..> CU01 : <<extend>>
@enduml
```

### 1.2 Vista general B — Atención, servicios e IA Local (M10, M6, M7, M8, M5, M11)

```plantuml
@startuml dcu-general-b
skinparam packageStyle rectangle
title DCU-01B — Vista general: atención, servicios e IA Local (M10, M6, M7, M8, M5, M11)

actor "Coordinación de Bienestar" as COOR
actor "Aprendiz" as APRE
actor "Instructor / Director de ficha" as INST
rectangle "Sistema" as SIS <<system>>
actor "Responsable de la IA Local" as RESP

package "M10 Contactos de emergencia" {
  usecase "CU-23\nRegistrar contactos de emergencia" as CU23
  usecase "CU-24\nConsultar contactos de emergencia" as CU24
}
package "M6 Noticias y campañas" {
  usecase "CU-25\nPublicar noticia o campaña" as CU25
  usecase "CU-26\nConsultar analítica de campañas" as CU26
}
package "M7 Encuestas" {
  usecase "CU-27\nCrear encuesta" as CU27
  usecase "CU-28\nAplicar encuesta" as CU28
  usecase "CU-29\nConsultar resultados de encuesta" as CU29
}
package "M8 Reuniones y agenda" {
  usecase "CU-30\nAgendar reunión" as CU30
  usecase "CU-31\nGestionar confirmaciones de reunión" as CU31
  usecase "CU-32\nEnviar recordatorios de reunión" as CU32
  usecase "CU-33\nRegistrar acta de reunión" as CU33
}
package "M5 Informes" {
  usecase "CU-35\nGenerar informe consolidado periódico" as CU35
  usecase "CU-36\nConsultar tablero de indicadores" as CU36
}
package "M11 IA Local" {
  usecase "CU-37\nConsultar la normativa del área con la IA Local" as CU37
  usecase "CU-38\nClasificar un mensaje por tema y tono" as CU38
  usecase "CU-39\nIndexar la base documental local" as CU39
  usecase "CU-40\nSupervisar la base de conocimiento de la IA Local" as CU40
}

usecase "CU-18\nEnviar notificación multicanal" as CU18
note right of CU18
  Caso de uso de M2 (vista 1.1).
end note

CU25 ..> CU18 : <<include>>
CU30 ..> CU18 : <<include>>
CU32 ..> CU18 : <<include>>
@enduml
```

### 1.3 Vista general C — Módulos opcionales posteriores al MVP (M1, M3)

```plantuml
@startuml dcu-general-c
skinparam packageStyle rectangle
title DCU-01C — Vista general: módulos opcionales posteriores al MVP (M1, M3)

actor "Coordinación de Bienestar" as COOR
actor "Auxiliar de Bienestar" as AUXI
actor "Cafetería" as CAFE
actor "Aprendiz" as APRE
actor "Vigilante / Portería" as VIGI
rectangle "Sistema" as SIS <<system>>

package "M1 Servicio de alimentación (opcional)" {
  usecase "CU-10\nCrear evento de refrigerio" as CU10
  usecase "CU-11\nConvocar aprendices" as CU11
  usecase "CU-12\nConfirmar asistencia" as CU12
  usecase "CU-13\nAjustar cupos" as CU13
  usecase "CU-14\nRegistrar entrega de refrigerio" as CU14
  usecase "CU-15\nGenerar consolidado para cafetería" as CU15
  usecase "CU-16\nCerrar evento de refrigerio" as CU16
  usecase "CU-17\nConsultar historial de entregas" as CU17
  usecase "CU-22\nProgramar recordatorios de evento" as CU22
  usecase "CU-34\nGenerar planilla de entrega exportable" as CU34
}
package "M3 Control de equipos portátiles (opcional)" {
  usecase "CU-46\nRegistrar el ingreso de un equipo portátil" as CU46
  usecase "CU-47\nRegistrar la salida de un equipo portátil" as CU47
  usecase "CU-48\nIdentificar al propietario y al equipo" as CU48
  usecase "CU-49\nRegistrar un visitante" as CU49
  usecase "CU-50\nConsultar el historial de ingresos y salidas" as CU50
  usecase "CU-51\nGenerar el reporte de portería" as CU51
  usecase "CU-52\nSincronizar los registros de portería sin conexión" as CU52
  usecase "CU-53\nIniciar la sesión de portería" as CU53
}

usecase "CU-18\nEnviar notificación multicanal" as CU18
usecase "CU-01\nIniciar sesión" as CU01
note right of CU18
  Caso de uso de M2 (vista 1.1).
end note
note right of CU01
  Caso de uso de M4 (vista 1.1).
end note

CU11 ..> CU18 : <<include>>
CU22 ..> CU18 : <<include>>
CU46 ..> CU48 : <<include>>
CU47 ..> CU48 : <<include>>
CU53 ..> CU01 : <<include>>
CU13 ..> CU10 : <<extend>>
CU49 ..> CU48 : <<extend>>
@enduml
```

---

## 2. Diagramas por módulo

### 2.1 M4 Administración

```plantuml
@startuml dcu-m4
left to right direction
skinparam packageStyle rectangle
title DCU-M4 — Administración

actor "Usuario" as USUA
actor "Superadmin (TI)" as SUPE

usecase "CU-01\nIniciar sesión" as CU01
usecase "CU-02\nGestionar usuarios y roles" as CU02
usecase "CU-03\nAdministrar centros" as CU03
usecase "CU-04\nConsultar auditoría" as CU04
usecase "CU-05\nConfigurar segundo factor (TOTP)" as CU05
usecase "CU-41\nActivar y desactivar módulos de un centro" as CU41
usecase "CU-42\nConsultar los módulos activos del centro" as CU42
usecase "CU-43\nRenovar y cerrar la sesión" as CU43
usecase "CU-44\nCambiar la contraseña en el primer ingreso" as CU44
usecase "CU-45\nReiniciar el segundo factor de un usuario" as CU45

USUA --> CU01
SUPE --> CU02
SUPE --> CU03
SUPE --> CU04
USUA --> CU05
SUPE --> CU41
USUA --> CU42
USUA --> CU43
USUA --> CU44
SUPE --> CU45
CU44 ..> CU01 : <<extend>>
@enduml
```

### 2.2 M9 Fichas por jornada

```plantuml
@startuml dcu-m9
left to right direction
skinparam packageStyle rectangle
title DCU-M9 — Fichas por jornada

actor "Coordinación de Bienestar" as COOR
actor "Instructor / Director de ficha" as INST

usecase "CU-06\nGestionar programas y fichas" as CU06
usecase "CU-07\nGestionar aprendices e instructores" as CU07
usecase "CU-08\nConsultar directorio de fichas" as CU08
usecase "CU-09\nGestionar consentimientos de datos" as CU09

@enduml
```

### 2.3 M11 IA Local

```plantuml
@startuml dcu-m11
left to right direction
skinparam packageStyle rectangle
title DCU-M11 — IA Local

actor "Coordinación de Bienestar" as COOR
rectangle "Sistema" as SIS <<system>>
actor "Responsable de la IA Local" as RESP

usecase "CU-37\nConsultar la normativa del área con la IA Local" as CU37
usecase "CU-38\nClasificar un mensaje por tema y tono" as CU38
usecase "CU-39\nIndexar la base documental local" as CU39
usecase "CU-40\nSupervisar la base de conocimiento de la IA Local" as CU40

@enduml
```

### 2.4 M10 Contactos de emergencia

```plantuml
@startuml dcu-m10
left to right direction
skinparam packageStyle rectangle
title DCU-M10 — Contactos de emergencia

actor "Coordinación de Bienestar" as COOR

usecase "CU-23\nRegistrar contactos de emergencia" as CU23
usecase "CU-24\nConsultar contactos de emergencia" as CU24

@enduml
```

### 2.5 M6 Noticias y campañas

```plantuml
@startuml dcu-m6
left to right direction
skinparam packageStyle rectangle
title DCU-M6 — Noticias y campañas

actor "Coordinación de Bienestar" as COOR

usecase "CU-25\nPublicar noticia o campaña" as CU25
usecase "CU-26\nConsultar analítica de campañas" as CU26

@enduml
```

### 2.6 M7 Encuestas

```plantuml
@startuml dcu-m7
left to right direction
skinparam packageStyle rectangle
title DCU-M7 — Encuestas

actor "Coordinación de Bienestar" as COOR
actor "Aprendiz" as APRE

usecase "CU-27\nCrear encuesta" as CU27
usecase "CU-28\nAplicar encuesta" as CU28
usecase "CU-29\nConsultar resultados de encuesta" as CU29

@enduml
```

### 2.7 M8 Reuniones y agenda

```plantuml
@startuml dcu-m8
left to right direction
skinparam packageStyle rectangle
title DCU-M8 — Reuniones y agenda

actor "Coordinación de Bienestar" as COOR
actor "Instructor / Director de ficha" as INST
rectangle "Sistema" as SIS <<system>>

usecase "CU-30\nAgendar reunión" as CU30
usecase "CU-31\nGestionar confirmaciones de reunión" as CU31
usecase "CU-32\nEnviar recordatorios de reunión" as CU32
usecase "CU-33\nRegistrar acta de reunión" as CU33

@enduml
```

### 2.8 M5 Informes

```plantuml
@startuml dcu-m5
left to right direction
skinparam packageStyle rectangle
title DCU-M5 — Informes

actor "Coordinación de Bienestar" as COOR

usecase "CU-35\nGenerar informe consolidado periódico" as CU35
usecase "CU-36\nConsultar tablero de indicadores" as CU36

@enduml
```

### 2.9 M1 Servicio de alimentación (opcional, posterior al MVP)

```plantuml
@startuml dcu-m1
left to right direction
skinparam packageStyle rectangle
title DCU-M1 — Servicio de alimentación (opcional, posterior al MVP)

actor "Coordinación de Bienestar" as COOR
actor "Auxiliar de Bienestar" as AUXI
actor "Aprendiz" as APRE
actor "Cafetería" as CAFE
actor "Sistema" as SIS

package "M1 Servicio de alimentación (opcional)" {
  usecase "CU-10\nCrear evento de refrigerio" as CU10
  usecase "CU-11\nConvocar aprendices" as CU11
  usecase "CU-12\nConfirmar asistencia" as CU12
  usecase "CU-13\nAjustar cupos" as CU13
  usecase "CU-14\nRegistrar entrega de refrigerio" as CU14
  usecase "CU-15\nGenerar consolidado para cafetería" as CU15
  usecase "CU-16\nCerrar evento de refrigerio" as CU16
  usecase "CU-17\nConsultar historial de entregas" as CU17
  usecase "CU-22\nProgramar recordatorios de evento" as CU22
  usecase "CU-34\nGenerar planilla de entrega exportable" as CU34
}

usecase "CU-18\nEnviar notificación multicanal" as CU18
note right of CU18
  Caso de uso de M2 (vista 1.1).
end note

COOR --> CU10
SIS --> CU11
APRE --> CU12
AUXI --> CU13
AUXI --> CU14
CAFE --> CU15
COOR --> CU16
APRE --> CU17
COOR --> CU22
COOR --> CU34
CU11 ..> CU18 : <<include>>
CU22 ..> CU18 : <<include>>
CU13 ..> CU10 : <<extend>>
@enduml
```

### 2.10 M3 Control de equipos portátiles en portería (opcional, posterior al MVP)

```plantuml
@startuml dcu-m3
left to right direction
skinparam packageStyle rectangle
title DCU-M3 — Control de equipos portátiles en portería (opcional, posterior al MVP)

actor "Vigilante / Portería" as VIGI
actor "Coordinación de Bienestar" as COOR
actor "Sistema" as SIS

package "M3 Control de equipos portátiles (opcional)" {
  usecase "CU-46\nRegistrar el ingreso de un equipo portátil" as CU46
  usecase "CU-47\nRegistrar la salida de un equipo portátil" as CU47
  usecase "CU-48\nIdentificar al propietario y al equipo" as CU48
  usecase "CU-49\nRegistrar un visitante" as CU49
  usecase "CU-50\nConsultar el historial de ingresos y salidas" as CU50
  usecase "CU-51\nGenerar el reporte de portería" as CU51
  usecase "CU-52\nSincronizar los registros de portería sin conexión" as CU52
  usecase "CU-53\nIniciar la sesión de portería" as CU53
}

usecase "CU-01\nIniciar sesión" as CU01
note right of CU01
  Caso de uso de M4 (diagrama 2.1).
end note

VIGI --> CU46
VIGI --> CU47
VIGI --> CU49
VIGI --> CU50
COOR --> CU51
SIS --> CU52
VIGI --> CU53
CU46 ..> CU48 : <<include>>
CU47 ..> CU48 : <<include>>
CU53 ..> CU01 : <<include>>
CU49 ..> CU48 : <<extend>>
@enduml
```

---

## 3. Trazabilidad actor a CU

| Actor | Casos de uso (actor primario) | Cantidad |
|---|---|---|
| Usuario | CU-01, CU-05, CU-20, CU-42, CU-43, CU-44 | 6 |
| Superadmin (TI) | CU-02, CU-03, CU-04, CU-41, CU-45 | 5 |
| Coordinación de Bienestar | CU-06, CU-07, CU-09, CU-10, CU-16, CU-19, CU-21, CU-22, CU-23, CU-24, CU-25, CU-26, CU-27, CU-29, CU-30, CU-33, CU-34, CU-35, CU-36, CU-37, CU-51 | 21 |
| Auxiliar de Bienestar | CU-13, CU-14 | 2 |
| Instructor / Director de ficha | CU-08, CU-31 | 2 |
| Aprendiz | CU-12, CU-17, CU-28 | 3 |
| Responsable de la IA Local | CU-39, CU-40 | 2 |
| Cafetería | CU-15 | 1 |
| Vigilante / Portería | CU-46, CU-47, CU-48, CU-49, CU-50, CU-53 | 6 |
| Sistema | CU-11, CU-18, CU-32, CU-38, CU-52 | 5 |

Cada caso de uso tiene un único actor primario, de modo que la suma de la columna «Cantidad» coincide con el total de casos de uso del ERS §11.

## 4. Relaciones include y extend (con justificación)

| Relación | Tipo | Justificación (fuente: `02-casos-de-uso.md`) |
|---|---|---|
| CU-25 Publicar noticia o campaña → CU-18 | <<include>> | Paso 5 del flujo: el sistema publica y notifica al segmento según las reglas del hub. |
| CU-30 Agendar reunión → CU-18 | <<include>> | Paso 4 del flujo: el sistema notifica a los convocados. |
| CU-32 Enviar recordatorios de reunión → CU-18 | <<include>> | Paso 3 del flujo: el recordatorio se envía por el hub de notificaciones. |
| CU-11 Convocar aprendices → CU-18 | <<include>> | Paso 3 del flujo: el sistema envía la convocatoria por el hub de notificaciones. |
| CU-22 Programar recordatorios de evento → CU-18 | <<include>> | Paso 4 del flujo: el envío del recordatorio es un envío multicanal. |
| CU-46 Registrar el ingreso de un equipo portátil → CU-48 | <<include>> | Paso 2 del flujo: el actor identifica al propietario y al equipo. |
| CU-47 Registrar la salida de un equipo portátil → CU-48 | <<include>> | Paso 2 del flujo: el actor identifica al propietario y al equipo. |
| CU-53 Iniciar la sesión de portería → CU-01 | <<include>> | Paso 2 del flujo: el sistema valida las credenciales como en el inicio de sesión. |
| CU-13 Ajustar cupos → CU-10 | <<extend>> | FA-2 de CU-10: solo si el cálculo no coincide con lo esperado, el actor ajusta cupos antes de publicar. |
| CU-44 Cambiar la contraseña en el primer ingreso → CU-01 | <<extend>> | FA-4 de CU-01: solo si la cuenta tiene contraseña temporal, el sistema exige el cambio de contraseña. |
| CU-49 Registrar un visitante → CU-48 | <<extend>> | FA-2 de CU-48 y FA-1 de CU-46: solo si el propietario es una persona externa sin registro, se registra como visitante. |

**Lectura:** el hub de notificaciones (CU-18) es el caso de uso más reutilizado del sistema (5 inclusiones: CU-11, CU-22, CU-25, CU-30 y CU-32), lo que confirma su centralidad en la arquitectura (hub multicanal). Las inclusiones de M3 (CU-48 y CU-01) y las tres extensiones son nuevas o corregidas en la v0.3.

## 5. Renderizado

**Fuentes y artefactos** (en `docs/01-requisitos/assets/`):

| Archivo | Contenido | Estado respecto de esta versión |
|---|---|---|
| `dcu-general.puml` / `dcu-general.svg` | Vista completa | Desactualizado (v0.2) |
| `dcu-general-a.puml` / `dcu-general-a.svg` | Vista general A | Desactualizado (v0.2) |
| `dcu-general-b.puml` / `dcu-general-b.svg` | Vista general B | Desactualizado (v0.2) |
| `dcu-m4.puml` / `dcu-m4.svg` | M4 Administración | Desactualizado (v0.2) |
| `dcu-m2.puml`, `dcu-m5.puml` a `dcu-m11.puml` y sus `.svg` | Diagramas por módulo sin cambios | Vigentes |
| `dcu-m1.puml.obsoleto-36CU` / `dcu-m1.svg.obsoleto-36CU` | M1 de la v0.1 (36 CU) | Obsoleto; se sustituye por el diagrama 2.9 |
| (sin archivo) | Vista general C, M1 (2.9) y M3 (2.10) | Pendientes de generar |

**Estado del renderizado:** los diagramas de este documento (fuente de verdad editable) están al día; los archivos de `assets/` conservan el contenido de la v0.2 y deben regenerarse, porque esta versión solo actualiza Markdown. Los SVG de la v0.2 se renderizaron con el servidor público de PlantUML (vistas generales) y con Kroki (diagramas por módulo).

**Render local (recomendado):** el jar de PlantUML 1.2026.8 está en `~/.local/share/plantuml/plantuml.jar`. El render local requiere Graphviz (`dot`), que no está instalado en el entorno. Una vez instalado con `sudo apt install graphviz`:

```
java -jar ~/.local/share/plantuml/plantuml.jar docs/01-requisitos/04-diagrama-casos-de-uso.md -tsvg -o docs/01-requisitos/assets
```

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación del borrador a partir de los CU y el ERS v0.1 |
| 0.2 | 2026-10-27 | Ajuste de alcance (ADR-0018): diagramas reducidos a los casos de uso del alcance vigente e incorporación de M11 IA Local. Fila añadida en la v0.3: la v0.2 no registró su cambio |
| 0.3 | 2026-10-30 | Alcance regional y módulos opcionales (ADR-0019): se dibujan los CU de M1 recuperados (CU-10 a CU-17, CU-22, CU-34) y los nuevos de M4 (CU-41 a CU-45) y M3 (CU-46 a CU-53); vista general C, diagramas 2.9 (M1) y 2.10 (M3) y asociaciones actor–CU en los diagramas nuevos o modificados. Se corrige la vista B (CU-18 declarado como referencia externa) y se retira la relación `<<include>>` de CU-19 hacia CU-18, que ni el flujo de CU-19 ni la sección 4 respaldaban. Actores y relaciones recalculados a partir del archivo de CU; sin totales de CU propios (ERS §11). Los SVG de `assets/` siguen siendo los de la v0.2 |
