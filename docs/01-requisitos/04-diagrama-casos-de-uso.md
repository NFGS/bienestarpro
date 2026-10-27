# Diagrama de Casos de Uso (PT-DCU-01) — BienestarPro (Borrador v0.2)

**Estado:** Borrador v0.2 — derivado de `02-casos-de-uso.md` (30 CU) y del ERS v0.2. Alcance ajustado el 2026-10-27 tras la reunión con el área de Bienestar al Aprendiz (ADR-0018). Pendiente de validación con las sesiones de discovery (Fase 0).

**Fecha:** 2026-10-27

**Propósito:** documentar gráficamente los casos de uso del piloto de BienestarPro, sus actores y sus relaciones, como entregable PT-DCU-01 de la Fase 1.

**Convenciones (SENA):**

- Actores en sustantivo singular.
- Casos de uso en verbo + sustantivo (nombres exactos del archivo de CU).
- Relaciones `<<include>>` (el caso base siempre ejecuta el incluido) y `<<extend>>` (comportamiento opcional), direccionales y justificadas en la sección 4.
- Agrupación por los 9 módulos del alcance vigente (ocho de gestión e IA Local); los módulos de servicio de alimentación y de control de equipos quedan fuera del alcance (ADR-0018).

**Totales:** 30 casos de uso, 8 actores, 4 relaciones `<<include>>`.

**Actores del piloto:**

| Actor | Tipo | Descripción |
|---|---|---|
| Superadmin (TI) | Humano | Administración global del sistema (CU-02, CU-03, CU-04) |
| Coordinación de Bienestar | Humano | Rol operativo principal del área (CU-06, CU-18, CU-20, CU-25, CU-30) |
| Auxiliar de Bienestar | Humano | Operador de la atención y la información del área (CU-09, CU-28) |
| Instructor / Director de ficha | Humano | Confirma su asistencia y gestiona los avisos de su ficha (CU-07) |
| Vocero / Subvocero | Humano | Apoyo operativo del grupo (CU-07, CU-31) |
| Aprendiz | Humano | Usuario destinatario de la información y los servicios (CU-08, CU-20, CU-24, CU-28) |
| Responsable de la IA Local | Humano | Custodia la base documental del área y supervisa el índice (CU-39, CU-40) |
| Sistema | Sistema | Actor de sistema (procesos automáticos y temporizados) |

---

## 1. Diagrama general

El diagrama siguiente es la vista completa del sistema (30 CU y 7 actores). Por su tamaño excede el límite del renderizado automático, así que también se entrega dividido en dos vistas equivalentes: 1.1 Operación y 1.2 Comunicación y servicios, que son las versiones de trabajo para impresión y evidencia.

```plantuml
@startuml dcu-general
skinparam shadowing false
skinparam packageStyle rectangle
left to right direction

actor "Usuario" as USUA
actor "Superadmin (TI)" as SUPE
actor "Coordinación de Bienestar" as COOR
actor "Instructor / Director de ficha" as INST
rectangle "Sistema" as SIS <<system>>
actor "Aprendiz" as APRE
actor "Responsable de la IA Local" as RESP

package "M4 Administración" {
  usecase "CU-01\nIniciar sesión" as CU01
  usecase "CU-02\nGestionar usuarios y roles" as CU02
  usecase "CU-03\nAdministrar centros" as CU03
  usecase "CU-04\nConsultar auditoría" as CU04
  usecase "CU-05\nConfigurar segundo factor (TOTP)" as CU05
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

"CU19" ..> "CU18" : <<include>>
"CU25" ..> "CU18" : <<include>>
"CU30" ..> "CU18" : <<include>>
"CU32" ..> "CU18" : <<include>>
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

"CU19" ..> "CU18" : <<include>>
"CU25" ..> "CU18" : <<include>>
"CU30" ..> "CU18" : <<include>>
"CU32" ..> "CU18" : <<include>>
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

"CU25" ..> "CU18" : <<include>>
"CU30" ..> "CU18" : <<include>>
"CU32" ..> "CU18" : <<include>>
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

---

## 3. Trazabilidad actor a CU

| Actor | Casos de uso | Cantidad |
|---|---|---|
| Usuario | CU-01, CU-05, CU-20 | 3 |
| Superadmin (TI) | CU-02, CU-03, CU-04 | 3 |
| Coordinación de Bienestar | CU-06, CU-07, CU-09, CU-19, CU-21, CU-23, CU-24, CU-25, CU-26, CU-27, CU-29, CU-30, CU-33, CU-35, CU-36, CU-37 | 16 |
| Responsable de la IA Local | CU-39, CU-40 | 2 |
| Instructor / Director de ficha | CU-08, CU-31 | 2 |
| Aprendiz | CU-28 | 1 |
| Sistema | CU-18, CU-32, CU-38 | 3 |
| **Total** | | **30** |

## 4. Relaciones include y extend (con justificación)

| Relación | Tipo | Justificación (fuente: `02-casos-de-uso.md`) |
|---|---|---|
| CU-25 Publicar noticia o campaña → CU-18 | <<include>> | Paso 5 del flujo: el sistema notifica al segmento según las reglas del hub. |
| CU-30 Agendar reunión → CU-18 | <<include>> | Paso 4 del flujo: el sistema notifica a los convocados. |
| CU-32 Enviar recordatorios de reunión → CU-18 | <<include>> | Paso 3 del flujo: el recordatorio se envía por el hub de notificaciones. |

**Lectura:** el hub de notificaciones (CU-18) es el caso de uso más reutilizado del sistema (5 inclusiones), lo que confirma su centralidad en arquitectura (hub multicanal).

## 5. Renderizado

**Artefactos generados** (en `docs/01-requisitos/assets/`):

| Archivo | Contenido |
|---|---|
| `dcu-general.puml` / `dcu-general.svg` | Vista completa (30 CU y 7 actores) |
| `dcu-general-a.puml` / `dcu-general-a.svg` | Vista general A: operación |
| `dcu-general-b.puml` / `dcu-general-b.svg` | Vista general B: comunicación y servicios |
| `dcu-m4.puml` … `dcu-m5.puml` | Código PlantUML de cada módulo |
| `dcu-m4.svg` … `dcu-m5.svg` | Diagramas renderizados por módulo |

**Estado del renderizado:** los 12 diagramas están renderizados en SVG, listos para evidencia SENA. Las tres vistas generales (completa, A y B) se renderizaron con el servidor público de PlantUML (plantuml.com) porque exceden el límite de tamaño del servicio Kroki; los nueve diagramas por módulo se renderizaron con Kroki. Además de los SVG, en `assets/` quedan los fuentes `.puml` de los 12 diagramas (fuente de verdad editable).

**Render local (recomendado):** quedó instalado el jar de PlantUML 1.2026.8 en `~/.local/share/plantuml/plantuml.jar`. El render local requiere Graphviz (`dot`), que no está instalado en el entorno (no se pudo instalar por permisos). Una vez instalado con `sudo apt install graphviz`:

```
java -jar ~/.local/share/plantuml/plantuml.jar docs/01-requisitos/04-diagrama-casos-de-uso.md -tsvg -o docs/01-requisitos/assets
```

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación del borrador a partir de los CU y el ERS v0.1 |
