import { defineConfig, devices } from '@playwright/test';

/**
 * Captures the real app screens of the word-list ad (marketing/ad/wordlist/shots) against the
 * Firebase emulators, like `npm run site:screens`. From the project root:
 *   npx firebase emulators:exec --only auth,firestore --project demo-english-vibe "npx playwright test -c marketing/ad/wordlist/playwright.wordlist.config.ts"
 */
const PORT = 5178;
const BASE_URL = `http://localhost:${PORT}`;
// e2e/global-setup.ts warms this server up
process.env.E2E_BASE_URL = BASE_URL;

export default defineConfig({
  testDir: '.',
  testMatch: /captureWordlist\.spec\.ts/,
  globalSetup: '../../../e2e/global-setup.ts',
  workers: 1,
  timeout: 480_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: './test-results',
  use: {
    baseURL: BASE_URL,
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    command: `npm run dev:emu -- --port ${PORT} --strictPort`,
    cwd: '../../..',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { E2E_BASE_URL: BASE_URL },
  },
});
