# Arquitectura de Referencia — BienestarPro (Borrador v0.2)

**Estado:** Borrador v0.2 — Fase 2 (arquitectura). Consolida las decisiones de los ADRs 0002 a 0008, 0011 y 0013.

**Fecha:** 2026-10-27

**Propósito:** dar la vista de conjunto del sistema (contexto y contenedores), enlazar los artefactos de arquitectura y dejar explícitas las rutas transversales.

> **Nota de alcance (2026-10-27).** El alcance del proyecto se ajustó tras la reunión con el área de Bienestar al Aprendiz: el módulo de servicio de alimentación del área (M1) y el de control de equipos (M3) quedaron fuera del alcance, y la aplicación de IA Local (M11) pasó a formar parte del piloto. Este documento se ajusta solo en las partes que describen el alcance vigente; el resto de referencias (decisiones de ADR, contenedores, código en el repositorio) se conservan porque son de arquitectura, no de alcance.

---

## 1. Visión general

**Regla de oro:** que la información correcta llegue a la persona correcta en el momento correcto, sin que nadie tenga que recordárselo.

El alcance vigente del proyecto comprende nueve módulos, todos en la fase F4: M4 (Administración), M9 (Fichas), M2 (Notificaciones), M10 (Contactos de emergencia), M6 (Noticias), M7 (Encuestas), M8 (Reuniones), M5 (Informes) y M11 (IA Local). Los módulos de servicio de alimentación del área (M1) y de control de equipos (M3) quedan fuera del alcance del proyecto: sus requisitos están congelados en el ERS (§10) y su software permanece en el repositorio sin formar parte del alcance (ADR-0013).

**Restricciones de diseño que explican la arquitectura:**

1. Costo casi nulo en el piloto (capas gratuitas; ADR-0007).
2. Equipo semillero pequeño (monolito modular antes que microservicios; ADR-0002).
3. Usuarios con baja alfabetización digital (PWA simple, offline-first; ADR-0008).
4. Ley 1581 de 2012 y datos de menores (RLS, auditoría, anonimato; ADR-0003 y ADR-0011).
5. Multi-centro desde el día 1 (replicación nacional; ADR-0003).

## 2. Diagrama de contexto

```plantuml
@startuml arch-contexto
left to right direction
skinparam packageStyle rectangle
title Arquitectura de contexto — BienestarPro (piloto)

actor "Aprendiz" as APR
actor "Instructor" as INS
actor "Coordinación\nBienestar" as CB
actor "Auxiliar\nBienestar" as AB
actor "Responsable\nIA Local" as RIA

rectangle "BienestarPro\n(plataforma del proyecto)" as SYS {
  usecase "Gestión del área, notificaciones\ny servicios de bienestar del centro" as CORE
}

rectangle "Proveedores de mensajería" as MSG {
  cloud "Correo" as MAIL
  cloud "WhatsApp\n(Meta Cloud API)" as WA
  cloud "Push web\n(VAPID)" as PUSH
}

rectangle "Sistemas SENA (fuera del piloto)" as SENA {
  cloud "Sofía Plus / Territorium\n(solo diagnóstico)" as SOFIA
}

APR --> SYS
INS --> SYS
CB --> SYS
AB --> SYS
RIA --> SYS

SYS --> MAIL
SYS --> WA
SYS --> PUSH
SYS ..> SOFIA : futuro (no piloto)

@enduml
```

## 3. Diagrama de contenedores

```plantuml
@startuml arch-contenedores
title Arquitectura de contenedores — BienestarPro (piloto free-tier)

actor "Usuarios\ndel centro" as U

rectangle "Borde" {
  node "PWA\nReact 19 + Vite + Workbox\n(Vercel)\noffline-first + cola IndexedDB" as PWA
}

rectangle "Servicios (Render)" {
  node "API core\nNestJS + Fastify\n(modulos M1-M11)" as API
  node "Workers\nBullMQ" as WORK
  node "Sidecar Python\nFastAPI\n(ETL, informes, IA local)" as AISVC
}

rectangle "Datos gestionados" {
  database "PostgreSQL + RLS\n(Neon)" as DB
  database "Redis\n(Upstash)" as REDIS
}

cloud "Correo / WhatsApp / Push" as MSG

U --> PWA
PWA --> API : HTTPS/JSON
API --> DB : SQL (RLS por centro_id)
API --> REDIS : colas
WORK --> REDIS
WORK --> MSG : adaptadores por canal
API --> AISVC : HTTP interno
AISVC ..> DB : vistas de lectura (futuro)

note bottom of PWA
  Las operaciones de campo del area
  funcionan sin red; sincronizacion
  idempotente (ADR-0008)
end note

note bottom of API
  Hub de notificaciones: outbox
  transaccional + cascada
  push -> WhatsApp -> correo (ADR-0004)
end note

@enduml
```

