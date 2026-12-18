/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
  version: string
}
const buildTime = new Date().toISOString()

/**
 * Erzeugt `version.json` (Update-Prüfung der Tablets) und liefert `CHANGELOG.md` mit aus.
 * Beide Dateien werden bewusst NICHT vom Service Worker vorgehalten, damit die App
 * immer den Stand des Servers sieht.
 */
function versionFiles(): Plugin {
  const versionJson = () => JSON.stringify({ version: pkg.version, buildTime }, null, 2)
  const changelog = () => readFileSync(new URL('./CHANGELOG.md', import.meta.url), 'utf-8')
  return {
    name: 'pf-version-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0]
        if (url === '/version.json' || url === '/CHANGELOG.md') {
          res.setHeader('Cache-Control', 'no-store')
          res.setHeader(
            'Content-Type',
            url === '/version.json' ? 'application/json' : 'text/markdown; charset=utf-8',
          )
          res.end(url === '/version.json' ? versionJson() : changelog())
          return
        }
        next()
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: versionJson() })
      this.emitFile({ type: 'asset', fileName: 'CHANGELOG.md', source: changelog() })
    },
  }
}

/** Dev-Umgebung: Titel und Browserfarbe in index.html anpassen, Suchmaschinen fernhalten. */
function devHtml(): Plugin {
  return {
    name: 'pf-dev-html',
    transformIndexHtml(html) {
      return html
        .replace('<title>Park &amp; Fly Manager</title>', '<title>DEV · Park &amp; Fly Manager</title>')
        // goldenes Dev-Icon (public/dev) statt des silbernen Live-Icons
        .replace('href="/favicon.png"', 'href="/dev/favicon.png"')
        .replace('href="/apple-touch-icon.png"', 'href="/dev/apple-touch-icon.png"')
        .replace(
          '<meta name="theme-color" content="#2b2b2d" />',
          '<meta name="theme-color" content="#b54708" />\n    <meta name="robots" content="noindex, nofollow" />',
        )
    },
  }
}

export default defineConfig(({ mode }) => {
  // Dev-Umgebung (`vite build --mode dev`, Werte aus .env.dev): eigener App-Name und eigene Farbe,
  // damit Dev und Live auf demselben Tablet nicht zu verwechseln sind.
  const isDev = mode === 'dev'
  const themeColor = isDev ? '#b54708' : '#2b2b2d'
  // Dev: gleiches Logo in Gold (public/dev), auf dem Home-Bildschirm sofort von Live zu unterscheiden
  const iconDir = isDev ? 'dev/' : ''
  return {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __BUILD_TIME__: JSON.stringify(buildTime),
      __APP_ENV__: JSON.stringify(isDev ? 'dev' : 'live'),
    },
    build: {
      // Ältere iPads/iPhones (Safari 15/16) sollen die App noch laden können. Neue Syntax wird
      // heruntergebrochen; Regex-Lookbehind kann der Build NICHT umschreiben (siehe browserCompat.test.ts).
      target: ['es2020', 'safari15'],
    },
    plugins: [
      react(),
      isDev && devHtml(),
      tailwindcss(),
      versionFiles(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        manifest: {
          name: isDev ? 'Park & Fly DEV' : 'Park & Fly Manager',
          short_name: isDev ? 'P&F DEV' : 'Park & Fly',
          description: 'Interne Steuerung des Park & Fly Betriebs',
          lang: 'de',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'any',
          background_color: '#3e3e40',
          theme_color: themeColor,
          icons: [
            { src: `${iconDir}pwa-192.png`, sizes: '192x192', type: 'image/png' },
            { src: `${iconDir}pwa-512.png`, sizes: '512x512', type: 'image/png' },
            { src: `${iconDir}pwa-512-maskable.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
          globIgnores: ['version.json', 'CHANGELOG.md'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/version\.json$/, /^\/CHANGELOG\.md$/],
          cleanupOutdatedCaches: true,
          // Push-Empfang (public/push-handler.js); der Update-Flow bleibt im erzeugten Service Worker
          importScripts: ['push-handler.js'],
          // Schrift (IBM Plex) nach dem ersten Laden auch offline verfügbar
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/,
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'google-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
            },
          ],
        },
        devOptions: { enabled: false },
      }),
    ],
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
