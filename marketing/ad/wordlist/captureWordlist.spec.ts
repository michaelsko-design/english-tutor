/**
 * Captures the real screens the word-list ad shows, on a phone, against the Firebase emulators:
 * a new grade-4 learner types a school word list into the importer (one screenshot per key),
 * plays the practice session it opens (meaning match, letter magnets, voice skipped), and saves
 * the result. Screenshots and the tap positions go to marketing/ad/wordlist/shots.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import { expectDashboard, startAsNewLearner } from '../../../e2e/support/app';
import { expect, test } from '../../../e2e/support/test';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), 'shots');
const JPEG_QUALITY = 90;
const SETTLE_MS = 700;
const KEY_SETTLE_MS = 50;
const LIST_TITLE = 'הכתבה ביום חמישי';
const WORDS = [
  { en: 'lion', he: 'אריה' },
  { en: 'garden', he: 'גינה' },
  { en: 'because', he: 'כי' },
  { en: 'window', he: 'חלון' },
  { en: 'kitchen', he: 'מטבח' },
  { en: 'friend', he: 'חבר' },
];
const LIST_TEXT = WORDS.map(({ en, he }) => `${en} - ${he}`).join('\n');
const MAX_STEPS = 20;

interface Box { x: number; y: number; width: number; height: number }
const boxes: Record<string, Box> = {};
const meta: Record<string, unknown> = { words: WORDS, title: LIST_TITLE, boxes };

async function shot(page: Page, name: string, settleMs = SETTLE_MS): Promise<void> {
  await page.waitForTimeout(settleMs);
  // The open sheet's place on the screen (CSS px), so the ad can keep it steady while it grows
  const dialog = page.getByRole('dialog').last();
  if (await dialog.isVisible()) boxes[name] = await boxOf(dialog);
  await page.screenshot({ path: join(OUT_DIR, `${name}.jpg`), type: 'jpeg', quality: JPEG_QUALITY });
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('no bounding box');
  return box;
}

const homeTile = (page: Page, label: RegExp) => page.getByRole('button', { name: label }).filter({ visible: true }).first();

async function captureHud(page: Page, name: string): Promise<void> {
  const streak = page.getByRole('button', { name: /ימי רצף/ }).filter({ visible: true }).first();
  const gems = page.getByRole('button', { name: /פתיחת החנות/ }).filter({ visible: true }).first();
  meta[name] = {
    streakLabel: await streak.getAttribute('aria-label'),
    gemsLabel: await gems.getAttribute('aria-label'),
    streakBox: await boxOf(streak),
    gemsBox: await boxOf(gems),
  };
  await shot(page, name);
}

async function typeList(page: Page): Promise<void> {
  await homeTile(page, /רשימות מילים/).click();
  await shot(page, 'lists-empty');
  await page.getByRole('button', { name: /ייבוא רשימה/ }).click();
  const importer = page.getByRole('dialog', { name: 'ייבוא רשימת מילים' });
  await importer.getByPlaceholder(/./).first().fill(LIST_TITLE);
  const textarea = importer.locator('textarea');
  await textarea.click();
  await shot(page, 'type-000');
  let frame = 0;
  for (const char of LIST_TEXT) {
    if (char === '\n') await page.keyboard.press('Enter');
    else await page.keyboard.insertText(char);
    frame += 1;
    await shot(page, `type-${String(frame).padStart(3, '0')}`, KEY_SETTLE_MS);
  }
  meta.typeFrames = frame;
  await expect(importer.getByRole('list', { name: 'תצוגה מקדימה' }).getByRole('listitem')).toHaveCount(WORDS.length);
  const save = importer.getByRole('button', { name: /שמירת הרשימה/ });
  await save.scrollIntoViewIfNeeded();
  await shot(page, 'type-done');
  meta.saveBox = await boxOf(save);
  await save.click();
}

async function closeHint(session: Locator): Promise<void> {
  const hide = session.getByRole('button', { name: /הסתרת הרמז/ });
  if (await hide.isVisible()) await hide.click();
}

async function playSession(page: Page): Promise<void> {
  const session = page.getByRole('dialog', { name: 'תרגול רשימת מילים' });
  await expect(session).toBeVisible();
  const next = page.getByRole('button', { name: /לשלב הבא|לתוצאות/ });
  const skipVoice = session.getByRole('button', { name: /אני במקום שקט/ });
  const tiles = session.getByLabel('האותיות');
  const results = page.getByRole('dialog', { name: 'תוצאות' });
  let hasMatchShot = false;
  let hasSpellShot = false;

  for (let stepNo = 0; stepNo < MAX_STEPS; stepNo++) {
    await page.waitForTimeout(250);
    if (await results.isVisible()) break;
    await closeHint(session);
    if (await skipVoice.isVisible()) {
      await skipVoice.click();
    } else if (await tiles.isVisible()) {
      const letters = (await tiles.getByRole('button').evaluateAll((buttons) =>
        buttons.map((button) => (button.getAttribute('aria-label') ?? '').replace('letter ', ''))
      )) as string[];
      const key = letters.map((letter) => letter.toLowerCase()).sort().join('');
      const word = WORDS.find(({ en }) => en.split('').sort().join('') === key);
      if (!word) throw new Error(`no list word has the letters ${letters.join('')}`);
      const isShown = !hasSpellShot;
      const taps: Box[] = [];
      if (isShown) await shot(page, 'spell-0');
      for (const [idx, letter] of word.en.split('').entries()) {
        const tile = tiles.getByRole('button', { name: `letter ${letter}`, disabled: false }).first();
        if (isShown) taps.push(await boxOf(tile));
        await tile.click();
        if (isShown) await shot(page, `spell-${idx + 1}`, 250);
      }
      const check = session.getByRole('button', { name: /בדיקת איות/ });
      if (isShown) meta.spell = { word: word.en, he: word.he, tiles: letters, taps, checkBox: await boxOf(check) };
      await check.click();
      await expect(next).toBeVisible();
      if (isShown) {
        await next.scrollIntoViewIfNeeded();
        await shot(page, 'spell-ok');
        hasSpellShot = true;
      }
    } else {
      const promptHe = await session.innerText();
      const word = WORDS.find(({ he }) => promptHe.includes(`"${he}"`));
      if (!word) throw new Error(`no list word for the prompt: ${promptHe}`);
      const option = session.getByRole('button', { name: word.en, exact: true });
      const isShown = !hasMatchShot;
      if (isShown) {
        await shot(page, 'match-0');
        meta.match = { word: word.en, he: word.he, tapBox: await boxOf(option) };
      }
      await option.click();
      await expect(next).toBeVisible();
      if (isShown) {
        await shot(page, 'match-ok');
        hasMatchShot = true;
      }
    }
    await next.click();
  }

  await expect(results).toBeVisible();
  await shot(page, 'result', 1500);
  const save = results.getByRole('button', { name: /שמירה וחזרה לדשבורד/ });
  meta.result = { saveBox: await boxOf(save), text: await results.innerText() };
  await save.click();
  await shot(page, 'lists-after', 1500);
  meta.listsAfterText = await page.getByRole('dialog', { name: 'רשימות המילים שלי' }).innerText();
}

test('word-list ad screens', async ({ page, learner }) => {
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  // The dev server compiles the app on the first browser load: give it time once
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'נועה', age: 9 });
  await captureHud(page, 'home-before');

  await typeList(page);
  await playSession(page);

  await page.reload({ waitUntil: 'load' });
  await expectDashboard(page);
  await captureHud(page, 'home-after');
  writeFileSync(join(OUT_DIR, 'meta.json'), JSON.stringify(meta, null, 2));
});
