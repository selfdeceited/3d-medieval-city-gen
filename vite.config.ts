import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { bridge } from './src/server/bridge.ts'
import { assistant } from './src/server/mcp.ts'

// The mark of a build tells the maps it made from those of another one; see src/app/ready.ts.
export default defineConfig(({ command }) => ({
  define: { __BUILD__: JSON.stringify(command === 'build' ? Date.now().toString(36) : '') },
  plugins: [react(), tailwind(), bridge(), assistant()],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 900, rolldownOptions: { input: ['index.html', 'plan.html'] } },
}))
