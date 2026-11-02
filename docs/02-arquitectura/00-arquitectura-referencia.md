# Arquitectura de Referencia — BienestarPro (Borrador v0.3)

**Estado:** Borrador v0.3 — Fase 2 (arquitectura). Consolida las decisiones de los ADRs 0002 a 0008, 0011 y 0013, ajustadas por ADR-0019 (alcance regional y módulos activables) y ADR-0020 (topología de despliegue, propuesta).

**Fecha:** 2026-10-30

**Propósito:** dar la vista de conjunto del sistema (contexto y contenedores), enlazar los artefactos de arquitectura y dejar explícitas las rutas transversales.

> **Nota de alcance (2026-10-30).** El producto sirve a toda la Regional Quindío en un solo despliegue multi-centro y tiene **once módulos**; el **MVP** son nueve (M4, M9, M2, M10, M6, M7, M8, M5 y M11). M1 (servicio de alimentación) y M3 (control de equipos) son módulos opcionales posteriores al MVP que cada centro activa o no ([ADR-0019](../adr/ADR-0019-alcance-regional-y-modulos-activables.md), que reemplaza parcialmente a ADR-0018 y por tanto a la nota siguiente en lo que dice de M1 y M3). El CCYT sigue siendo el centro piloto y el caso de estudio de la investigación. El diagrama de contenedores de §3 describe la topología de **demostración** en capas gratuitas con datos sintéticos (ADR-0007). La topología de **producción** propuesta es un servidor propio del SENA con Docker Compose y Caddy ([ADR-0020](../adr/ADR-0020-topologia-de-despliegue-de-referencia.md), propuesta pendiente de confirmación). El estilo arquitectónico y los módulos no cambian.

> **Nota de alcance (2026-10-27).** El alcance del proyecto se ajustó tras la reunión con el área de Bienestar al Aprendiz: el módulo de servicio de alimentación del área (M1) y el de control de equipos (M3) quedaron fuera del alcance, y la aplicación de IA Local (M11) pasó a formar parte del piloto. Este documento se ajusta solo en las partes que describen el alcance vigente; el resto de referencias (decisiones de ADR, contenedores, código en el repositorio) se conservan porque son de arquitectura, no de alcance.

---

## 1. Visión general

**Regla de oro:** que la información correcta llegue a la persona correcta en el momento correcto, sin que nadie tenga que recordárselo.

El producto comprende once módulos. El MVP, que es lo que valida el piloto, son nueve, todos en la fase F4: M4 (Administración), M9 (Fichas), M2 (Notificaciones), M10 (Contactos de emergencia), M6 (Noticias), M7 (Encuestas), M8 (Reuniones), M5 (Informes) y M11 (IA Local). El servicio de alimentación del área (M1) y el control de equipos (M3) son módulos opcionales posteriores al MVP, inactivos por defecto en cada centro (ADR-0019): M1 reutiliza el software que permanece en el repositorio y M3 no se ha construido ni tiene requisitos. Los requisitos de M1 se consultan en el ERS.

**Restricciones de diseño que explican la arquitectura:**

1. Costo directo casi nulo: producción en un servidor propio del SENA (ADR-0020, propuesta) y capas gratuitas solo para demostraciones con datos sintéticos (ADR-0007).
2. Equipo semillero pequeño (monolito modular antes que microservicios; ADR-0002).
3. Usuarios con baja alfabetización digital (PWA simple, offline-first; ADR-0008).
4. Ley 1581 de 2012 y datos de menores (RLS, auditoría, anonimato; ADR-0003 y ADR-0011).
5. Multi-centro desde el día 1 (alcance regional en un solo despliegue; ADR-0003 y ADR-0019).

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

El diagrama siguiente es la topología de **demostración** con capas gratuitas y datos sintéticos (ADR-0007). La topología de **producción** propuesta (ADR-0020) reemplaza Vercel, Render, Neon y Upstash por un servidor propio del SENA con Docker Compose: `caddy` (HTTPS y mismo origen: `/` sirve la web y `/api` va a la API), `api`, `postgres` (con `pgvector`), `redis`, `ai` (sidecar FastAPI) y `ollama`. Solo Caddy publica puertos (80 y 443); el sidecar y Ollama quedan en la red interna.

