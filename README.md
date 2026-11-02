# BienestarPro

[![CI](https://github.com/NFGS/bienestarpro/actions/workflows/ci.yml/badge.svg)](https://github.com/NFGS/bienestarpro/actions/workflows/ci.yml)

> Sistema de gestión integral para las áreas de Bienestar al Aprendiz de la Regional Quindío del SENA. Centro piloto: Centro de Comercio y Turismo (CCYT, Armenia).

BienestarPro es una plataforma web progresiva (PWA) multi-plataforma que centraliza la gestión operativa y la comunicación de las áreas de Bienestar al Aprendiz de los centros de formación de la Regional Quindío, en un solo despliegue multi-centro con los datos de cada centro aislados: notificaciones multicanal (correo, WhatsApp y push), fichas por jornada, contactos de emergencia, noticias y campañas, encuestas, reuniones y agenda, informes consolidados y una aplicación de **IA Local** que responde con citas sobre la normativa y los manuales del área, con ejecución dentro de la infraestructura del área. Cada centro activa solo los módulos que necesita.

> **Estado del proyecto:** en desarrollo. El piloto de 1–2 fichas **no ha comenzado**.

**Doble naturaleza del proyecto:**

- Proyecto formativo del Tecnólogo en Análisis y Desarrollo de Software (ADSO) — SENA.
- Proyecto de I+D+i en curso del Semillero de investigación E-QUID (rol: semillerista).

## Estado

| Fase | Estado |
|---|---|
| 0 — Discovery | En curso — instrumentos listos; sesiones de campo pendientes |
| 1 — Requisitos | Documentados (ver el ERS, los casos de uso y las historias de usuario) — pendientes de validar con el área |
| 2 — Arquitectura | Documentado (ADR, modelo de datos, threat model, referencia); topología de producción propuesta en ADR-0020 |
| 3 — UX | En curso (prototipo, design system v0.1, capturas e instrumento de validación listos; falta la validación con usuarios) |
| 4 — Construcción + piloto | En curso: módulos de gestión, M5 Informes y M11 IA Local implementados; faltan el piloto con el área, la prueba de red aislada y los productos de investigación |
| 5 — Post-piloto (evaluación pre/post y SUS) | Pendiente |
| 6 — Cierre y productos de investigación | Pendiente |

## Documentación clave

| Documento | Ubicación |
|---|---|
| Especificación del sistema | [`SPEC.md`](./SPEC.md) |
| Reglas para agentes y desarrolladores | [`AGENTS.md`](./AGENTS.md) |
| Política de seguridad y reporte de vulnerabilidades | [`SECURITY.md`](./SECURITY.md) |
| Decisiones de arquitectura (ADRs) | [`docs/adr/`](./docs/adr/) |
| Discovery (Fase 0) | [`docs/00-discovery/`](./docs/00-discovery/) |
| Requisitos (Fase 1) | [`docs/01-requisitos/`](./docs/01-requisitos/) |
| Arquitectura (Fase 2) | [`docs/02-arquitectura/`](./docs/02-arquitectura/) |
| UX (Fase 3) | [`docs/03-ux/`](./docs/03-ux/) |
| Construcción (Fase 4) | [`docs/04-construccion/`](./docs/04-construccion/) |
| Plan del MVP regional | [`docs/04-construccion/01-plan-mvp-regional.md`](./docs/04-construccion/01-plan-mvp-regional.md) |
| Hallazgos de la auditoría previa a la entrega (2026-10-30) | [`docs/04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md`](./docs/04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md) |
| Infraestructura (desarrollo local y receta de producción) | [`infra/README.md`](./infra/README.md) |
| Investigación (I+D+i del SENA) | [`docs/sennova/`](./docs/sennova/) |

## Estructura del repositorio

> **Alcance del proyecto.** El producto sirve a toda la **Regional Quindío** y tiene **once módulos** (ADR-0019,
> que reemplaza parcialmente a ADR-0018). El **MVP** son nueve: ocho de gestión y la aplicación de IA Local. Son
> los que valida el piloto, que sigue siendo del Centro de Comercio y Turismo (CCYT) con 1–2 fichas. Los otros dos,
> el **servicio de alimentación (M1)** y el **control de equipos portátiles (M3)**, son **módulos opcionales
> posteriores al MVP** que cada centro activa o no. M1 reutiliza el código existente (`apps/api/src/events` y las
> pantallas de eventos y entrega) y nace inactivo; M3 no se ha construido y sus requisitos (RF-49 a RF-57) están por confirmar en el ERS. Ninguno de los dos
> forma parte de lo que se evalúa en el piloto. La relación entre el MVP, la investigación y los módulos
> opcionales está en ADR-0019.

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
| Despliegue de producción | Servidor propio del SENA con Docker Compose y Caddy (ADR-0020, propuesta pendiente de confirmación) |
| Demostraciones | Capas gratuitas (Neon, Upstash, Render, Vercel), solo con datos sintéticos (ADR-0007) |

Detalle completo y decisiones en [`SPEC.md`](./SPEC.md) y [`docs/adr/`](./docs/adr/).

## Convenciones

- Conventional Commits; ramas cortas; cambios pequeños y revisables.
- Documentación en español; código y nombres técnicos en inglés.
- Sin secretos en el repositorio. Datos personales bajo la Ley 1581 de 2012.
- Licencia y titularidad: en definición con UPI/SAPI del SENA (ver ADR-0010 en [`docs/adr/`](./docs/adr/README.md)).

## Próximos pasos

1. Cerrar los cimientos de seguridad y el registro de módulos activables por centro (ADR-0019), con pruebas de aislamiento entre dos centros.
2. Validar con el área la base documental de M11 y ejecutar el piloto de M5/M11 con datos sintéticos.
3. Validar con el líder del Semillero E-QUID y con el área de Bienestar el alcance regional (ADR-0019), y confirmar con TI del SENA la topología de producción (ADR-0020).
4. Ejecutar las sesiones de campo del discovery (instrumentos y guiones listos en `docs/00-discovery/`) y validar el prototipo con usuarios (guion e instrumento en `docs/03-ux/`).
5. Preparar el piloto en 1–2 fichas del CCYT con la información representativa entregada por el área (ADR-0013, ADR-0018).
