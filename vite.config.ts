import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { validateViteEnv } from './vite.env-check'

// Skipped under Vitest (process.env.VITEST): running unit tests is
// environment-agnostic and must not require deployment-stage config.
if (!process.env.VITEST) {
  try {
    validateViteEnv(process.env)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(1)
  }
}

export default defineConfig({
  plugins: [vue(), vueDevTools()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // No host names in the repository: a reverse proxy that serves the dev
    // server under its own domain lists that domain in the environment
    // variable __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS (comma-separated), which
    // Vite adds to server.allowedHosts by itself.
    // Coverage reports are rewritten on every test run; watching them would
    // trigger a full page reload per generated HTML file in the dev browser.
    watch: { ignored: ['**/coverage/**'] },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
  },
})
