import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startAsNewLearner } from './support/app';
import { answerStep, MAX_ROUNDS, missionDialog, NEXT_STEP, skipVoiceButton } from './support/mission';

/** Plays a grade 1 mission up to its voice step (the first step with the quiet-place link or the mic cards). */
async function playToVoiceStep(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'בואי נשחק!' }).click();
  const mission = missionDialog(page);
  await mission.getByRole('button', { name: /יאללה, בואי נתחיל/ }).click();
  await mission.getByRole('button', { name: /דילוג/ }).click();
  const voiceStep = mission.getByText(/עכשיו נדבר באנגלית|המיקרופון כבוי/);
  for (let round = 0; round < MAX_ROUNDS && !(await voiceStep.isVisible()); round++) {
    await answerStep(page, mission);
    await page.getByRole('button', { name: NEXT_STEP }).click();
  }
  return mission;
}

test.describe('the voice step and the browser mic question (onboarding step 5)', () => {
  test('before the browser asks, a friendly card says what is coming', async ({ page, learner }) => {
    await startAsNewLearner(page, learner, { name: 'נועה', age: 6 });
    const mission = await playToVoiceStep(page);

    await expect(mission.getByText(/הדפדפן ישאל אם מותר להשתמש במיקרופון/)).toBeVisible();
    await expect(mission.getByRole('button', { name: /הבנתי, בואו נדבר/ })).toBeVisible();
    // A child in a quiet place can still move on
    await expect(skipVoiceButton(mission)).toBeVisible();
  });

  test('a refused mic: a kind card, and the skip moves on', async ({ page, learner }) => {
    // The site's mic setting is "block" (Playwright can grant a permission but not deny one)
    await page.addInitScript(() => {
      const query = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (descriptor: PermissionDescriptor) =>
        descriptor.name === ('microphone' as PermissionName)
          ? Promise.resolve({ state: 'denied', onchange: null } as unknown as PermissionStatus)
          : query(descriptor);
    });
    await startAsNewLearner(page, learner, { name: 'נועה', age: 6 });
    const mission = await playToVoiceStep(page);

    await expect(mission.getByText(/המיקרופון כבוי, וזה בסדר/)).toBeVisible();
    await expect(mission.getByText(/חסומה/)).toHaveCount(0);
    await mission.getByRole('button', { name: /נדבר בפעם הבאה/ }).click();
    await expect(page.getByText(/אין בעיה! נדבר בפעם הבאה/)).toBeVisible();
    await expect(page.getByRole('button', { name: NEXT_STEP })).toBeVisible();
  });
});
