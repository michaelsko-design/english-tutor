import { findUid, readDocument, writeDocument } from './support/emulator';
import { expect, test } from './support/test';

test.describe('parent first: sign up, open the child account, start the child here (2026-12-12)', () => {
  // Headless Chromium reports notifications as blocked; the page should see a browser not asked yet
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      Object.defineProperty(Notification, 'permission', { get: () => 'default' });
    });
  });

  test('a new parent opens the child account, it is linked at once, and the child starts on this phone', async ({ page, learner }) => {
    // Test values for the emulators only, made from the learner fixture's
    const parentName = `f${learner.username}`;
    const password = `pw-${learner.pin}-${learner.pin}`;
    const childName = `c${learner.username}`;
    const pin = learner.pin;

    // The parents' page sends here
    await page.goto('/?parent&signup=1&src=landing&c=parents');
    await expect(page.getByRole('heading', { name: 'הרשמה להורים' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'אין לכם Google? בחרו שם משתמש' }).click();
    await page.getByLabel(/שם משתמש/).fill(parentName);
    await page.getByLabel(/סיסמה/).fill(password);
    await page.getByRole('button', { name: 'פתיחת חשבון הורה' }).click();

    // A new parent goes straight to opening the child's account
    const form = page.getByRole('form', { name: 'פתיחת חשבון לילד או לילדה' });
    await expect(form).toBeVisible({ timeout: 20_000 });
    await form.getByLabel('השם של הילד או הילדה').fill('נועה');
    await form.getByLabel('כיתה').selectOption('grade-2');
    await form.getByLabel(/שם משתמש לכניסה/).fill(childName);
    await form.getByLabel(/קוד סודי לכניסה/).fill(pin);
    await form.getByRole('checkbox', { name: /ההורה או האפוטרופוס/ }).check();
    await page.screenshot({ path: test.info().outputPath('parent-add-child.png'), fullPage: true });
    await form.getByRole('button', { name: 'פתיחת החשבון' }).click();

    const handover = page.getByRole('region', { name: 'החשבון מוכן' });
    await expect(handover).toBeVisible({ timeout: 30_000 });
    await expect(handover).toContainText(childName);
    await expect(handover).toContainText(pin);
    // The child already shows in the parent's list
    await expect(page.getByRole('region', { name: 'הילדים שלי' })).toContainText('נועה');
    await page.screenshot({ path: test.info().outputPath('parent-handover.png'), fullPage: true });

    const parentUid = await findUid(parentName);
    const childUid = await findUid(childName);
    expect(parentUid).not.toBeNull();
    expect(childUid).not.toBeNull();
    expect(await readDocument(`parentLinks/${parentUid}_${childUid}`)).toMatchObject({ parentUid, childUid, childName: 'נועה' });
    expect(await readDocument(`learners/${childUid}`)).toMatchObject({ isOnboarded: true, name: 'נועה', schoolGradeId: 'grade-2' });
    expect(await readDocument(`signups/${childUid}`)).toMatchObject({ src: 'parent', campaign: 'parents' });
    // The parent is still a parent, never a learner
    expect(await readDocument(`learners/${parentUid}`)).toBeNull();

    // Start here: this phone becomes the child's, with the reminder ask and the greeting first
    await handover.getByRole('button', { name: 'מתחילים כאן, בטלפון הזה' }).click();
    const ask = page.getByRole('dialog', { name: /רוצה שאזכיר לך מחר/ });
    await expect(ask).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: test.info().outputPath('child-reminder-ask.png') });
    await ask.getByRole('button', { name: 'לא עכשיו' }).click();
    await expect(page.getByRole('button', { name: 'פתיחת תיבת המתנה' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/נועה/).first()).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('child-greeting.png') });

    // Reloading keeps the child in the learner app (not the parent area)
    await page.reload();
    await expect(page.getByRole('button', { name: 'פתיחת תיבת המתנה' })).toBeVisible({ timeout: 30_000 });
  });

  test('an older parent (no agreement on the marker) agrees once while opening the child account', async ({ page, learner }) => {
    const parentName = `g${learner.username}`;
    const password = `pw-${learner.pin}-${learner.pin}`;
    await page.goto('/?parent&signup=1');
    await expect(page.getByRole('heading', { name: 'הרשמה להורים' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'אין לכם Google? בחרו שם משתמש' }).click();
    await page.getByLabel(/שם משתמש/).fill(parentName);
    await page.getByLabel(/סיסמה/).fill(password);
    await page.getByRole('button', { name: 'פתיחת חשבון הורה' }).click();
    const form = page.getByRole('form', { name: 'פתיחת חשבון לילד או לילדה' });
    await expect(form).toBeVisible({ timeout: 20_000 });

    // Make it an older marker: the agreement fields removed by the server, then the page reloaded
    const parentUid = await findUid(parentName);
    await writeDocument(`parents/${parentUid}`, { createdAt: new Date().toISOString() });
    await page.reload();
    await expect(form.getByRole('checkbox', { name: /תנאי השימוש/ })).toBeVisible({ timeout: 20_000 });

    await form.getByLabel('השם של הילד או הילדה').fill('יואב');
    await form.getByRole('radio', { name: 'בן' }).check();
    await form.getByLabel(/שם משתמש לכניסה/).fill(`h${learner.username}`);
    await form.getByLabel(/קוד סודי לכניסה/).fill(learner.pin);
    await form.getByRole('checkbox', { name: /ההורה או האפוטרופוס/ }).check();
    await expect(form.getByRole('button', { name: 'פתיחת החשבון' })).toBeDisabled();
    await form.getByRole('checkbox', { name: /תנאי השימוש/ }).check();
    await form.getByRole('button', { name: 'פתיחת החשבון' }).click();

    await expect(page.getByRole('region', { name: 'החשבון מוכן' })).toBeVisible({ timeout: 30_000 });
    expect(await readDocument(`parents/${parentUid}`)).toMatchObject({ acceptedAt: expect.any(String), termsVersion: expect.any(String) });
  });
});
