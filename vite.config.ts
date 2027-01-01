import { defineConfig } from 'vite'
import { accountService, validService } from './core/service'
export default defineConfig({
  plugins: [
    {
      name: 'account-origin',
      transformIndexHtml(html) {
        if (!accountService.origin && !accountService.publishableKey) return html
        if (!validService(accountService)) throw Error('Invalid Supabase origin or publishable key')
        return html.replace("connect-src 'self';", "connect-src 'self' " + accountService.origin + ';')
      },
    },
  ],
  base: './',
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 5000 },
  server: { fs: { strict: true } },
})
