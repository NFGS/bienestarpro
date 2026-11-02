# Índice de ADRs — BienestarPro

**Architecture Decision Records (ADRs)** en formato [MADR](https://adr.github.io/madr/). Cada decisión arquitectónica relevante se documenta aquí, con contexto, alternativas y consecuencias.

- Plantilla: [`ADR-0000-plantilla.md`](./ADR-0000-plantilla.md)
- Numeración consecutiva; nunca se renumera ni se borra un ADR (se marca como reemplazado).

## Estado de las decisiones

| ADR | Título | Estado |
|---|---|---|
| ADR-0001 | Estrategia de WhatsApp (Cloud API oficial vs alternativas) | Pendiente (prevista en la Fase 2 — Arquitectura; insumos en checklist Meta) |
| ADR-0002 | Stack del core: NestJS + sidecar Python | Decisión tomada — redactada (borrador v0.1) |
| ADR-0003 | PostgreSQL + RLS multi-tenant por centro | Decisión tomada — redactada (borrador v0.1) |
| ADR-0004 | Hub de notificaciones (outbox + BullMQ + adaptadores) | Decisión tomada — redactada (borrador v0.1) |
| ADR-0005 | Automatización 100% en código (sin n8n, fair-code) | Decisión tomada — redactada (borrador v0.1) |
| ADR-0006 | Identidad propia con puerto de federación (Google/Microsoft/Keycloak) | Decisión tomada — redactada (borrador v0.1) |
| ADR-0007 | Topología free-tier del piloto y criterio de migración a VPS | Decisión tomada — redactada (borrador v0.1); vigente solo para demostraciones con datos sintéticos (producción: ADR-0020, propuesta) |
| ADR-0008 | PWA offline-first y modo kiosco (portería y entrega) | Decisión tomada — redactada (borrador v0.1) |
| ADR-0009 | IA local y RAG con Ollama, sidecar FastAPI y búsqueda híbrida en PostgreSQL con pgvector (módulo M11) | Propuesta (redactada el 2026-10-30; el modelo de chat final queda sujeto a la medición del banco de pruebas `apps/ai/eval`; el resto se propone para aceptación) |
| ADR-0010 | Licencia y titularidad de propiedad intelectual (SENNOVA/UPI) | Bloqueada por Guía PI SENNOVA |
| ADR-0011 | Datos sensibles: contactos de emergencia y anonimato en encuestas | Decisión tomada — redactada (borrador v0.1) |
| ADR-0012 | Integración de calendarios (Google Calendar / Microsoft Graph) | Diferida (Fase 5) |
| ADR-0013 | Alcance del piloto: módulos completos y orden de construcción | Decisión tomada — redactada (borrador v0.1) |
| ADR-0014 | Motor de investigación RAG local (Open Notebook) y política de conservación de archivos | Decisión tomada — redactada |
| ADR-0015 | Actualizar Open Notebook de la imagen local parcheada v1.10.0 a la imagen oficial v1.15.0 pineada | Decisión tomada — redactada |
| ADR-0016 | ORM y migraciones: Drizzle ORM con SQL versionado | Decisión tomada — redactada (borrador v0.1) |
| ADR-0017 | Open Notebook sin modelos locales: proveedores en la nube (NVIDIA NIM, OpenCode Go), Kiro fuera de alcance y reparación del MCP | Decisión tomada — redactada (pasarela OpenCode Go opcional, pendiente de activación) |
| ADR-0018 | Alcance del proyecto: retiro documental de los módulos de servicio de alimentación y control de equipos, con conservación del software en el repositorio | Reemplazada parcialmente por ADR-0019 (2026-10-30); firma del líder del semillero pendiente |
| ADR-0019 | Alcance regional y módulos activables por centro (once módulos; MVP de nueve; M1 y M3 opcionales) | Aceptada (decisión del autor, 2026-10-30; pendiente de validar con el líder del Semillero E-QUID y el área de Bienestar) |
| ADR-0020 | Topología de despliegue de referencia (servidor propio con Docker Compose y Caddy; capas gratuitas solo para demostraciones) | Propuesta (valor por defecto de fAb Orq; pendiente de confirmación del autor) |
| ADR-0021 | Sesiones y renovación de acceso (token de acceso en memoria y refresh rotativo en cookie httpOnly con detección de reutilización) | Propuesta (pendiente de confirmación del autor) |

## Bitácora resumida (contexto de las decisiones)

| Fecha | Decisión | Contexto |
|---|---|---|
| 2026-10-08 | PWA multiplataforma con React + Vite | Requisito: computadores y celulares, usuarios de baja alfabetización digital |
| 2026-10-08 | Solo código para automatización (n8n descartado) | Estándar "100% open source" estricto: n8n es fair-code (no OSI) |
| 2026-10-08 | Correo + push + WhatsApp desde el MVP | Decisiones del cliente interno |
| 2026-10-08 | Piloto en capas gratuitas | Restricción de costo; migración a VPS documentada |
| 2026-10-08 | Módulos completos desde el piloto | Decisión del cliente interno con mitigaciones (equipo + rebanadas verticales) |
| 2026-10-08 | Embeddings locales (qwen3-embedding:0.6b); chat en nube | Hardware limitado (15 GB RAM, GPU AMD) |
| 2026-10-09 | Motor de investigación: Open Notebook en Docker; embeddings locales, chat en Google AI | Corpus con licencia se mantiene local; gateway anterior incompatible (`MissingSessionID`) |
| 2026-10-12 | Open Notebook actualizado a imagen oficial v1.15.0 pineada (se depreca la imagen parcheada local) | 5 versiones de retraso; el parche Kimi quedó cubierto nativamente por `anthropic_compatible` |
| 2026-10-13 | ORM del proyecto: Drizzle + drizzle-kit + postgres.js | Control del SQL para las políticas RLS (ADR-0003); sin binarios de motor en capas gratuitas |
| 2026-10-21 | Open Notebook: valores por defecto en la nube (NVIDIA NIM); embeddings ya no locales; MCP con envoltorio versionado; Kiro fuera de alcance | Decisión del responsable de no usar modelos locales; OpenCode Go exige cabecera de sesión y tiene la cuota mensual agotada; ver ADR-0017 |
| 2026-10-27 | Alcance del proyecto: retiro documental de los módulos de servicio de alimentación (M1) y control de equipos (M3); el software se conserva en el repositorio y la IA Local entra como módulo del piloto | Reunión de alcance con el área de Bienestar al Aprendiz: esos procesos los mantiene el área por sus vías y no formaban parte del problema; el piloto aún no ha comenzado; el semillero se llama E-QUID; ver ADR-0018 |
| 2026-10-30 | Alcance regional y módulos activables por centro: el producto sirve a toda la Regional Quindío con once módulos (MVP de nueve; M1 y M3 opcionales, activables por centro); reemplaza parcialmente a ADR-0018. Topología de despliegue de referencia propuesta: servidor propio con Docker Compose y Caddy, y capas gratuitas solo para demostraciones con datos sintéticos | Decisión del autor, pendiente de validar con el líder del Semillero E-QUID y el área de Bienestar: el CCYT sigue siendo el centro del piloto y del caso de estudio; la IA Local exige que datos e inferencia no salgan de la infraestructura del SENA (RNF-06); ver ADR-0019 y ADR-0020 (propuesta) |
| 2026-10-31 | Sesiones y renovación de acceso propuestas: token de acceso de 15 min en memoria; refresh rotativo en cookie `httpOnly; Secure; SameSite=Strict` con familias y detección de reutilización; cambio de contraseña obligatorio en el primer ingreso y reinicio de TOTP auditado por el superadmin | Hallazgos L5 (a los 15 min la interfaz queda sin salida), SEG-11 (token legible por JavaScript) y SEG-12; ADR-0006 y el threat model (T-07) prometían el refresh rotativo, y el mismo origen de ADR-0020 permite la cookie; ver ADR-0021 (propuesta) |

**Conteo de ADR (contado sobre los archivos reales de `docs/adr/`, 2026-10-31):** 21 numerados; **18 redactados** (18 archivos, sin contar la plantilla `ADR-0000`) — 15 del producto (0002–0009, 0011, 0013, 0016, 0018, 0019, 0020, 0021) y 3 del motor de investigación (0014, 0015, 0017); de los 18, 15 tienen la decisión tomada (0018 reemplazada parcialmente por 0019) y 3 son propuestas (0009, 0020 y 0021); 3 numerados sin archivo, pendientes o diferidos (0001 WhatsApp, 0010 licencia y titularidad, 0012 integraciones de calendario).

## Firma de ADR (líder del semillero y área de Bienestar)

Las firmas y validaciones pendientes se registran con un solo comando por ADR, desde la raíz del repositorio. El script `firmar_adr_0018.py` conserva su nombre por compatibilidad, pero sirve para los ADR-0018 y ADR-0019 (`--adr`, por defecto 18). **No firma en nombre de nadie:** exige el nombre y la fecha de quien firma, y la firma es del líder del Semillero E-QUID (o del área de Bienestar, en la segunda validación del ADR-0019).

```bash
# Ensayo: calcula y verifica todo, muestra los cambios y no escribe nada
python3 docs/adr/firmar_adr_0018.py --adr 18 --comprobar
python3 docs/adr/firmar_adr_0018.py --adr 19 --comprobar

# ADR-0018: firma del líder (queda «Aceptada y firmada» como decisión histórica, con su reemplazo parcial por ADR-0019)
python3 docs/adr/firmar_adr_0018.py --nombre "Nombre completo" --fecha AAAA-MM-DD

# ADR-0019: validación del líder, y después la del área de Bienestar
python3 docs/adr/firmar_adr_0018.py --adr 19 --nombre "Nombre completo" --fecha AAAA-MM-DD
python3 docs/adr/firmar_adr_0018.py --adr 19 --rol Bienestar --nombre "Nombre completo" --fecha AAAA-MM-DD
```

El script rellena la fila del bloque «Aprobación», recalcula el campo «Estado» del ADR (el ADR-0019 solo pasa a «Aceptada y validada» cuando están las dos validaciones), actualiza la fila del índice y agrega una fila a la bitácora en orden por fecha. Verifica el resultado antes y después de escribir, y no hace nada si la fila ya está registrada. Tras la validación completa del ADR-0019, conviene revisar a mano las frases que aún mencionan la validación pendiente (el script las señala).