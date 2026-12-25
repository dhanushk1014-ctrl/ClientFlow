import { defineConfig, devices } from '@playwright/test';
import { testEnv } from './tests/support/testEnv';

// Credentials and ports come from backend/.env.test (or real environment variables) - nothing is hard-coded.
const API_PORT = testEnv.apiPort;
const WEB_PORT = testEnv.webPort;
const baseURL = `http://127.0.0.1:${WEB_PORT}`;

export default defineConfig({
  testDir: './tests',
  globalSetup: './tests/support/global-setup.ts',
  globalTeardown: './tests/support/global-teardown.ts',
  testMatch: /.*\.(spec|setup)\.ts/,
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1, // tests share one database, so they run one after another
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    baseURL,
    locale: 'en-IN',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
    actionTimeout: 10_000,
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'tests/.auth/admin.json' },
      dependencies: ['setup'],
      testIgnore: /(auth\.setup|login)\..*/,
    },
    { name: 'anonymous', use: { ...devices['Desktop Chrome'] }, testMatch: /login\.spec\.ts/, dependencies: ['setup'] },
  ],
  webServer: [
    {
      // Real Express API on a dedicated test database (migrated + seeded by start-server.js).
      command: 'node ../backend/tests/support/start-server.js',
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      // Real Vite dev server, proxying /api to the test API (never to the development API on :5000).
      command: 'npx vite --host 127.0.0.1',
      url: baseURL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { VITE_DEV_PORT: WEB_PORT, VITE_PROXY_TARGET: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
