// Written by Thomas Conway
// Playwright configuration for the browser smoke tests. The tests run against the
// production build served by `vite preview`, with every external API mocked
// (see tests/e2e/mock.ts), so they need no network and give the same result every time.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],

  use: {
    baseURL: 'http://localhost:4173',
    // Reduced motion makes the story hold still unless a test turns motion back on.
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },

  // The same tests run at phone size (with touch) and at desktop size.
  projects: [
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],

  // Build once and serve the result; reuse a server that is already running locally.
  webServer: {
    command: 'npm run build && npm run preview -- --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
