# Plan de Construcción — Fase 4 (Kickoff) — BienestarPro

**Estado:** Borrador v0.1 — abre la Fase 4 (Construcción + piloto).

**Fecha:** 2026-10-13

**Decisión que lo gobierna:** ADR-0013 (alcance del piloto en su versión de 2026-10-13: 9 módulos, con M1 y sin M11; rebanadas verticales, orden de construcción).

> **Nota de alcance (2026-10-30).** Este plan registra la construcción hasta la rebanada 8 con el alcance de ADR-0013, anterior a ADR-0018 y ADR-0019; su historial de rebanadas no se modifica. El alcance vigente es otro: el producto sirve a toda la Regional Quindío con once módulos, el MVP son nueve (M4, M9, M2, M10, M6, M7, M8, M5 y M11) y M1 y M3 son módulos opcionales posteriores al MVP ([ADR-0019](../adr/ADR-0019-alcance-regional-y-modulos-activables.md), que reemplaza parcialmente a ADR-0018). El orden de construcción vigente (cimientos de seguridad y registro de módulos, luego M11 y M5) está en [`01-plan-mvp-regional.md`](./01-plan-mvp-regional.md). El staging en capas gratuitas de §6 es una demostración con datos sintéticos; la producción propuesta es un servidor propio del SENA ([ADR-0020](../adr/ADR-0020-topologia-de-despliegue-de-referencia.md)). Los hallazgos de la auditoría previa a la entrega que alimentan el nuevo plan están en [`02-hallazgos-auditoria-pre-entrega-2026-10-30.md`](./02-hallazgos-auditoria-pre-entrega-2026-10-30.md).

---

## 1. Propósito

Convertir los borradores de requisitos, arquitectura y UX en software verificable, por **rebanadas verticales**: cada rebanada cierra de punta a punta (datos, API, UI, pruebas y evidencia) antes de abrir la siguiente.

## 2. Orden de construcción (ADR-0013)

| # | Rebanada | Depende de | Primera entrega |
|---|---|---|---|
| 0 | Infraestructura base (workspace, gates, contratos) | — | Esta semana |
| 1 | M4 Administración (identidad, RBAC, centros, auditoría, TOTP) | 0 | Inicio + usuarios/roles |
| 2 | M9 Fichas por jornada | 1 | Directorio maestro |
| 3 | M1 Refrigerios | 2 | Evento → convocatoria → entrega QR → cierre |
| 4 | M2 Notificaciones (hub multicanal) | 3 | Convocatoria multicanal con acuses |
| 5 | M10 Contactos de emergencia | 2 | Directorio restringido auditado |
| 6 | M6 Noticias y campañas | 4 | Publicación segmentada |
| 7 | M7 Encuestas | 2 | Encuesta anónima de punta a punta |
| 8 | M8 Reuniones y agenda | 4 | Reunión + RSVP |
| 9 | M5 Informes | 3–8 | Planilla, informe y tablero |
| — | Piloto (1–2 fichas) | 9 | Operación real supervisada |

**Estado (2026-10-13):** **rebanada 1 (M4 Administración) completa** — RF-01 login (Argon2id + bloqueo), RF-02 usuarios/roles con UI, RF-03 centros (API; UI de superadmin cuando exista caso multi-centro), RF-04 auditoría consultable con UI, RF-05 TOTP obligatorio para administración/portería (enrolamiento asistido con QR, verificación en login y guard de cumplimiento). Pruebas: API 13/13, web 2/2; evidencia gráfica del flujo TOTP y de la administración en `docs/04-construccion/evidencias/`. Nota: el usuario demo quedó con TOTP activado para la evidencia; para restablecerlo: `UPDATE users SET totp_secret=NULL, totp_enabled_at=NULL WHERE email='coordinacion.demo@bienestarpro.local';`.

