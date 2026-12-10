import type { Page } from '@playwright/test';
import { createGoogleAccount, readDocument, type GoogleTestAccount } from './support/emulator';
import { signInPageAsGoogleAccount } from './support/parent';
import { expect, test } from './support/test';

const CLOUD_TIMEOUT_MS = 20_000;
const QUESTION = 'של מי חשבון ה-Google הזה?';

/**
 * Opens the app signed in as a new Google account. The sign-in is saved only once the sign-in screen
 * is up: saved during the first load, Firebase's own start-up can overwrite it.
 */
async function openSignedInAsGoogle(page: Page): Promise<GoogleTestAccount> {
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'התחברות' })).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  const account = await createGoogleAccount();
  await signInPageAsGoogleAccount(page, account);
  return account;
}

/**
 * A Google account with no learner profile that signs in to the learner app is asked whose account
 * it is before anything is saved: a parent's Gmail goes to the parent area instead of becoming a
 * learner (which would lock it out of the parent area).
 */
test.describe('whose Google account', () => {
  test("a parent's Gmail goes to the parent area and never becomes a learner", async ({ page }) => {
    const account = await openSignedInAsGoogle(page);

    await expect(page.getByRole('heading', { name: QUESTION })).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
    await expect(page.getByText(account.email)).toBeVisible();
    expect(await readDocument(`learners/${account.uid}`)).toBeNull();

    await page.getByRole('link', { name: /של הורה/ }).click();

    await expect(page.getByRole('heading', { name: 'אזור הורים' })).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
    await expect.poll(() => readDocument(`parents/${account.uid}`), { timeout: CLOUD_TIMEOUT_MS }).not.toBeNull();
    expect(await readDocument(`learners/${account.uid}`)).toBeNull();
  });

  test("a learner's own Gmail goes on to the first-run questions", async ({ page }) => {
    const account = await openSignedInAsGoogle(page);

    await page.getByRole('button', { name: /שלי, אני הלומד\/ת/ }).click({ timeout: CLOUD_TIMEOUT_MS });

    await expect(page.getByLabel('איך קוראים לך?')).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
    await expect.poll(() => readDocument(`learners/${account.uid}`), { timeout: CLOUD_TIMEOUT_MS }).not.toBeNull();
    expect(await readDocument(`parents/${account.uid}`)).toBeNull();

    // Next time on this device it goes straight in, without the question
    await page.reload();
    await expect(page.getByLabel('איך קוראים לך?')).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
    await expect(page.getByRole('heading', { name: QUESTION })).toHaveCount(0);
  });
});
