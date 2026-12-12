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
  test('a learner tab open in the same browser does not make the new parent a learner (found on staging)', async ({ page, context, learner }) => {
    const username = `q${learner.username}`;
    const password = `pw-${learner.pin}-${learner.pin}`;
    // The child's app, open in another tab of the same browser (or installed from it)
    const childTab = await context.newPage();
    // Every save the child tab sends: none may be a learner profile
    const childLearnerWrites: string[] = [];
    childTab.on('request', (request) => {
      const body = request.postData() ?? '';
      if (request.url().includes('/Write/') && decodeURIComponent(body).includes('/documents/learners/')) childLearnerWrites.push(request.url());
    });
    await childTab.goto('/');
    await page.goto('/?parent&signup=1');
    await expect(page.getByRole('heading', { name: 'הרשמה להורים' })).toBeVisible({ timeout: 20_000 });

    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'אין לכם Google? בחרו שם משתמש' }).click();
    await page.getByLabel(/שם משתמש/).fill(username);
    await page.getByLabel(/סיסמה/).fill(password);
    await page.getByRole('button', { name: 'פתיחת חשבון הורה' }).click();

    await expect(page.getByText('הלומדים המחוברים')).toBeVisible({ timeout: 20_000 });
    const uid = await findUid(username);
    expect(await readDocument(`parents/${uid}`)).toMatchObject({ acceptedAt: expect.any(String) });
    // The outcome: whichever way the race goes (the note keeps a new child tab off the account; the
    // finish removes an unused profile an older one made), the parent ends with no learner profile
    // Give the child tab time to react to the shared sign-in, then check it made nothing
    await childTab.waitForTimeout(5_000);
    expect(childLearnerWrites, 'learner saves from the child tab').toEqual([]);
    expect(await readDocument(`learners/${uid}`)).toBeNull();
    await childTab.close();
  });
});
