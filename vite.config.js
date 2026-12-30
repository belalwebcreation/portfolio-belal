import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // Local dev: /api goes to the local backend, mirroring the production
    // Cloudflare Pages Function proxy (same-origin cookies).
    proxy: { '/api': 'http://localhost:5000' },
  },
})