## 4. Estilo arquitectónico

- **Monolito modular por dominios** (NestJS) + **sidecar Python** para datos e IA (ADR-0002).
- **Multi-tenant por fila** con RLS en PostgreSQL (ADR-0003).
- **Hub de notificaciones** con outbox + BullMQ + adaptadores (ADR-0004); automatización 100% en código (ADR-0005).
- **Identidad propia** con puerto de federación y TOTP en roles sensibles (ADR-0006).
- **PWA offline-first** con idempotencia por UUID de cliente (ADR-0008).
- **Piloto en capas gratuitas** con criterios de migración a VPS (ADR-0007).

## 5. Mapa de módulos

| Módulo | Contexto | Fase |
|---|---|---|
| M4 Administración | Identidad, RBAC/ABAC, centros, auditoría | Piloto |
| M9 Fichas por jornada | Programas, fichas, aprendices, instructores, consentimientos | Piloto |
| M2 Notificaciones | Hub multicanal, plantillas, preferencias, acuses | Piloto |
| M10 Contactos de emergencia | Directorio restringido con auditoría | Piloto |
| M6 Noticias y campañas | Publicación segmentada, analítica agregada | Piloto |
| M7 Encuestas | Encuestas con anonimato por diseño | Piloto |
| M8 Reuniones y agenda | Agenda, RSVP, actas | Piloto |
| M5 Informes | Informes consolidados, tablero | Piloto (cierre) |
| M11 IA Local | Consulta citada de la normativa y los manuales del área, clasificación de mensajes, ejecución local | Piloto |

**Módulos fuera del alcance del proyecto:** servicio de alimentación del área (M1) y control de equipos (M3). Sus requisitos están congelados en el ERS (§10); su software permanece en el repositorio (`apps/api`) y no forma parte del alcance del proyecto.

## 6. Rutas transversales

1. **Notificaciones:** todo aviso pasa por el hub (ADR-0004); la convocatoria, recordatorios y campañas lo reutilizan.
2. **Aislamiento:** toda consulta y escritura pasa por el contexto de centro + RLS (ADR-0003).
3. **Auditoría:** acciones críticas y lecturas de datos sensibles en bitácora de solo inserción (threat model §5).
4. **Offline:** operaciones críticas con cola local + UUID de cliente; el servidor es idempotente (ADR-0008).
5. **Privacidad:** minimización, anonimato por diseño en encuestas, exportables sin contactos de emergencia (ADR-0011).

## 7. Estructura del repositorio

| Ruta | Contenido |
|---|---|
| `apps/` | Aplicaciones (PWA, API, sidecar) |
| `packages/contracts` | Superficie pública de la API y tipos compartidos (no romper sin actualizar) |
| `infra/` | Despliegue (incluye el motor de investigación, herramienta interna) |
| `docs/00-discovery` … `docs/03-ux` | Artefactos por fase |

## 8. Artefactos relacionados

- Diagramas: `docs/02-arquitectura/assets/` (fuente `.puml` y SVG renderizado de contexto y contenedores).
- Decisiones: `docs/adr/` (ADR-0002 a 0008, 0011, 0013 y 0014).
- Requisitos: `docs/01-requisitos/01-ers-borrador-v0.1.md`, `02-casos-de-uso.md`, `03-historias-usuario.md`, `04-diagrama-casos-de-uso.md`.
- Datos: `docs/02-arquitectura/01-modelo-datos.md`.
- Seguridad: `docs/02-arquitectura/03-threat-model.md`.
- Herramienta interna de investigación (no es el producto): `docs/02-arquitectura/open-notebook-motor-investigacion.md`.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación en Fase 2 (arquitectura) |
| 0.2 | 2026-10-27 | Alcance ajustado tras la reunión con el área de Bienestar al Aprendiz: nueve módulos (el de servicio de alimentación y el de control de equipos quedan fuera del alcance del proyecto) y entrada de la IA Local con su sidecar en Python. |
