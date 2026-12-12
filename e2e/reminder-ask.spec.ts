import { findUid, readDocument } from './support/emulator';
import { expect, test } from './support/test';
import { expectDashboard, register, skipFirstLaunch } from './support/app';

test.describe('the daily-reminder ask at sign-up and every login', () => {
  // Headless Chromium reports notifications as blocked (even when granted), and a blocked browser is
  // never asked: the page sees a browser that hasn't been asked yet. The test never accepts the prompt.
  // Set on the context, so the second tab (the next app open) sees it too
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      Object.defineProperty(Notification, 'permission', { get: () => 'default' });
    });
  });

  test('comes up right after sign-up, and again on the next app open until it is answered "yes"', async ({ page, learner }) => {
    const choices = { name: 'נועה', age: 6 };
    // The learner answers "who are you" on the sign-up form itself
    await register(page, learner, '/', choices);

    // Before the welcome chest and the first mission
    const ask = page.getByRole('dialog', { name: /רוצה שאזכיר לך מחר/ });
    await expect(ask).toBeVisible({ timeout: 15_000 });
    await expect(ask).toContainText('עוזרת ללמוד טוב יותר ולשמור על הרצף');
    await expect(ask).not.toContainText('להורים:');
    await page.screenshot({ path: test.info().outputPath('reminder-ask-signup.png') });

    await ask.getByRole('button', { name: 'לא עכשיו' }).click();
    await expect(ask).toBeHidden();
    const uid = await findUid(learner.username);
    expect(uid).not.toBeNull();
    await expect.poll(async () => (await readDocument(`learners/${uid}`))?.reminderAskCount).toBe(1);

    // Moving around in the same session does not ask again
    await skipFirstLaunch(page);
    await expectDashboard(page);
    await expect(ask).toBeHidden();

    // A new app open (a new tab: a fresh session) asks again
    const next = await page.context().newPage();
    await next.goto('/');
    const askAgain = next.getByRole('dialog', { name: /רוצה שאזכיר לך מחר/ });
    await expect(askAgain).toBeVisible({ timeout: 20_000 });
    await askAgain.getByRole('button', { name: 'לא עכשיו' }).click();
    await expectDashboard(next);
    await expect.poll(async () => (await readDocument(`learners/${uid}`))?.reminderAskCount).toBe(2);
  });
});
