/**
 * Compila el service worker de BienestarPro después de `ng build` (ADR-0024).
 *
 * 1. esbuild empaqueta `src/app/pwa/sw.ts` en un único script clásico (IIFE), sin módulos.
 * 2. workbox-build (`injectManifest`) reemplaza `self.__WB_MANIFEST` por la lista del cascarón
 *    (archivos con hash de `dist/`, `index.html` y `offline.html`) y escribe `dist/sw.js`.
 *
 * Así la política de caché sigue en `sw-policy.ts` (probada) y no depende del service worker
 * integrado de Angular.
 */
import { build } from 'esbuild';
import { injectManifest } from 'workbox-build';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const distDir = 'dist/browser'; // salida de @angular/build (application)
const tempDir = await mkdtemp(join(tmpdir(), 'bp-sw-'));
const compiled = join(tempDir, 'sw-compiled.js');

try {
  await build({
    entryPoints: ['src/app/pwa/sw.ts'],
    outfile: compiled,
    bundle: true,
    format: 'iife',
    target: 'es2022',
    platform: 'browser',
    minify: true,
    logLevel: 'warning',
  });

  const { count, size, warnings } = await injectManifest({
    swSrc: compiled,
    swDest: join(distDir, 'sw.js'),
    globDirectory: distDir,
    globPatterns: ['**/*.{js,css,html,svg}'],
    globIgnores: ['sw.js'],
  });
  for (const warning of warnings) console.warn(warning);
  console.log(`sw.js: ${count} recursos en el cascarón (${size} bytes).`);
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
