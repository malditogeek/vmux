import { defineConfig, devices } from '@playwright/test'

const PORT = 5055
const ON_CLOUDFLARE = process.env.VMUX_HOST === 'cloudflare'
const NODE_SERVER = 'npm run build && node server/main.ts'
const CLOUDFLARE_RUNTIME = `npm run build:cloudflare && npx vite preview --mode cloudflare --port ${PORT} --strictPort`

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/artifacts',
  timeout: 60_000,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'on',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        permissions: ['camera', 'microphone'],
        launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
      },
    },
  ],
  webServer: {
    command: ON_CLOUDFLARE ? CLOUDFLARE_RUNTIME : NODE_SERVER,
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
