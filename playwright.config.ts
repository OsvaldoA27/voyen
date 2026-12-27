import { defineConfig, devices } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Cada archivo de prueba tiene su servidor y su carpeta de datos nueva, así corren a la vez sin pisarse.
process.env.E2E_DIR ??= join(tmpdir(), `voyen-e2e-${Date.now()}`)
const targets: { name: string; port: number; spec?: string; use?: object }[] = [
  { name: 'app', port: 4799 },
  { name: 'extension', port: 4798 },
  { name: 'actions', port: 4797 },
  { name: 'family', port: 4795 },
  { name: 'share', port: 4794 },
  { name: 'music', port: 4789 },
  { name: 'library', port: 4786 },
  { name: 'people', port: 4787 },
  { name: 'cloud', port: 4796 },
  // Los mismos pasos básicos en los otros motores y en teléfonos.
  { name: 'firefox', port: 4793, spec: 'browsers', use: devices['Desktop Firefox'] },
  { name: 'safari', port: 4792, spec: 'browsers', use: devices['Desktop Safari'] },
  { name: 'iphone', port: 4791, spec: 'browsers', use: devices['iPhone 15'] },
  { name: 'pixel', port: 4790, spec: 'browsers', use: devices['Pixel 7'] },
]

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  workers: 5,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    locale: 'es-MX',
    timezoneId: 'America/Mexico_City',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
  },
  projects: targets.map(({ name, port, spec = name, use }) => ({
    name,
    testMatch: `${spec}.spec.ts`,
    use: { ...use, baseURL: `http://127.0.0.1:${port}` },
  })),
  webServer: targets.map(({ name, port }) => ({
    command: 'node --disable-warning=ExperimentalWarning server/index.ts',
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    env: {
      PORT: String(port),
      DATA_DIR: join(process.env.E2E_DIR!, name),
      NO_JOBS: '1',
      PUBLIC_PORT: name === 'people' ? '4788' : '',
      CLOUD_HOST: name === 'cloud' ? `localhost:${port}` : '',
    },
  })),
})
