import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

/** The real app, with only its database connection swapped (see run.mjs). */
export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  cacheDir: fileURLToPath(new URL('../../node_modules/.vite-connection', import.meta.url)),
  define: { __BUILD__: JSON.stringify({ version: '0', commit: 'test', time: '' }) },
  server: { port: 5299, strictPort: true },
  resolve: {
    alias: [{ find: /^.*\/lib\/firebase$/, replacement: fileURLToPath(new URL('./firebase.ts', import.meta.url)) }],
  },
  plugins: [react(), tailwindcss()],
})
