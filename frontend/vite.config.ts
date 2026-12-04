import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true, // reachable from a phone on the same Wi-Fi
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        // The dev server is the same-origin front door for any LAN IP, so present Django's own origin;
        // the CSRF cookie+header check still applies.
        headers: { origin: 'http://127.0.0.1:8000' },
      },
    },
  },
  // The worker imports tasks-vision; pre-bundle it so the first camera start does not trigger a dep-optimizer reload.
  optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
  worker: { format: 'es' },
  test: { include: ['src/**/*.test.ts'] },
})
