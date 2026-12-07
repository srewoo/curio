import { defineConfig } from '@playwright/test';

// LIVE walkthrough (opt-in, never in CI): real provider key, real model
// downloads, visible browser. See e2e-live/live.spec.ts for how to run it.
export default defineConfig({
  testDir: '.',
  testMatch: process.env.PREFLIGHT ? 'preflight.spec.ts' : 'live.spec.ts',
  timeout: 60 * 60_000,
  workers: 1,
  retries: 0,
  reporter: [['list']],
});
