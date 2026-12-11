import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In dev, Vite serves the UI on :5173 and forwards /api to the Python extractor on :5000.
export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 700 }, // the lazy-loaded sample banks are ~600 KB of JSON
  server: { port: 5173, proxy: { '/api': 'http://localhost:5000' } },
})
