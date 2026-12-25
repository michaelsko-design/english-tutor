/**
 * Renders cover.html to the Facebook cover, 3280x1440 PNG (opened from disk, no dev server).
 *   node marketing/facebook/renderCover.mjs [--previews <dir>]
 * Fails when the font or an image did not load, or text leaves the area both desktop and phones show.
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const DIR = dirname(fileURLToPath(import.meta.url));
const OUTPUT = join(DIR, 'englishvibe-facebook-cover-parents.png');
const SIZE = { width: 1640, height: 720 };
/** Desktop shows about 2.68:1, centred; phones 16:9, so the middle 1280px; text stays above the dark fade at the bottom of it */
const DESKTOP_HEIGHT = 612;
const BAND_TOP = (SIZE.height - DESKTOP_HEIGHT) / 2;
const SAFE = { left: 188, right: 1452, top: BAND_TOP + 24, bottom: BAND_TOP + DESKTOP_HEIGHT * 0.86 };

const previewFlag = process.argv.indexOf('--previews');
const previewDir = previewFlag > 0 ? process.argv[previewFlag + 1] : null;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(join(DIR, 'cover.html')).href);
  if ((await page.evaluate(() => window.scrollX + document.body.scrollLeft)) !== 0) throw new Error('the page is scrolled sideways');
  const problems = await page.evaluate(async (safe) => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode()));
    const loaded = [...document.fonts].filter((font) => font.status === 'loaded').length;
    const outside = [...document.querySelectorAll('.say')].filter((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const box = range.getBoundingClientRect();
      return box.left < safe.left || box.right > safe.right || box.top < safe.top || box.bottom > safe.bottom;
    });
    return [...(loaded === 0 ? ['font not loaded'] : []), ...outside.map((el) => `outside the safe band: ${el.textContent}`)];
  }, SAFE);
  if (problems.length > 0) throw new Error(problems.join('; '));
  await page.screenshot({ path: OUTPUT });
  console.log(`Wrote ${OUTPUT}`);

  if (previewDir) {
    mkdirSync(previewDir, { recursive: true });
    const src = pathToFileURL(OUTPUT).href;
    const preview = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    await preview.goto(pathToFileURL(join(DIR, 'cover.html')).href);
    const avatar = (side, size, top) =>
      `<img src="../../public/icon-512.png" style="position:absolute;${side}:16px;top:${top}px;width:${size}px;border:4px solid #fff;border-radius:50%">`;
    const shot = (width, ratio, inner) =>
      `<div style="position:relative;width:${width}px;height:${width / ratio + 110}px;background:#fff"><img src="${src}" style="width:100%;height:${width / ratio}px;object-fit:cover;display:block">${inner}</div>`;
    await preview.evaluate((html) => {
      document.head.innerHTML = '';
      document.body.innerHTML = html;
      document.body.style.cssText = 'margin:0;background:#ddd;direction:ltr';
    }, `${shot(940, 2.68, avatar('left', 150, 376))}<div style="display:flex;gap:20px;margin-top:20px">${shot(390, 16 / 9, avatar('left', 130, 150))}${shot(390, 16 / 9, avatar('right', 130, 150))}</div>`);
    await preview.waitForLoadState('networkidle');
    await preview.screenshot({ path: join(previewDir, 'fb-previews.png'), fullPage: true });
  }
} finally {
  await browser.close();
}
