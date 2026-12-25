import { expect, test } from './support/test';
import { expectDashboard, readHudDiamonds, startAsNewLearner } from './support/app';
import { findUid, readDocument } from './support/emulator';
import { answerWordStep } from './support/wordSession';

const WORDS: Record<string, string> = { apple: 'תפוח', bread: 'לחם', milk: 'חלב', tiger: 'נמר' };
/** A full reward at 80%+: data/customWordLists.ts */
const FULL_XP = 15;
const FULL_DIAMONDS = 5;

interface SavedLearner {
  xp: number;
  diamonds: number;
  missionsToday: number;
  streakDays: number;
}

async function readSaved(uid: string): Promise<SavedLearner> {
  const doc = await readDocument(`learners/${uid}`);
  const stats = (doc?.stats ?? {}) as Record<string, number>;
  const counters = (doc?.dailyCounters ?? {}) as Record<string, number>;
  return {
    xp: stats.xp ?? 0,
    diamonds: stats.diamonds ?? 0,
    missionsToday: counters.missionsCompletedToday ?? 0,
    streakDays: stats.streakDays ?? 0,
  };
}

test('a reload on the word-list result keeps the reward, once', async ({ page, learner }) => {
  await startAsNewLearner(page, learner, { name: 'נועה', age: 10 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('no uid');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);

  await page.getByRole('button', { name: /^רשימות מילים/ }).click();
  await page.getByRole('dialog', { name: 'רשימות המילים שלי' }).getByRole('button', { name: /ייבוא|הוספת|הדבקת/ }).first().click();
  await page.getByLabel('המילים מהדף').fill(Object.entries(WORDS).map(([en, he]) => `${en} - ${he}`).join('\n'));
  await page.getByRole('button', { name: /שמירת הרשימה/ }).click();

  const session = page.getByRole('dialog', { name: 'תרגול רשימת מילים' });
  await expect(session).toBeVisible();
  const counter = await session.getByText(/^1\/\d+$/).textContent();
  const stepCount = Number(counter?.split('/')[1]);
  const before = await readSaved(uid);
  const hudBefore = await readHudDiamonds(page);
  for (let step = 0; step < stepCount; step++) {
    await expect(session.getByText(`${step + 1}/${stepCount}`)).toBeVisible();
    await answerWordStep(session, WORDS);
    await page.getByRole('button', { name: /לשלב הבא|לתוצאות/ }).click();
  }

  // Leave at once, with no button pressed and no wait for the cloud save
  await expect(page.getByRole('dialog', { name: 'תוצאות' })).toContainText('100%');
  await page.reload();
  await expectDashboard(page);

  const expected = {
    xp: before.xp + FULL_XP,
    diamonds: before.diamonds + FULL_DIAMONDS,
    missionsToday: before.missionsToday + 1,
    streakDays: 1,
  };
  await expect.poll(() => readSaved(uid)).toEqual(expected);
  await expect.poll(() => readHudDiamonds(page)).toBe(hudBefore + FULL_DIAMONDS);

  // Another reload doesn't pay again
  await page.reload();
  await expectDashboard(page);
  await expect.poll(() => readHudDiamonds(page)).toBe(hudBefore + FULL_DIAMONDS);
  expect(await readSaved(uid)).toEqual(expected);
});
