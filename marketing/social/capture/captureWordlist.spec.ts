/** V1 + P2: a grade-4 learner types the teacher's list and practises it (meaning, spelling, voice). */
import type { Page } from '@playwright/test';
import { startAsNewLearner } from '../../../e2e/support/app';
import { expect, test } from '../../../e2e/support/test';
import { boxOf, hear, scriptMicrophone, ShotFolder } from './support';

const LIST_TITLE = 'הכתבה מחר';
const WORDS = [
  { en: 'apple', he: 'תפוח' },
  { en: 'school', he: 'בית ספר' },
  { en: 'friend', he: 'חבר' },
  { en: 'happy', he: 'שמח' },
  { en: 'water', he: 'מים' },
  { en: 'book', he: 'ספר' },
  { en: 'sun', he: 'שמש' },
  { en: 'play', he: 'לשחק' },
];
const LIST_TEXT = WORDS.map(({ en, he }) => `${en} - ${he}`).join('\n');
const KEY_SETTLE_MS = 40;
const MAX_STEPS = 20;

async function typeList(page: Page, shots: ShotFolder): Promise<void> {
  await page.getByRole('button', { name: /רשימות מילים/ }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: /ייבוא רשימה/ }).click();
  const importer = page.getByRole('dialog', { name: 'ייבוא רשימת מילים' });
  await importer.getByPlaceholder(/./).first().fill(LIST_TITLE);
  await importer.locator('textarea').click();
  await shots.take(page, 'type-000');
  let frame = 0;
  for (const char of LIST_TEXT) {
    if (char === '\n') await page.keyboard.press('Enter');
    else await page.keyboard.insertText(char);
    frame += 1;
    await shots.take(page, `type-${String(frame).padStart(3, '0')}`, KEY_SETTLE_MS);
  }
  await expect(importer.getByRole('list', { name: 'תצוגה מקדימה' }).getByRole('listitem')).toHaveCount(WORDS.length);
  const save = importer.getByRole('button', { name: /שמירת הרשימה/ });
  await save.scrollIntoViewIfNeeded();
  await shots.take(page, 'type-done');
  shots.meta.typeFrames = frame;
  shots.meta.saveBox = await boxOf(save);
  await save.click();
}

/** Every step is captured under its word; the timeline picks which ones the video shows. */
async function practise(page: Page, shots: ShotFolder): Promise<void> {
  const session = page.getByRole('dialog', { name: 'תרגול רשימת מילים' });
  const results = page.getByRole('dialog', { name: 'תוצאות' });
  await expect(session).toBeVisible();
  const next = page.getByRole('button', { name: /לשלב הבא|לתוצאות/ });
  const microphone = session.getByRole('button', { name: 'לחצי ודברי' });
  const tiles = session.getByLabel('האותיות');
  const steps: Record<string, unknown>[] = [];
  let hasMissedOnce = false;

  for (let step = 0; step < MAX_STEPS; step++) {
    await page.waitForTimeout(250);
    if (await results.isVisible()) break;
    const hide = session.getByRole('button', { name: /הסתרת הרמז/ });
    if (await hide.isVisible()) await hide.click();

    if (await microphone.isVisible()) {
      const text = await session.innerText();
      const word = WORDS.find(({ en }) => text.split(/\s+/).includes(en));
      if (!word) throw new Error(`no list word on the voice step: ${text}`);
      await shots.take(page, `voice-${word.en}-0`);
      const micBox = await boxOf(microphone);
      await microphone.click();
      await shots.take(page, `voice-${word.en}-1`, 300);
      await hear(page, word.en);
      await expect(next).toBeVisible();
      await next.scrollIntoViewIfNeeded();
      await shots.take(page, `voice-${word.en}-ok`);
      steps.push({ kind: 'voice', word: word.en, micBox });
    } else if (await tiles.isVisible()) {
      const letters = await tiles.getByRole('button').evaluateAll((buttons) =>
        buttons.map((button) => (button.getAttribute('aria-label') ?? '').replace('letter ', '')));
      const key = letters.map((letter) => letter.toLowerCase()).sort().join('');
      const word = WORDS.find(({ en }) => en.split('').sort().join('') === key);
      if (!word) throw new Error(`no list word has the letters ${letters.join('')}`);
      await shots.take(page, `spell-${word.en}-0`);
      const taps = [];
      for (const [idx, letter] of word.en.split('').entries()) {
        const tile = tiles.getByRole('button', { name: `letter ${letter}`, disabled: false }).first();
        taps.push(await boxOf(tile));
        await tile.click();
        await shots.take(page, `spell-${word.en}-${idx + 1}`, 250);
      }
      const check = session.getByRole('button', { name: /בדיקת איות/ });
      const checkBox = await boxOf(check);
      await check.click();
      await expect(next).toBeVisible();
      await next.scrollIntoViewIfNeeded();
      await shots.take(page, `spell-${word.en}-ok`);
      steps.push({ kind: 'spell', word: word.en, taps, checkBox });
    } else {
      const prompt = await session.innerText();
      const word = WORDS.find(({ he }) => prompt.includes(`"${he}"`));
      if (!word) throw new Error(`no list word for the prompt: ${prompt}`);
      await shots.take(page, `match-${word.en}-0`);
      const option = session.getByRole('button', { name: word.en, exact: true });
      const tapBox = await boxOf(option);
      // One honest mistake on the second word, so the result isn't a perfect 100%
      if (!hasMissedOnce && step === 1) {
        const others = WORDS.filter(({ en }) => en !== word.en);
        for (const { en } of others) {
          const wrong = session.getByRole('button', { name: en, exact: true });
          if (await wrong.isVisible()) { await wrong.click(); hasMissedOnce = true; break; }
        }
      }
      await option.click();
      await expect(next).toBeVisible();
      await shots.take(page, `match-${word.en}-ok`);
      steps.push({ kind: 'match', word: word.en, tapBox });
    }
    await next.click();
  }
  await expect(results).toBeVisible();
  await shots.take(page, 'result', 1500);
  shots.meta.resultText = await results.innerText();
  shots.meta.steps = steps;
}

/** TYPE_ONLY=1 records just the typing, into shots/wordlist-typing, and leaves the practice screens as they are */
const IS_TYPE_ONLY = process.env.TYPE_ONLY === '1';

test('word-list screens', async ({ page, learner }) => {
  const shots = new ShotFolder(IS_TYPE_ONLY ? 'wordlist-typing' : 'wordlist');
  await scriptMicrophone(page);
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'נועה', age: 9 });
  await typeList(page, shots);
  if (!IS_TYPE_ONLY) await practise(page, shots);
  shots.save();
});