**Estado (2026-10-13):** rebanada 2 (M9 Fichas por jornada) — **completa**: backend con RLS multi-tenant real (RF-06 a RF-11, migraciones 0003-0006, rol de aplicación no-superuser, aislamiento verificado) y **UI del directorio** (lista de fichas con filtro por jornada, creación de programa/ficha, detalle con aprendices, consentimientos versionados/revocables e instructores por ficha). Pruebas: API 18/18, web 4/4; evidencia gráfica en `docs/04-construccion/evidencias/` (`rebanada-2-*.png`). Hallazgos de RLS documentados en las migraciones 0005/0006.

**Estado (2026-10-13):** rebanada 6 (M6 Noticias y campañas) — **completa** (RF-30 a RF-32): publicación **segmentada** por programa/ficha/jornada (o todo el centro) con validación de segmentos; **publicar difunde al segmento por el hub** (destinatarios y encolados auditados); edición solo en borrador; **analítica agregada por día** (vistas/lecturas/clics, sin identidad de lectores — privacidad por diseño) con totales en el listado. Pruebas: API 36/36 (4 nuevas); evidencia en `docs/04-construccion/evidencias/` (`rebanada-6-noticias.png`). Siguiente: rebanada 7 (M7 Encuestas).

**Estado (2026-10-13):** rebanada 7 (M7 Encuestas) — **completa** (RF-33 a RF-35): encuestas con preguntas única/múltiple/escala creadas en borrador (editable) y **congeladas al publicar** (FA-1: no publica sin preguntas); publicación **segmentada** (ficha/jornada/programa) con invitación difundida por el hub; **anonimato por diseño** (RN-08): en encuestas anónimas la respuesta no guarda identificador del aprendiz y los desgloses por ficha se ocultan bajo el umbral configurable (`minResponses`); una sola respuesta por aprendiz en identificadas (índice único parcial); **resultados agregados** por pregunta y ficha con **exportación CSV** para el informe. Pruebas: API 43/43 (7 nuevas), web 11/11 (4 nuevas); evidencia en `docs/04-construccion/evidencias/` (`rebanada-7-*.png` + `rebanada-7-resultados.csv`). Nota de entorno: el modo `dev` del API usa `tsc --watch` + `node --watch dist/main.js` (tsx/esbuild no emite `design:paramtypes` y rompe la inyección de dependencias de Nest). Siguiente: rebanada 8 (M8 Reuniones y agenda).

**Estado (2026-10-13):** rebanada 8 (M8 Reuniones y agenda) — **completa** (RF-36 a RF-39): agenda con convocados (personas o fichas) validados, difusión por el hub y **advertencia no bloqueante** de conflicto de horario del organizador; **RSVP** del convocado (confirmar/rechazar, cambiable; deshabilitado en canceladas y realizadas) con el estado visible para el organizador; **recordatorios automáticos** (planificador con claim atómico SECURITY DEFINER, idempotente, excluye a los confirmados y no corre en canceladas); **acta versionada** con asistentes, temas y compromisos marcables como cumplidos (notifica "acta disponible" y conserva las versiones anteriores). Pruebas: API 50/50 (7 nuevas), web 15/15 (4 nuevas); evidencia en `docs/04-construccion/evidencias/` (`rebanada-8-*.png`). Siguiente: rebanada 9 (M5 Informes).

## 3. Rebanada 0 — Infraestructura base (alcance inmediato)

- [x] `docs/04-construccion/` y este plan.
- [x] Monorepo pnpm: `pnpm-workspace.yaml`, `package.json` raíz, `engines`, `.nvmrc`, `.editorconfig`.
- [x] Shell web (`apps/web`): React 19 + TypeScript + Vite (base de la PWA; Workbox entra con la rebanada 3, cuando hay flujos offline que cachear).
- [x] Esqueleto API (`apps/api`): NestJS 12 + Fastify, módulo de salud (prueba 1/1 y arranque real verificado con curl a `/api/health`).
- [x] Esqueleto sidecar (`apps/ai`): FastAPI con `/health` (pytest 1/1, ruff limpio).
- [x] `packages/contracts`: primera superficie (`HealthResponse` y `API_PREFIX`).
- [x] Gates en verde: `pnpm -r lint`, `pnpm -r build`, `pnpm -r typecheck`, `pnpm -r test` + ruff/pytest.
- [x] CI (GitHub Actions): lint + build + tipos + pruebas en cada push (Node 24 y Python 3.14).