```plantuml
@startuml arch-contenedores
title Arquitectura de contenedores — BienestarPro (demostración free-tier)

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
API --> DB : SQL (RLS por center_id)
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
- **Registro de módulos en dos niveles** (ADR-0019): disponibilidad por despliegue (`MODULES_AVAILABLE`) y activación por centro (`center_modules`, con RLS). Un guard en el servidor (`@ModuleGate`) rechaza con `MODULE_DISABLED` lo inactivo; el menú solo oculta.
- **Producción en servidor propio del SENA** con Docker Compose y Caddy (ADR-0020, propuesta pendiente de confirmación). Las capas gratuitas quedan solo para demostraciones con datos sintéticos, con criterios de migración a VPS (ADR-0007).

## 5. Mapa de módulos

Los nueve primeros son el MVP y lo que evalúa el piloto; el producto tiene once módulos (ADR-0019).

| Módulo | Contexto | Fase |
|---|---|---|
| M4 Administración | Identidad, RBAC/ABAC, centros, auditoría | Piloto (núcleo) |
| M9 Fichas por jornada | Programas, fichas, aprendices, instructores, consentimientos | Piloto (núcleo) |
| M2 Notificaciones | Hub multicanal, plantillas, preferencias, acuses | Piloto (núcleo) |
| M10 Contactos de emergencia | Directorio restringido con auditoría | Piloto |
| M6 Noticias y campañas | Publicación segmentada, analítica agregada | Piloto |
| M7 Encuestas | Encuestas con anonimato por diseño | Piloto |
| M8 Reuniones y agenda | Agenda, RSVP, actas | Piloto |
| M5 Informes | Informes consolidados, tablero | Piloto (cierre) |
| M11 IA Local | Consulta citada de la normativa y los manuales del área, clasificación de mensajes, ejecución local | Piloto |
| M1 Servicio de alimentación | Eventos de refrigerio, convocatoria, entrega con QR. Reutiliza `apps/api/src/events` | Opcional, posterior al MVP (inactivo por defecto) |
| M3 Control de equipos portátiles | Kiosco de ingreso y salida en portería. Sin código; requisitos por confirmar (RF-49 a RF-57, ERS v0.3) | Opcional, posterior al MVP (inactivo y no disponible) |

**Módulos opcionales posteriores al MVP:** M1 y M3. Cada centro los activa o no (solo el superadmin; ADR-0019). Quedan fuera de la evaluación de la investigación. El software de M1 permanece en el repositorio (`apps/api`); M3 depende de un diagnóstico de portería que aún no existe.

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
- Decisiones: `docs/adr/` (ADR-0002 a 0008, 0011, 0013, 0014, 0019 y 0020).
- Requisitos: `docs/01-requisitos/01-ers-borrador-v0.1.md`, `02-casos-de-uso.md`, `03-historias-usuario.md`, `04-diagrama-casos-de-uso.md`.
- Datos: `docs/02-arquitectura/01-modelo-datos.md`.
- Seguridad: `docs/02-arquitectura/03-threat-model.md`.
- Herramienta interna de investigación (no es el producto): `docs/02-arquitectura/open-notebook-motor-investigacion.md`.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-09 | Creación en Fase 2 (arquitectura) |
| 0.2 | 2026-10-27 | Alcance ajustado tras la reunión con el área de Bienestar al Aprendiz: nueve módulos (el de servicio de alimentación y el de control de equipos quedan fuera del alcance del proyecto; desde la v0.3, esos nueve son el MVP) y entrada de la IA Local con su sidecar en Python. |
| 0.3 | 2026-10-30 | Alcance regional (ADR-0019): once módulos en el producto y nueve en el MVP; M1 y M3 como módulos opcionales posteriores al MVP; registro de módulos activables. El diagrama de contenedores pasa a ser la topología de demostración y se describe la topología de producción propuesta (ADR-0020); el nombre de la columna de aislamiento es `center_id`. |
