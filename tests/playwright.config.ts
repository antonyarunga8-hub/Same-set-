import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: 'http://localhost:5273',
    ...devices['Desktop Chrome'],
    viewport: { width: 1360, height: 850 },
    colorScheme: 'dark',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm --filter @same-set/web dev',
    cwd: '..',
    url: 'http://localhost:5273',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