**Notas de tooling:** las pruebas de la API usan **Vitest** (NestJS 12 publica paquetes ESM y Jest 29 no puede consumirlos; Vitest es ESM-nativo y consistente con Vite, ya presente en la web). El postinstall de `esbuild` (dependencia de `tsx`) está autorizado en `pnpm-workspace.yaml` (`allowBuilds`); TypeScript queda fijado en la línea 6.x (la 7 eliminó `moduleResolution: node10`, y los tsconfigs ya usan `nodenext`).

## 4. Definition of Done (por rebanada)

Una rebanada se cierra solo cuando:

1. Cumple sus RF/CU/HU del ERS con criterios de aceptación verificados.
2. Tiene pruebas: unitarias (dominio) e integración (API + datos); E2E Playwright si toca un flujo crítico.
3. `lint`, `typecheck` y pruebas en verde (regla del proyecto).
4. Accesibilidad: el flujo cumple el design system (`docs/03-ux/02-design-system.md`) y WCAG AA.
5. Revisión: `lawliet` (código) y, en lo sensible, `levi` (seguridad) — hallazgos críticos resueltos.
6. Evidencia: captura(s), pruebas ejecutadas y nota en la bitácora de la rebanada (para SENA/SENNOVA).
7. Trazabilidad actualizada: RF ↔ CU ↔ HU ↔ prueba ↔ evidencia.

## 5. Gates técnicos

| Gate | Herramienta | Cuándo |
|---|---|---|
| Lint | oxlint (web/api), Ruff (ai) | Cada push (local y CI) |
| Tipos | `tsc --noEmit` / mypy ligero | Cada push |
| Pruebas unitarias | Vitest (web), Vitest (api), pytest (ai) | Cada push |
| Integración API + datos | Vitest + PostgreSQL efímero | Cada rebanada |
| E2E crítico | Playwright (ya instalado en el entorno) | Flujos A/B/C de la Fase 3 |
| Seguridad | `levi` + checklist OWASP del threat model | Antes del piloto |
| Revisión de código | `lawliet` | Antes de cerrar cada rebanada |

## 6. Entornos

1. **Local:** pnpm + PostgreSQL y Redis en Docker (`infra/`), datos sintéticos siempre.
2. **Staging (free-tier):** despliegue temprano desde la rebanada 1 (ADR-0007) para validar cold starts y límites antes del piloto.
3. **Piloto:** 1–2 fichas + personal de bienestar; activa con el cierre de la rebanada 9.

## 7. Riesgos de la fase

| Riesgo | Mitigación |
|---|---|
| Alcance amplio (SPEC §9) | Rebanadas verticales + timeboxing + revisión de alcance con el cliente interno |
| Dependencias del discovery (reglas de cupos, formatos actuales) | Las rebanadas 1–2 no dependen; M1 cierra sus "por confirmar" con la Fase 0 antes de operar el piloto |
| Trámite WhatsApp (Meta) sin cerrar | El hub nace con adaptador de correo/push; WhatsApp se enciende cuando el trámite cierre (ADR-0001) |
| Equipo de una persona | Solicitud de 1–2 semilleristas (brief SENNOVA); prioridad por rebanadas |

## 8. Evidencias para SENA / SENNOVA

Por rebanada: pruebas ejecutadas (salida real), capturas de la funcionalidad, nota de bitácora con fechas, y actualización de la matriz de trazabilidad. El conjunto alimenta el informe final y los productos comprometidos (protocolo §6).

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-13 | Apertura de la Fase 4 (rebanada 0 en curso) |
| 0.2 | 2026-10-21 | Rebanadas 1–8 cerradas (M4, M9, M1, M2, M10, M6, M7, M8); M5 Informes pendiente. Gates corregidos: oxlint y Vitest en web y API |
