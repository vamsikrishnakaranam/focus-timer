import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The Tauri CLI sets TAURI_ENV_PLATFORM when it builds the desktop app.
const desktop = !!process.env.TAURI_ENV_PLATFORM

// Web: served from https://<user>.github.io/focus-timer/ on GitHub Pages.
// Desktop: served from the app itself, with no service worker.
export default defineConfig({
  base: desktop ? '/' : '/focus-timer/',
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  plugins: [
    VitePWA({
      disable: desktop,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      workbox: { importScripts: ['sw-extra.js'] },
      manifest: {
        name: 'Focus Timer',
        short_name: 'Focus Timer',
        description: 'An ADHD-friendly focus timer that keeps time visible.',
        theme_color: '#1a1b26',
        background_color: '#1a1b26',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
