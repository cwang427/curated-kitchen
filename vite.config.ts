import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

// GitHub Pages serves a project site from /<repo>/. Cloudflare Pages serves it
// from the top of its own address, so scripts/build-cloudflare.sh sets BASE_PATH=/.
const base = process.env.BASE_PATH ?? '/curated-kitchen/'

// A build stamp so Settings can show which version is running and whether a
// newer one has been deployed. The commit comes from git (available in the CI
// checkout), else from Cloudflare; 'local' only for a build outside both.
function buildInfo(): { version: string; commit: string; time: string } {
  let commit = process.env.CF_PAGES_COMMIT_SHA?.slice(0, 7) || 'local'
  try {
    commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
  } catch {
    // No git here — keep the line above's answer.
  }
  const version = JSON.parse(readFileSync('./package.json', 'utf8')).version as string
  return { version, commit, time: new Date().toISOString() }
}

const BUILD = buildInfo()

export default defineConfig({
  base,
  // Compiled into the bundle so the running app knows its own version.
  define: { __BUILD__: JSON.stringify(BUILD) },
  build: {
    rollupOptions: {
      output: {
        // Firebase dwarfs the app code and changes far less often; keeping it
        // in its own chunk means app deploys don't re-download it.
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    {
      name: 'pages-spa-fallback',
      closeBundle() {
        // GitHub Pages has no SPA rewrite, so a deep link like /r/<slug> 404s.
        // Serving the app from 404.html hands those URLs to the router instead.
        // Cloudflare does that by itself, but only when there's no 404.html.
        if (base !== '/') copyFileSync('dist/index.html', 'dist/404.html')
        // A tiny, un-precached manifest the app fetches to detect a newer
        // deploy. Not in the Workbox glob (json isn't listed), so it's always
        // served fresh from the network rather than the service-worker cache.
        writeFileSync('dist/version.json', JSON.stringify(BUILD))
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Curated Kitchen',
        short_name: 'Kitchen',
        description: 'Recipes, live cooking, and the grocery list — in one place.',
        theme_color: '#1c1917',
        background_color: '#faf9f7',
        display: 'standalone',
        orientation: 'portrait',
        scope: base,
        start_url: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Notifications: showing a push, and opening the app when one's tapped
        // (public/push-sw.js).
        importScripts: ['push-sw.js'],
        // Firestore has its own offline persistence; don't let Workbox
        // shadow its requests with a stale cache.
        navigateFallbackDenylist: [/^\/__/, /firestore\.googleapis\.com/],
      },
    }),
  ],
})
