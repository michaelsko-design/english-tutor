import { defineConfig } from '@playwright/test';

/** Shop before/after shots against the shop-preview.html harness. SHOTS=before|after npx playwright test -c design-reviews/shop/playwright.config.ts */
const PORT = 5177;
export default defineConfig({
  testDir: '.',
  testMatch: /captureShop\.spec\.ts/,
  workers: 1,
  timeout: 240_000,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, locale: 'he-IL', reducedMotion: 'reduce' },
  projects: [
    { name: 'phone', use: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/shop-preview.html`,
    reuseExistingServer: true,
    timeout: 120_000,
    cwd: '../..',
  },
});
