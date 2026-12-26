/**
 * Renders marketing/ad/tutor/tutor.html to six PNGs: headline A, B, C, each in 1:1 and 4:5.
 * The page is opened from disk, so no dev server is needed.
 *   node marketing/ad/tutor/renderTutor.mjs
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const TUTOR_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(TUTOR_DIR, '..', '..', '..');
const PAGE_URL = pathToFileURL(join(TUTOR_DIR, 'tutor.html')).href;
const VERSIONS = ['A', 'B', 'C'];
const SIZES = [
  { name: 'square', label: '1x1', width: 1080, height: 1080 },
  { name: 'portrait', label: '4x5', width: 1080, height: 1350 },
];
const FONT_FAMILY = 'Rubik Variable';
const REQUIRED_FILES = [
  'node_modules/@fontsource-variable/rubik/files/rubik-latin-wght-normal.woff2',
  'node_modules/@fontsource-variable/rubik/files/rubik-hebrew-wght-normal.woff2',
  'public/site/screens/home.webp',
  'public/art/cozy-studio/companion-wave.webp',
];

const missing = REQUIRED_FILES.filter((file) => !existsSync(join(REPO_ROOT, file)));
if (missing.length > 0) {
  throw new Error(`Missing files the ad needs:\n  ${missing.join('\n  ')}`);
}

/** Fails when the font or an image did not load, or when something sticks out of the frame */
async function checkPage(page, size) {
  const problems = await page.evaluate(
    async ({ fontFamily, width, height }) => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode()));
      const found = [];
      if (!document.fonts.check(`800 40px "${fontFamily}"`, 'אב ₪ Ab')) found.push('font not loaded');
      for (const selector of ['.headline', '.half-lesson .label', '.half-lesson .price', '.half-month .label', '.price-sticker', '.brand', '.free']) {
        const box = document.querySelector(selector).getBoundingClientRect();
        if (box.left < 0 || box.top < 0 || box.right > width || box.bottom > height) found.push(`${selector} leaves the frame`);
      }
      const headline = document.querySelector('.headline');
      if (headline.scrollHeight > headline.clientHeight) found.push('headline overflows its band');
      return found;
    },
    { fontFamily: FONT_FAMILY, width: size.width, height: size.height },
  );
  if (problems.length > 0) throw new Error(`${size.name}: ${problems.join('; ')}`);
}

const browser = await chromium.launch();
try {
  for (const size of SIZES) {
    const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 });
    page.on('pageerror', (error) => console.error('pageerror:', error.message));
    for (const version of VERSIONS) {
      await page.goto(`${PAGE_URL}?v=${version}&size=${size.name}`, { waitUntil: 'load' });
      await checkPage(page, size);
      const output = join(TUTOR_DIR, `englishvibe-tutor-${version}-${size.label}.png`);
      await page.screenshot({ path: output });
      console.log(`Wrote ${output}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
