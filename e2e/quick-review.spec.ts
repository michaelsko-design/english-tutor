import { EMULATOR_PROJECT_ID, findUid, readDocument } from './support/emulator';
import { expect, test } from './support/test';
import { expectDashboard, startAsNewLearner } from './support/app';
import { answerWordStep } from './support/wordSession';

const WORDS: Record<string, string> = { apple: 'תפוח', bread: 'לחם', milk: 'חלב', tiger: 'נמר' };
const YESTERDAY = '2026-01-01';
const DOCUMENTS = `http://127.0.0.1:8080/v1/projects/${EMULATOR_PROJECT_ID}/databases/(default)/documents`;

/** Gives the learner missed words waiting for review, past the security rules (like the server). */
async function seedMissedWords(uid: string): Promise<void> {
  const fields = Object.fromEntries(
    Object.entries(WORDS).map(([wordEn, translationHe]) => [
      wordEn,
      {
        mapValue: {
          fields: {
            wordEn: { stringValue: wordEn },
            translationHe: { stringValue: translationHe },
            missedOn: { stringValue: YESTERDAY },
          },
        },
      },
    ])
  );
  const response = await fetch(`${DOCUMENTS}/learners/${uid}?updateMask.fieldPaths=missedWords`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { missedWords: { mapValue: { fields } } } }),
  });
  expect(response.ok, await response.text()).toBe(true);
}

test.describe('the 1-minute review', () => {
  test('offers missed words on the home screen, reviews them, and rests until tomorrow', async ({ page, learner }) => {
    await startAsNewLearner(page, learner, { name: 'נועה', age: 10 });
    const uid = await findUid(learner.username);
    if (!uid) throw new Error('no uid');
    // The profile is saved after a short delay: seed only once it is in the cloud
    await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);
    await seedMissedWords(uid);
    await page.reload();
    await expectDashboard(page);

    const card = page.getByRole('region', { name: 'חזרה של דקה' });
    await expect(card).toContainText('4 מילים');
    await card.getByRole('button', { name: 'מתחילים' }).click();

    const session = page.getByRole('dialog', { name: 'תרגול רשימת מילים' });
    const next = page.getByRole('button', { name: /לשלב הבא|לתוצאות/ });
    // 4 words: a meaning match and letter magnets each, no voice round
    for (let step = 0; step < 8; step++) {
      await expect(session.getByText(`${step + 1}/8`)).toBeVisible();
      await answerWordStep(session, WORDS);
      await expect(page.getByRole('alert')).toContainText('נכון');
      await next.click();
    }
    await expect(page.getByRole('heading', { name: /המילים האלה כבר יושבות טוב יותר/ })).toBeVisible();
    // Saved as the result opened: a reload there, with no button pressed, keeps the review
    await page.reload();

    await expectDashboard(page);
    await expect(card).toBeHidden();
    await expect
      .poll(async () => {
        const doc = await readDocument(`learners/${uid}`);
        const missed = (doc?.missedWords ?? {}) as Record<string, { clearedOn?: string }>;
        return {
          isDoneToday: typeof doc?.quickReviewDoneOn === 'string' && doc.quickReviewDoneOn > YESTERDAY,
          clearedCount: Object.values(missed).filter((word) => word.clearedOn && word.clearedOn > YESTERDAY).length,
        };
      })
      .toEqual({ isDoneToday: true, clearedCount: 4 });

    // The review counts for today's rotating quests: its kind is counted and the day's 3 quests are frozen
    await expect
      .poll(async () => {
        const counters = ((await readDocument(`learners/${uid}`))?.dailyCounters ?? {}) as {
          kindCounts?: Record<string, number>;
          questIds?: string[];
        };
        return { reviews: counters.kindCounts?.['quick-review'], quests: counters.questIds?.length, first: counters.questIds?.[0] };
      })
      .toEqual({ reviews: 1, quests: 3, first: 'quest-daily-mission' });
    await expect(page.getByRole('button', { name: /^אתגרים יומיים: [1-3] מתוך 3 הושלמו/ })).toBeVisible();
  });
});
