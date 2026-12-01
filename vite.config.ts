import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const apiModule = pathToFileURL(resolve('server/http.mjs')).href

async function mountApi(server: ViteDevServer | PreviewServer) {
  const { createApi } = await import(/* @vite-ignore */ apiModule)
  const api = createApi()
  server.middlewares.use(api.handle)
  server.httpServer?.once('close', api.close)
}

export default defineConfig({
  server: {
    host: '127.0.0.1',
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/tests/fixtures/**', '**/server/**', '**/*.db*', '**/*.sqlite*'] },
  },
  preview: { host: '127.0.0.1' },
  plugins: [
    { name: 'local-sqlite-api', configureServer: mountApi, configurePreviewServer: mountApi },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { navigateFallbackDenylist: [/^\/api(?:\/|$)/] },
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Personal Wealth Manager',
        short_name: 'Personal Wealth Manager',
        description: 'Local-first personal finance and asset tracker',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        icons: [
          { src: '/favicon.svg', sizes: '192x192', type: 'image/svg+xml' },
          { src: '/favicon.svg', sizes: '512x512', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
})
