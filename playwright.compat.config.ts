import { defineConfig, devices } from '@playwright/test';

const ci = Boolean(process.env.CI);

/** Small real-WebGL compatibility gate, separate from Chromium's complete journey matrix. */
export default defineConfig({
  testDir: './tests/compat',
  timeout: 120_000,
  // Hosted runners get the allowances the main suite gives them (playwright.config.ts). This
  // gate had half of them on the slowest machines it runs on: a cold hosted Firefox took just
  // over thirty seconds to answer its first click (run 50494227032) and to load its first
  // place (run 50473295332).
  expect: { timeout: ci ? 60_000 : 30_000 },
  workers: 1,
  forbidOnly: ci,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results-compat',
  use: {
    baseURL: 'http://127.0.0.1:4175',
    // The built site keeps itself for offline play (sw.js). These journeys test the game as the
    // network serves it, and stand in for the network with page.route, which a worker would
    // answer before; tests/e2e/offline.spec.ts lets the worker in.
    serviceWorkers: 'block',
    actionTimeout: ci ? 60_000 : 30_000,
    screenshot: 'only-on-failure',
    trace: { mode: 'retain-on-failure', screenshots: false, snapshots: true },
  },
  projects: [
    {
      name: 'firefox',
      // Hosted Firefox completed the action but exhausted two minutes during reload.
      timeout: ci ? 240_000 : 120_000,
      use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: ci
      ? 'npm run preview -- --port 4175 --strictPort'
      : 'npm run build -- --outDir .compat-dist && npm run preview -- --port 4175 --strictPort --outDir .compat-dist',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: !ci,
    timeout: 60_000,
  },
});
