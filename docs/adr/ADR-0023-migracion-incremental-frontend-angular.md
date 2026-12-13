# ADR-0023: Migración incremental del frontend de React a Angular

- **Estado:** Propuesta (autorizada por el autor del proyecto para las fases 0 y 1; pendiente de validación formal)
- **Fecha:** 2026-12-13
- **Decisores:** propuesta técnica; decide el autor del proyecto.
- **Ámbito:** framework del frontend (`apps/web`, React 19) frente a un frontend Angular 22 nuevo en `apps/web-ng`; convivencia, criterios de corte y medio de verificación.
- **Relacionados:** [ADR-0008](./ADR-0008-pwa-offline-first-kiosco.md) (PWA con Workbox) · [ADR-0021](./ADR-0021-sesiones-y-renovacion-de-acceso.md) (token en memoria y renovación por cookie) · `AGENTS.md` (tabla de stack)

> Nota: `AGENTS.md` y `SPEC.md` declaraban React 19 como stack decidido. Este ADR lo reemplaza
> de forma gradual: mientras la migración no termine, ambos frontends conviven y `AGENTS.md`
> debe actualizarse al corte (fase 3).

## Contexto y problema

- El frontend actual (`apps/web`) es React 19 + Vite + PWA, con unas 25 páginas, enrutado por hash, cola de entregas offline (`events/delivery-queue.ts`), manejo de sesión (`auth/`) y unos 40 archivos de pruebas.
- Se pidió migrar la interfaz a Angular 22 (standalone, signals, control de flujo `@if`/`@for`, `inject()`), usando como material de estudio los PDF de `otros/material_estudio` y los repos de ejemplo registrados en memoria.
- Reescribir todo de golpe duplicaría el riesgo: pérdida de funciones, de la cola offline y del comportamiento de la PWA, sin una entrega intermedia que se pueda validar.

## Decisión

Migración **incremental** (patrón *strangler*):

1. Se crea `apps/web-ng` (Angular 22.3, standalone, zoneless) dentro del monorepo pnpm.
2. `apps/web` (React) sigue en producción hasta que cada pantalla migrada pase sus pruebas.
3. El API no cambia: `apps/web-ng` consume los mismos endpoints y tipos de `packages/contracts`.
4. Se migra por fases:
   - **Fase 0 (base):** proyecto, configuración, tokens de diseño, typecheck, build, lint y pruebas.
   - **Fase 1 (sesión):** ingreso, recuperación de sesión con la cookie de renovación, cierre de sesión, guardia de rutas e interceptor (Bearer + un reintento tras renovar).
   - **Fase 2 (pantallas):** Inicio → Centros/Usuarios → Eventos → Reuniones → Encuestas → resto, según prioridad de uso.
   - **Fase 3 (corte):** retirar `apps/web`, actualizar `infra/` (Caddy, compose), `AGENTS.md`, `SPEC.md` y la documentación.

### Lo que queda fuera de la fase 0 y 1 (pendiente, con motivo)

- **PWA y service worker.** La política actual (`/api` solo red, aviso de actualización con `registerType: 'prompt'`, página `offline.html`) está en ADR-0008 y se implementa con Workbox. El service worker integrado de `@angular/service-worker` no expresa esa política sin trabajo extra. **Decisión pendiente:** reutilizar el `sw.ts` actual compilado con esbuild fuera del CLI de Angular, o adoptar `@angular/service-worker` y redactar un ADR que sustituya a ADR-0008 en esa parte. Mientras tanto, `apps/web-ng` **no tiene service worker**; se copian el manifest, los iconos y `offline.html` para no perder los recursos.
- **Cola offline de entregas** (`events/delivery-queue.ts`) y **aviso de sesión expirada** (`SessionExpiredDialog`) — Fase 1 incompleta; se migran en la siguiente iteración.
- **Cierre por inactividad** (`useIdleLogout`) para equipos compartidos, y **cambio de contraseña temporal**: hoy solo se muestra un aviso; la pantalla llega en la fase 2.

## Alternativas consideradas

| Opción | Ventaja | Desventaja | Veredicto |
|---|---|---|---|
| Reescritura completa de una vez | Un solo cambio, sin convivencia | Riesgo alto, sin entregas intermedias, pérdida de funciones | Descartada |
| Mantener React y no migrar | Cero costo | No cumple la solicitud del autor | Descartada |
| **Migración incremental (elegida)** | Entregas validables por pantalla; el API no cambia | Dos frontends durante un tiempo; costo de mantener ambos | Elegida |
| Micro-frontends (React y Angular en la misma página) | Convivencia en una sola URL | Complejidad de build, de sesión compartida y de PWA | Descartada para este tamaño de equipo |

## Consecuencias

- **Positivas:** cada fase tiene criterios de aceptación verificables; el riesgo queda acotado a la pantalla que se migra; el token de acceso sigue solo en memoria (ADR-0021), con las mismas reglas en Angular.
- **Negativas:** mantenimiento duplicado hasta el corte; cualquier cambio de contrato del API debe probarse en ambos frontends mientras dure la convivencia.
- **Riesgos:** la paridad de la PWA y de la cola offline; mantener el WIP de la rama `feat/mvp-regional-foundations` separado de este cambio.

## Medio de verificación (SENNOVA y trazabilidad)

- Gates de `apps/web-ng`: `pnpm --filter @bienestarpro/web-ng typecheck`, `build`, `lint` y `test` (en verde en la fase 0 y 1, ver bitácora).
- PWA: resuelta por [ADR-0024](./ADR-0024-pwa-service-worker-propio-compilado-fuera-de-angular.md).
- Pruebas de sesión e interceptor en `apps/web-ng/src/app/auth/session.service.test.ts` (5 casos).
- Requisito afectado: ADR-0021 (sesión) se conserva; ADR-0008 (PWA) queda con la decisión pendiente indicada arriba.

## Validación

| Rol | Nombre | Fecha | Resultado |
|---|---|---|---|
| Autor del proyecto | — | — | Pendiente |
