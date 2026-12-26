import { defineConfig, devices } from '@playwright/test';

/**
 * Captures the real app screens of the social posts (marketing/social/shots) against the
 * Firebase emulators, like `npm run site:screens`. From the project root:
 *   npx firebase emulators:exec --only auth,firestore --project demo-english-vibe "npx playwright test -c marketing/social/capture/playwright.social.config.ts"
 */
const PORT = 5179;
const BASE_URL = `http://localhost:${PORT}`;
// e2e/global-setup.ts warms this server up
process.env.E2E_BASE_URL = BASE_URL;

export default defineConfig({
  testDir: '.',
  testMatch: /capture.*\.spec\.ts/,
  globalSetup: '../../../e2e/global-setup.ts',
  // Each test has its own learner and shots folder
  fullyParallel: true,
  workers: 2,
  timeout: 480_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: './test-results',
  use: {
    baseURL: BASE_URL,
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
    },
  ],
  webServer: {
    command: `npm run dev:emu -- --port ${PORT} --strictPort`,
    cwd: '../../..',
    url: BASE_URL,
    // CAPTURE_REUSE=1: the emulators and the dev server are already running, for quick tries in a row
    reuseExistingServer: process.env.CAPTURE_REUSE === '1',
    timeout: 120_000,
    env: { E2E_BASE_URL: BASE_URL },
  },
});
