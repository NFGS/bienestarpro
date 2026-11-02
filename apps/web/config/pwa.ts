import type { VitePWAOptions } from 'vite-plugin-pwa';

/**
 * Configuración de `vite-plugin-pwa` (ADR-0008, RNF-12).
 *
 * Decisión: `vite-plugin-pwa@2.x` declara soporte de Vite 8 (`peerDependencies.vite` incluye
 * `^8.0.0`) y se usa en modo `injectManifest`: el service worker es código propio y auditable
 * (`src/pwa/sw.ts`, reglas en `src/pwa/sw-policy.ts`) y el plugin solo lo compila con Vite e
 * inyecta la lista de recursos del cascarón (`self.__WB_MANIFEST`). `generateSW` se descartó
 * porque no permite expresar con claridad «`/api/*` y todo lo que lleve Authorization, solo red»
 * ni la página sin conexión.
 *
 * - `registerType: 'prompt'`: una versión nueva nunca se aplica sola; la interfaz avisa y la
 *   persona decide (`src/pwa/UpdatePrompt.tsx`). Con `injectRegister: false` el registro lo hace
 *   `src/pwa/register.ts` con `workbox-window`, así se prueba sin módulos virtuales.
 * - `manifest: false`: el manifest es un archivo versionado a mano (`public/manifest.webmanifest`)
 *   y se enlaza en `index.html`; así los datos que se prueban son exactamente los que se publican.
 * - En desarrollo no hay service worker (`devOptions.enabled: false`).
 */

/**
 * Qué entra en la precaché: el cascarón. Solo extensiones de recursos públicos de la compilación;
 * los iconos PNG no se precachean (los pide el sistema al instalar) para no gastar datos del
 * aprendiz, y el manifest siempre se pide a la red.
 */
export const SHELL_GLOB_PATTERNS: string[] = ['**/*.{js,css,html,svg}'];

export const pwaOptions: Partial<VitePWAOptions> = {
  strategies: 'injectManifest',
  srcDir: 'src/pwa',
  filename: 'sw.ts',
  registerType: 'prompt',
  injectRegister: false,
  manifest: false,
  injectManifest: {
    globPatterns: SHELL_GLOB_PATTERNS,
    // Script clásico y autocontenido: se registra sin `type: 'module'`.
    rollupFormat: 'iife',
  },
  devOptions: {
    enabled: false,
  },
};
