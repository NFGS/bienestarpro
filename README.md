# BienestarPro

[![CI](https://github.com/NFGS/bienestarpro/actions/workflows/ci.yml/badge.svg)](https://github.com/NFGS/bienestarpro/actions/workflows/ci.yml)

> Sistema de gestión integral para el área de Bienestar al Aprendiz — Centro de Comercio y Turismo, SENA Regional Quindío (Armenia).

BienestarPro es una plataforma web progresiva (PWA) multi-plataforma que centraliza la gestión operativa y la comunicación del área de Bienestar al Aprendiz: notificaciones multicanal (correo, WhatsApp y push), fichas por jornada, contactos de emergencia, noticias y campañas, encuestas, reuniones y agenda, informes consolidados y una aplicación de **IA Local** que responde con citas sobre la normativa y los manuales del área, con ejecución dentro de la infraestructura del área.

> **Estado del proyecto:** en desarrollo. El piloto de 1–2 fichas **no ha comenzado**.

**Doble naturaleza del proyecto:**

- Proyecto formativo del Tecnólogo en Análisis y Desarrollo de Software (ADSO) — SENA.
- Proyecto de I+D+i en curso del Semillero de investigación E-QUID (rol: semillerista).

## Estado

| Fase | Estado |
|---|---|
| 0 — Discovery | En curso — instrumentos listos; sesiones de campo pendientes |
| 1 — Requisitos | Documentados (ERS v0.2: 34 RF, 30 casos de uso, 31 historias de usuario, 9 diagramas por módulo) — pendientes de validar con el área |
| 2 — Arquitectura | Documentado (14 ADR redactados, modelo de datos, threat model, referencia) |
| 3 — UX | En curso (prototipo, design system v0.1, capturas e instrumento de validación listos; falta la validación con usuarios) |
| 4 — Construcción + piloto | En curso (rebanada 8 completa: M8 Reuniones; siguiente: M5 Informes y M11 IA Local) |
| 5 — Post-piloto (evaluación pre/post y SUS) | Pendiente |
| 6 — Cierre y productos de investigación | Pendiente |

## Documentación clave

| Documento | Ubicación |
|---|---|
| Especificación del sistema | [`SPEC.md`](./SPEC.md) |
| Reglas para agentes y desarrolladores | [`AGENTS.md`](./AGENTS.md) |
| Decisiones de arquitectura (ADRs) | [`docs/adr/`](./docs/adr/) |
| Discovery (Fase 0) | [`docs/00-discovery/`](./docs/00-discovery/) |
| Requisitos (Fase 1) | [`docs/01-requisitos/`](./docs/01-requisitos/) |
| Arquitectura (Fase 2) | [`docs/02-arquitectura/`](./docs/02-arquitectura/) |
| UX (Fase 3) | [`docs/03-ux/`](./docs/03-ux/) |
| Construcción (Fase 4) | [`docs/04-construccion/`](./docs/04-construccion/) |
| Investigación (I+D+i del SENA) | [`docs/sennova/`](./docs/sennova/) |

## Estructura del repositorio

> **Alcance del proyecto.** El alcance vigente son **nueve módulos**: ocho de gestión y la aplicación de IA Local
> (ADR-0018). El código del **servicio de alimentación** (`apps/api/src/events` y las pantallas de eventos y
> entrega) y el de **control de equipos** se conserva en el repositorio como registro de lo construido, pero
> **no forma parte del alcance** ni de lo que se valida en el piloto. La descripción del proyecto (ERS, casos de
> uso, historias de usuario, protocolo, póster y ponencia) refleja el alcance vigente.

```
BienestarPro/
├── apps/
│   ├── web/          # App web (React 19 + Vite); capa PWA offline pendiente (ADR-0008)
│   ├── api/          # Backend modular (NestJS)
│   └── ai/           # Sidecar Python (FastAPI): ETL, informes, IA/RAG
├── packages/
│   ├── contracts/    # Contratos compartidos (OpenAPI/Zod) — en construcción
│   └── ui/           # Design system
├── infra/            # Docker Compose, Caddy, scripts de despliegue
├── docs/             # Documentación del proyecto
│   ├── 00-discovery/
│   ├── 01-requisitos/
│   ├── 02-arquitectura/
│   ├── 03-ux/
│   ├── 04-construccion/
│   ├── adr/
│   └── sennova/
├── SPEC.md
├── AGENTS.md
└── README.md
```

## Stack (resumen)

| Capa | Tecnología |
|---|---|
| PWA | React 19 + TypeScript + Vite (capa offline con Workbox pendiente: ADR-0008) |
| API | NestJS (Node LTS) — monolito modular |
| IA/automatización | Python (FastAPI) + BullMQ (colas) |
| Base de datos | PostgreSQL (con RLS multi-centro) |
| Notificaciones | Hub propio: correo + WhatsApp + push web |
| Despliegue piloto | Capas gratuitas (Neon, Upstash, Render, Vercel) — a definir con el área antes del piloto |

Detalle completo y decisiones en [`SPEC.md`](./SPEC.md) y [`docs/adr/`](./docs/adr/).

## Convenciones

- Conventional Commits; ramas cortas; cambios pequeños y revisables.
- Documentación en español; código y nombres técnicos en inglés.
- Sin secretos en el repositorio. Datos personales bajo la Ley 1581 de 2012.
- Licencia y titularidad: en definición con UPI/SAPI del SENA (ver ADR-0010 en [`docs/adr/`](./docs/adr/README.md)).

## Próximos pasos

1. Ejecutar las sesiones de campo del discovery (instrumentos y guiones listos en `docs/00-discovery/`).
2. Validar el prototipo con usuarios (guion e instrumento en `docs/03-ux/`).
3. Cerrar la Fase 4: módulo M5 Informes y módulo M11 IA Local (base documental del área, consultas citadas y ejecución local).
4. Preparar el piloto en 1–2 fichas con la información representativa entregada por el área (ADR-0013 D3).
