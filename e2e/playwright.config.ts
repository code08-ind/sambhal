import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

// Needs the web preview, the local Supabase stack and Mailpit running (see README.md).
export default defineConfig({
  testDir: './tests',
  timeout: 150_000,
  expect: { timeout: 15_000 },
  // Every test signs up its own account, so tests are independent. The dev server is the
  // bottleneck, so keep the pool small.
  fullyParallel: true,
  workers: Number(process.env.E2E_WORKERS ?? 3),
  retries: 0,
  reporter: [['list']],
  globalTeardown: './global-teardown.ts',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8082',
    channel: 'chrome',
    viewport: { width: 390, height: 844 },
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    navigationTimeout: 120_000,
    actionTimeout: 20_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // Outside the repo, so traces and screenshots never reach Prettier or git
  outputDir: join(tmpdir(), 'sambhal-e2e-results'),
});
