import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { dispatchServer } from './server/dispatch.mjs'

export default defineConfig(({ mode }) => {
  const enabled = loadEnv(mode, process.cwd(), 'DISPATCH_').DISPATCH_CODEX === '1'
  return {
    plugins: [
      react(),
      {
        name: 'dispatch',
        configureServer(server) {
          server.middlewares.use(dispatchServer(enabled))
        },
        configurePreviewServer(server) {
          server.middlewares.use(dispatchServer(enabled))
        },
      },
    ],
    base: './',
  }
})
