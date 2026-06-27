// @ts-check
require('dotenv').config();
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false, // we deliberately serialize: shared Beeceptor account/rate limits
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  use: {
    baseURL:
      process.env.DEMO_MODE === 'true'
        ? process.env.DEMO_BASE_URL || 'http://localhost:4000'
        : process.env.BEECEPTOR_BASE_URL || 'https://app.beeceptor.com',
    headless: (process.env.HEADLESS ?? 'true') === 'true',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer:
    process.env.DEMO_MODE === 'true'
      ? {
          command: 'node demo-app/server.js',
          url: process.env.DEMO_BASE_URL || 'http://localhost:4000',
          timeout: 10_000,
          reuseExistingServer: true,
        }
      : undefined,
});
