import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { splashInside } from './src/shared/logo/logo'
import { themes } from './src/shared/theme/theme'

const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // Camera and microphone: only for this site itself, for calls in team rooms. The browser still asks the learner.
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
}

// Dev only: Vite's React Refresh preamble is an inline script and HMR uses a websocket.
// Production (preview/deploy) keeps the strict policy above.
const devHeaders = {
  ...securityHeaders,
  'Content-Security-Policy': securityHeaders['Content-Security-Policy']
    .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
    .replace("connect-src 'self'", "connect-src 'self' ws: wss:")
    .concat("; worker-src 'self' blob:"), // Vite reconnects after a server restart from a blob worker
}

/** Puts the opening splash into index.html, with its styles and the colours of every theme, so that it needs no script or style file to load first. */
const splash: Plugin = {
  name: 'splash',
  transformIndexHtml(html) {
    const css = readFileSync(new URL('./src/shared/logo/splash.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')
    const colours = themes.map(({ id, accent, accent2, hole = [accent, accent2] }) => `[data-theme='${id}'] #splash{--accent:${hole[0]};--accent-2:${hole[1]}}`).join('')
    return html
      .replace('<!-- splash style -->', () => `<style>${css}${colours}</style>`)
      .replace('<!-- splash -->', () => `<div id="splash" aria-hidden="true">${splashInside()}</div>`)
  },
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('./', import.meta.url)), 'API_')
  // Same-origin /api keeps the strict connect-src policy working and avoids CORS. ws: the team rooms (/api/live).
  const proxy = { '/api': { target: env.API_PROXY_TARGET || 'http://localhost:3000', changeOrigin: true, ws: true, xfwd: true } }

  return {
    plugins: [react(), splash],
    // Must match "paths" in tsconfig.json.
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      host: '0.0.0.0',
      port: 5173,
      headers: devHeaders,
      proxy,
    },
    preview: {
      headers: securityHeaders,
      proxy,
    },
    build: {
      target: 'es2022',
      cssCodeSplit: true,
    },
  }
})
