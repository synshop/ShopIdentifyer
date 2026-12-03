import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Requests the Flask app answers itself (JSON API, OAuth, files and PDFs).
// In development `npm run dev` forwards them to ./localserver.py on port 8001.
const flask = 'http://localhost:8001'
const flaskPaths = [
  '/api',
  '/login',
  '/logout',
  '/callback',
  '/logevent',
  '/static',
  '^/member/[^/]+/files/',
  '^/admin/reports/.*\\.pdf$',
]

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    // Flask serves the built app from identity/spa (see identity/__init__.py)
    outDir: '../identity/spa',
    emptyOutDir: true,
    // One small internal admin app; not worth code-splitting
    chunkSizeWarningLimit: 2500,
  },
  server: {
    // The Host header is passed through unchanged, so Flask builds the OAuth
    // callback URL for this dev server and the login comes back here
    proxy: Object.fromEntries(
      flaskPaths.map((p) => [p, { target: flask }]),
    ),
  },
})
