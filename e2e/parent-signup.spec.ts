import { findUid, readDocument } from './support/emulator';
import { expect, test } from './support/test';

test.describe('parent sign-up (the parents page, 2026-12-12)', () => {
  test('a parent without Google opens a username account, agrees once, and lands in the parent area', async ({ page, learner }) => {
    // Test values for the emulators only: the learner fixture's name, and a long test password
    const username = `p${learner.username}`;
    const password = `pw-${learner.pin}-${learner.pin}`;
    await page.goto('/?parent&signup=1&src=wa-parents');

    await expect(page.getByRole('heading', { name: 'הרשמה להורים' })).toBeVisible({ timeout: 20_000 });
    const google = page.getByRole('button', { name: 'הרשמה עם Google' });
    await expect(google).toBeDisabled();

    await page.getByRole('checkbox').check();
    await expect(google).toBeEnabled();
    await page.getByRole('button', { name: 'אין לכם Google? בחרו שם משתמש' }).click();
    await page.getByLabel(/שם משתמש/).fill(username);
    await page.getByLabel(/סיסמה/).fill(password);
    await page.screenshot({ path: test.info().outputPath('parent-signup.png') });
    await page.getByRole('button', { name: 'פתיחת חשבון הורה' }).click();

    await expect(page.getByText('הלומדים המחוברים')).toBeVisible({ timeout: 20_000 });
    const uid = await findUid(username);
    expect(uid).not.toBeNull();
    const marker = await readDocument(`parents/${uid}`);
    expect(marker).toMatchObject({ termsVersion: expect.any(String), privacyVersion: expect.any(String), acceptedAt: expect.any(String) });
    // A parent account never gets a learner profile
    expect(await readDocument(`learners/${uid}`)).toBeNull();

    // The app's own address (the app icon) opens the parent area for this account
    await page.goto('/');
    await expect(page.getByText('הלומדים המחוברים')).toBeVisible({ timeout: 20_000 });
  });
});
