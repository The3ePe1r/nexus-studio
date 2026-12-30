import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 5000 },
  server: { fs: { strict: true } },
})
