// Playwright configuration for clothes-management Angular app
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:8080',
    headless: false,
    viewport: { width: 1440, height: 900 },
    actionTimeout: 5000,
    navigationTimeout: 30000,
    // Angular adds `ng-version` to the HTML element
    // https://playwright.dev/docs/angular
    angular: {
      customNGScope: null,
    },
  },
  // Configure projects differently for CI vs local development
  projects: [
    {
      name: 'Chromium',
      use: {
        ...devices['Desktop Chrome'],
        headless: false,
      },
    },
  ],
});
