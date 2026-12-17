import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'on-first-retry',
    video: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 8000,
    navigationTimeout: 15000,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium' },
    ...devices['Desktop Chrome'],
  },
  projects: [
    {
      name: 'chromium',
      use: {},
    },
  ],
  webServer: {
    command: 'npm run build && DEMO_MODE=true npm start',
    url: 'http://127.0.0.1:3000/api/auth/demo-accounts',
    reuseExistingServer: true,
    timeout: 120000,
  },
})
