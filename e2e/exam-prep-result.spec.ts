import { expect, test } from './support/test';
import { expectDashboard, readHudDiamonds, startAsNewLearner } from './support/app';
import { findUid, readDocument, setLearnerField } from './support/emulator';
import { answerOptions } from './support/mission';

/** A practice day's first completion: data/examPrep.ts */
const DAY_XP = 20;
const DAY_DIAMONDS = 3;

async function readSaved(uid: string) {
  const doc = await readDocument(`learners/${uid}`);
  const stats = (doc?.stats ?? {}) as Record<string, number>;
  const counters = (doc?.dailyCounters ?? {}) as Record<string, number>;
  const days = ((doc?.examPrep ?? {}) as { days?: { completedAt?: string }[] }).days ?? [];
  return {
    xp: stats.xp ?? 0,
    diamonds: stats.diamonds ?? 0,
    missionsToday: counters.missionsCompletedToday ?? 0,
    streakDays: stats.streakDays ?? 0,
    daysDone: days.filter((day) => day.completedAt).length,
  };
}

/** A click that finds nothing fails in seconds, not at the end of the test */
test.use({ actionTimeout: 15_000 });

test('a reload on an exam-prep result keeps the day and its reward, once', async ({ page, learner }) => {
  await startAsNewLearner(page, learner, { name: 'נועה', age: 10 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('no uid');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);
  // A plan skips Saturdays for Shabbat observers: without this the test would have no session on a Saturday
  await setLearnerField(uid, 'isShabbatObserver', false);
  await page.reload();
  await expectDashboard(page);

  await page.getByRole('button', { name: /^הכנה למבחן/ }).click();
  await page.getByRole('region', { name: 'הכנה למבחן' }).getByRole('button').click();
  await page.getByRole('dialog', { name: 'הכנה למבחן' }).getByRole('button', { name: /יחידה 1:/ }).click();
  // Vocabulary only: every step is a multiple choice
  for (const skill of [/דקדוק/, /בניית משפטים/, /הבנת הנקרא/]) {
    await page.getByRole('button', { name: skill, pressed: true }).click();
  }
  await page.getByRole('button', { name: /בניית התוכנית שלי/ }).click();
  await page.getByRole('button', { name: /^(התחילי|התחל)$/ }).first().click();

  const session = page.getByRole('dialog', { name: 'תרגול למבחן' });
  await expect(session).toBeVisible();
  const stepCount = Number((await session.getByText(/^1\/\d+$/).textContent())?.split('/')[1]);
  const before = await readSaved(uid);
  const hudBefore = await readHudDiamonds(page);
  const next = page.getByRole('button', { name: /לשאלה הבאה|לתוצאות/ });
  for (let step = 0; step < stepCount; step++) {
    await expect(session.getByText(`${step + 1}/${stepCount}`)).toBeVisible();
    // The options are shuffled in the browser: try them in turn until one is right
    const options = answerOptions(session);
    for (let idx = 0; !(await next.isVisible()); idx++) {
      await options.nth(idx).click();
      await expect(options.nth(idx)).toHaveAccessibleName(/תשובה (נכונה|שגויה)/);
    }
    await next.click();
  }

  // Leave at once, with no button pressed and no wait for the cloud save
  await expect(page.getByRole('dialog', { name: 'תוצאות' })).toBeVisible();
  await page.reload();
  await expectDashboard(page);

  const expected = {
    xp: before.xp + DAY_XP,
    diamonds: before.diamonds + DAY_DIAMONDS,
    missionsToday: before.missionsToday + 1,
    streakDays: 1,
    daysDone: 1,
  };
  await expect.poll(() => readSaved(uid)).toEqual(expected);
  await expect.poll(() => readHudDiamonds(page)).toBe(hudBefore + DAY_DIAMONDS);

  // Another reload doesn't pay again
  await page.reload();
  await expectDashboard(page);
  await expect.poll(() => readHudDiamonds(page)).toBe(hudBefore + DAY_DIAMONDS);
  expect(await readSaved(uid)).toEqual(expected);
});
