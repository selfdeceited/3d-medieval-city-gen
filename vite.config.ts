import { defineConfig } from 'vite'
import { bridge } from './src/server/bridge.ts'

export default defineConfig({
  plugins: [bridge()],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 900, rolldownOptions: { input: ['index.html', 'plan.html'] } },
})
