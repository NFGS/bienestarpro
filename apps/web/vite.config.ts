import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, loadEnv } from 'vite'
import { pwaOptions } from './config/pwa.ts'
import { assertReleaseEnv } from './config/release-env.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // `pnpm build:release` (--mode release) exige VITE_API_URL; el resto de modos
  // (dev, `pnpm build`, CI) no. Ver config/release-env.ts.
  assertReleaseEnv(mode, loadEnv(mode, process.cwd(), 'VITE_'))
  return {
    // PWA (ADR-0008, RNF-12): service worker propio con Workbox. Ver config/pwa.ts.
    plugins: [react(), VitePWA(pwaOptions)],
    // La cookie de renovación es httpOnly y SameSite=Strict: la web y la API deben compartir
    // origen. En desarrollo Vite redirige /api a NestJS (la API no habilita CORS con credenciales).
    server: {
      proxy: {
        '/api': {
          target: process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:3001',
          changeOrigin: false,
        },
      },
    },
  }
})
