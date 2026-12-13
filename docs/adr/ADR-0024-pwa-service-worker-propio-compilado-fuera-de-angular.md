# ADR-0024: PWA del frontend Angular con service worker propio compilado fuera del CLI

- **Estado:** Propuesta (autorizada por el autor del proyecto; pendiente de validación formal)
- **Fecha:** 2026-12-13
- **Decisores:** propuesta técnica; decide el autor del proyecto.
- **Ámbito:** cómo se construye, registra y actualiza el service worker de `apps/web-ng`.
- **Sustituye en parte a:** [ADR-0008](./ADR-0008-pwa-offline-first-kiosco.md), solo en la parte de **construcción y registro** del service worker (`vite-plugin-pwa` + `registerType: 'prompt'`). La **política de caché** de ADR-0008 se conserva íntegra.
- **Relacionados:** [ADR-0023](./ADR-0023-migracion-incremental-frontend-angular.md) (migración incremental) · [ADR-0021](./ADR-0021-sesiones-y-renovacion-de-acceso.md)

## Contexto y problema

ADR-0023 dejó pendiente cómo mantener la PWA al migrar a Angular. Opciones:

1. **`@angular/service-worker` (ngsw)**: integrado en el CLI. Su configuración (`ngsw-config.json`) trabaja con grupos de caché de «rendimiento» y no expresa con claridad la regla de ADR-0008 «`/api/*` y toda petición con `Authorization` son solo red, nunca se guardan» ni la página `offline.html`. Además, reemplazaría código ya probado (`sw-policy.ts`, con pruebas) por una configuración nueva.
2. **Reutilizar el service worker actual** (`sw.ts` + `sw-policy.ts`, Workbox, ya probado) y compilarlo **fuera** del CLI de Angular, con esbuild y `workbox-build`.

## Decisión

Se adopta la opción 2:

- El código del service worker vive en `apps/web-ng/src/app/pwa/` (`sw.ts`, `sw-policy.ts`) y sus reglas siguen siendo las de ADR-0008.
- `scripts/build-sw.mjs` se ejecuta después de `ng build`: esbuild empaqueta `sw.ts` como script clásico (IIFE) y `workbox-build` (`injectManifest`) escribe `dist/sw.js` con la lista del cascarón.
- El registro usa `workbox-window` con la actualización por aviso: una versión nueva espera hasta que la persona acepta («Actualizar ahora»).
- Al cerrar sesión o expirar, se borran todas las cachés salvo las del cascarón (`isCacheToClearOnSignOut`), y la cola offline de entregas.
- El service worker no se registra en `ng serve` (desarrollo), igual que `devOptions.enabled: false` en ADR-0008.

## Consecuencias

- **Positivas:** la política de caché queda auditada una sola vez; no hay cambio de comportamiento para las personas; el riesgo de migración de la PWA es bajo.
- **Negativas:** el build tiene un paso extra (`build-sw.mjs`) que hay que mantener; el service worker no participa del ciclo de vida del CLI de Angular.
- **Riesgos:** si Angular cambia la estructura de `dist/`, el script debe ajustarse (cubierto por el gate de build).

## Medio de verificación

- `pnpm --filter @bienestarpro/web-ng build` debe producir `dist/sw.js` con el cascarón listado.
- Pruebas de `sw-policy.ts` (las mismas que en `apps/web`).
- Prueba manual de la actualización por aviso y del uso sin conexión (`offline.html`) antes del corte.

## Validación

| Rol | Nombre | Fecha | Resultado |
|---|---|---|---|
| Autor del proyecto | — | — | Pendiente |
