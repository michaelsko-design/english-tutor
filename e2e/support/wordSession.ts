import type { Locator } from '@playwright/test';
import { expect } from './test';

/**
 * Answers the word-list engine's step on screen the right way, given its words (English → Hebrew):
 * a meaning match or letter magnets; a voice step is skipped.
 */
export async function answerWordStep(session: Locator, words: Record<string, string>): Promise<void> {
  const meaning = session.getByText(/איזו מילה באנגלית פירושה/);
  const bank = session.getByLabel('האותיות');
  const skipVoice = session.getByRole('button', { name: /אני במקום שקט/ });
  await expect(meaning.or(bank).or(skipVoice)).toBeVisible();
  if (await skipVoice.isVisible()) {
    await skipVoice.click();
    return;
  }
  if (await meaning.isVisible()) {
    const prompt = (await meaning.textContent()) ?? '';
    const translation = prompt.match(/"(.+)"/)?.[1];
    const wordEn = Object.keys(words).find((word) => words[word] === translation);
    if (!wordEn) throw new Error(`unknown meaning prompt: ${prompt}`);
    await session.getByRole('button', { name: wordEn, exact: true }).click();
    return;
  }
  const tiles = bank.getByRole('button');
  const letters = (await tiles.allTextContents()).map((text) => text.trim().toLowerCase());
  const wordEn = Object.keys(words).find((word) => [...word].sort().join('') === [...letters].sort().join(''));
  if (!wordEn) throw new Error(`no word for the letters ${letters.join('')}`);
  const used = new Set<number>();
  for (const letter of wordEn) {
    const idx = letters.findIndex((tile, i) => !used.has(i) && tile === letter);
    used.add(idx);
    await tiles.nth(idx).click();
  }
  await session.getByRole('button', { name: /בדיקת איות/ }).click();
}
