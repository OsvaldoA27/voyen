import { defineConfig, devices } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Cada archivo de prueba tiene su servidor y su carpeta de datos nueva, así corren a la vez sin pisarse.
process.env.E2E_DIR ??= join(tmpdir(), `voyen-e2e-${Date.now()}`)
const targets = [
  { name: 'app', port: 4799 },
  { name: 'extension', port: 4798 },
  { name: 'actions', port: 4797 },
]

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  workers: 3,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    locale: 'es-MX',
    timezoneId: 'America/Mexico_City',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
  },
  projects: targets.map(({ name, port }) => ({
    name,
    testMatch: `${name}.spec.ts`,
    use: { baseURL: `http://127.0.0.1:${port}` },
  })),
  webServer: targets.map(({ name, port }) => ({
    command: 'node --disable-warning=ExperimentalWarning server/index.ts',
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    env: { PORT: String(port), DATA_DIR: join(process.env.E2E_DIR!, name), NO_JOBS: '1' },
  })),
})
