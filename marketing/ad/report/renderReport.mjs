/**
 * Renders marketing/ad/report/report.html to the four carousel cards, 1080x1080 PNG each.
 * The page is opened from disk, so no dev server and no emulators are needed.
 *   node marketing/ad/report/renderReport.mjs
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const REPORT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(REPORT_DIR, '..', '..', '..');
const PAGE_URL = pathToFileURL(join(REPORT_DIR, 'report.html')).href;
const CARD_SIZE = 1080;
const CARDS = [
  { number: 1, name: 'hook' },
  { number: 2, name: 'weekly-report' },
  { number: 3, name: 'safety' },
  { number: 4, name: 'end' },
];
const MAX_WORDS_PER_CARD = 12;
const FONT_FAMILY = 'Rubik Variable';
const REQUIRED_FILES = [
  'node_modules/@fontsource-variable/rubik/files/rubik-latin-wght-normal.woff2',
  'node_modules/@fontsource-variable/rubik/files/rubik-hebrew-wght-normal.woff2',
  'public/site/screens/parent-report.webp',
  'public/art/cozy-studio/companion-wave.webp',
];

const missing = REQUIRED_FILES.filter((file) => !existsSync(join(REPO_ROOT, file)));
if (missing.length > 0) {
  throw new Error(`Missing files the ad needs:\n  ${missing.join('\n  ')}`);
}

/** Fails when the font or an image did not load, the copy leaves the card, or a card says too much */
async function checkCard(page, card) {
  const result = await page.evaluate(
    async ({ fontFamily, size, cardNumber }) => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode()));
      const problems = [];
      if (!document.fonts.check(`800 40px "${fontFamily}"`, 'אב Ab')) problems.push('font not loaded');
      const cardElement = document.querySelector(`#card-${cardNumber}`);
      const strip = cardElement.querySelector('.strip').getBoundingClientRect();
      const copyBlocks = [...cardElement.querySelectorAll('.say')];
      for (const element of copyBlocks.flatMap((block) => [...block.children])) {
        const box = element.getBoundingClientRect();
        if (box.left < 0 || box.top < 0 || box.right > size || box.bottom > strip.top) {
          problems.push(`"${element.textContent.trim()}" leaves the card or runs under the strip`);
        }
      }
      const words = copyBlocks.flatMap((block) => block.innerText.split(/\s+/).filter(Boolean));
      return { problems, wordCount: words.length };
    },
    { fontFamily: FONT_FAMILY, size: CARD_SIZE, cardNumber: card.number },
  );
  if (result.wordCount > MAX_WORDS_PER_CARD) {
    result.problems.push(`${result.wordCount} words (at most ${MAX_WORDS_PER_CARD})`);
  }
  if (result.problems.length > 0) throw new Error(`card ${card.number}: ${result.problems.join('; ')}`);
  return result.wordCount;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: CARD_SIZE, height: CARD_SIZE }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error('pageerror:', error.message));
  for (const card of CARDS) {
    await page.goto(`${PAGE_URL}?card=${card.number}`, { waitUntil: 'load' });
    const wordCount = await checkCard(page, card);
    const output = join(REPORT_DIR, `englishvibe-report-${card.number}-${card.name}.png`);
    await page.screenshot({ path: output });
    console.log(`Wrote ${output} (${wordCount} words)`);
  }
} finally {
  await browser.close();
}
