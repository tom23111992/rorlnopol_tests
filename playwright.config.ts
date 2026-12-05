import os from 'node:os';
import { config } from '@config';
import { defineConfig, devices } from '@playwright/test';
import { allureReporter } from './src/reporting/reporters';

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './tests',
  globalSetup: './src/reporting/global-setup.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: Math.min(os.availableParallelism(), config.users.pool.length),
  reporter: [['list'], ['html', { open: 'never' }], allureReporter],
  use: {
    baseURL: config.baseUrl,
    ...(config.syntheticToken !== undefined && {
      extraHTTPHeaders: { 'X-Synthetic-Token': config.syntheticToken },
    }),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'api',
      testDir: './tests/api',
    },
    {
      name: 'ui',
      testDir: './tests/ui',
      use: { ...devices['Desktop Chrome'], trace: 'on' },
    },
    {
      name: 'mocked',
      testDir: './tests/mocked',
      use: { ...devices['Desktop Chrome'], trace: 'on' },
    },
  ],
});
