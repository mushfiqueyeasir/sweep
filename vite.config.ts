import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' so the built app loads from file:// inside Electron.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5183, strictPort: true, watch: { ignored: ['**/release/**', '**/dist/**'] } },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
})
