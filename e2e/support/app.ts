import { expect, Locator, Page } from '@playwright/test';
import { readDocument, TestLearner } from './emulator';
import { RELEASED_CONTENT_PACKS } from '../../src/data/curriculum/packs/registry';

/** How long a cloud round trip (sign-in, the first profile load) may take */
const CLOUD_TIMEOUT_MS = 20_000;

export interface OnboardingChoices {
  name: string;
  /** The age picks the grade (6 → grade 1, 9 → grade 4) */
  age: number;
}

/** The chip labels of the onboarding form, grade 1 to 12 */
export const GRADE_LABELS = [
  'כיתה א׳', 'כיתה ב׳', 'כיתה ג׳', 'כיתה ד׳', 'כיתה ה׳', 'כיתה ו׳',
  'כיתה ז׳', 'כיתה ח׳', 'כיתה ט׳', 'כיתה י׳', 'כיתה י״א', 'כיתה י״ב',
];
const FIRST_GRADE_AGE = 6;
export const ONBOARDING_SUBMIT = /יאללה/;

const NAVIGATION_TIMEOUT_MS = 60_000;

/** Opens a page; the first load can time out while the dev server compiles under load, so it retries once. */
async function openPage(page: Page, url: string): Promise<void> {
  const options = { waitUntil: 'domcontentloaded', timeout: NAVIGATION_TIMEOUT_MS } as const;
  try {
    await page.goto(url, options);
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes('Timeout')) throw error;
    await page.goto(url, options);
  }
}

/** Under this age a parent ticks the consent box (src/data/friends.ts PARENT_APPROVAL_AGE) */
const PARENT_AGREES_UNDER_AGE = 13;

const DEFAULT_CHOICES: OnboardingChoices = { name: 'נועה', age: 9 };

/** The grade chip's accessible name for a learner of this age (age = grade + 5) */
const gradeLabelForAge = (age: number): string => GRADE_LABELS[age - FIRST_GRADE_AGE];

/** A new learner says who they are on the sign-in screen, before the account exists. */
async function fillWhoAreYou(gate: Locator, choices: OnboardingChoices): Promise<void> {
  await gate.getByLabel('איך קוראים לך?').fill(choices.name);
  // Nothing is picked at first: the learner taps a gender and a grade
  await gate.getByRole('button', { name: /בת/ }).click();
  await gate.getByRole('button', { name: gradeLabelForAge(choices.age) }).click();
  // Under 13 the box is a parent's, and a line above it says to call one (onboarding audit step 8)
  if (choices.age < PARENT_AGREES_UNDER_AGE) await expect(gate.getByText('קוראים להורה')).toBeVisible();
  // Every learner ticks the terms-and-privacy box: a parent under 13, the learner from 13
  const consent = gate.getByRole('checkbox', { name: /קראתי ואני מסכים/ });
  await consent.check();
  await gate.getByRole('button', { name: 'המשך' }).click();
}

async function submitAuthForm(
  page: Page,
  learner: TestLearner,
  mode: 'login' | 'register',
  choices: OnboardingChoices = DEFAULT_CHOICES
) {
  const gate = page.getByRole('dialog', { name: 'התחברות' });
  // The gate opens on the sign-in form; a new learner taps "חדש/ה כאן?" under it
  if (mode === 'register') {
    await gate.getByRole('button', { name: /חדש\/ה כאן/ }).click();
    await fillWhoAreYou(gate, choices);
  }
  await gate.getByLabel(/שם משתמש/).fill(learner.username);
  await gate.getByLabel(/^(בחר )?קוד סודי/).fill(learner.pin);
  await gate.getByRole('button', { name: mode === 'register' ? /יצירת חשבון/ : /^כניסה$/ }).click();
}

/**
 * Opens a new account from the sign-in gate (`url` is where the page starts, e.g. an invite link).
 * The learner answers "who are you" there, so the first-run form is skipped.
 */
export async function register(
  page: Page,
  learner: TestLearner,
  url = '/',
  choices: OnboardingChoices = DEFAULT_CHOICES
): Promise<void> {
  await openPage(page, url);
  await submitAuthForm(page, learner, 'register', choices);
}

/** Signs an existing account in from the sign-in gate. */
export async function signIn(page: Page, learner: TestLearner, url = '/'): Promise<void> {
  await openPage(page, url);
  await submitAuthForm(page, learner, 'login');
}

/**
 * Gets past the first-run profile: nothing to do when the learner already answered on the sign-in
 * screen (the welcome chest is up); otherwise (a guest or Google account) fills the first-run form.
 */
export async function completeOnboarding(page: Page, choices: OnboardingChoices): Promise<void> {
  const nameInput = page.getByLabel('איך קוראים לך?');
  const welcomeChest = page.getByRole('button', { name: 'פתיחת תיבת המתנה' });
  await expect(nameInput.or(welcomeChest)).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  if (await welcomeChest.isVisible()) return;
  await nameInput.fill(choices.name);
  await page.getByRole('button', { name: /בת/ }).click();
  // The form asks for the grade (age = grade + 5); the chip's accessible name is the full grade label
  await page.getByRole('button', { name: gradeLabelForAge(choices.age) }).click();
  // Every learner ticks the terms-and-privacy box: a parent under 13, the learner from 13
  const consent = page.getByRole('checkbox', { name: /קראתי ואני מסכים/ });
  await consent.check();
  await page.getByRole('button', { name: ONBOARDING_SUBMIT }).click();
}

/** The exit button of a mission that opened by itself (every new learner starts on their first mission). */
export const exitMissionButton = (page: Page): Locator => page.getByRole('button', { name: 'יציאה מהמשימה' });

/** The welcome chest, then the first lesson or first mission (left early): a learner on the home screen. */
export async function skipFirstLaunch(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'פתיחת תיבת המתנה' }).click();
  // The chest's last button says what comes next: the first mission (grades 1–3: "נלמד אותיות"), or home
  const next = page.getByRole('button', { name: /בואי נתחיל|בוא נתחיל|נלמד אותיות|משימה ראשונה/ });
  const label = (await next.textContent()) ?? '';
  await next.click();
  // Wait for the mission the label promised: the home screen is already behind it while it loads
  if (/אותיות|משימה ראשונה/.test(label)) await exitMissionButton(page).click();
  await expectDashboard(page);
}

/** Register, onboard and skip the first-launch steps: a learner on the home screen. */
export async function startAsNewLearner(page: Page, learner: TestLearner, choices: OnboardingChoices): Promise<void> {
  await register(page, learner, '/', choices);
  await completeOnboarding(page, choices);
  await skipFirstLaunch(page);
}

/** The first-use tips of the home slot (src/data/homeTips.ts `HomeTipId`) */
const HOME_TIP_IDS = ['stars', 'streak'] as const;

/**
 * The home screen shows one optional card per visit, by priority (src/data/homeCards.ts). News of a
 * released pack, the placement offer and the first-use tips come before the optional asks (the parent invite, the
 * reminder), so a test of an ask marks them seen on this device, the way closing them would, and
 * opens the app again.
 */
export async function makeRoomForHomeAsks(page: Page, uid: string): Promise<void> {
  // Reloading before the onboarded profile reached the cloud would open the first-run form again
  await expect
    .poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: CLOUD_TIMEOUT_MS })
    .toBe(true);
  const packIds = RELEASED_CONTENT_PACKS.map((pack) => pack.id);
  await page.evaluate(
    ({ learnerUid, tipIds, seenPacks }) => {
      window.localStorage.setItem('english_tutor_seen_packs_v1', JSON.stringify(seenPacks));
      // Offered for the last time (src/data/placementOffer.ts)
      window.localStorage.setItem(`english_tutor_placement_offer_${learnerUid}`, JSON.stringify({ count: 3, missionsAtLast: 0 }));
      tipIds.forEach((tipId) => window.localStorage.setItem(`english_tutor_home_tip_${tipId}_${learnerUid}`, '1'));
    },
    { learnerUid: uid, tipIds: [...HOME_TIP_IDS], seenPacks: packIds }
  );
  await page.reload();
  await expectDashboard(page);
}

/** The profile button: in the home HUD on wide screens, in the bottom bar on phones */
function profileButton(page: Page): Locator {
  return page.getByRole('button', { name: /^פרופיל( והגדרות)?$/ }).filter({ visible: true }).first();
}

export async function expectDashboard(page: Page): Promise<void> {
  await expect(profileButton(page)).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
}

/** Where a child goes from the first-win screen (src/components/home/FirstWinScreen.tsx `FirstWinExit`) */
export type FirstWinExit = 'home' | 'nextMission';

/** The first-win screen's "go on" button: only that screen has it (the victory screen also says "כל הכבוד") */
const firstWinGoOn = (page: Page): Locator => page.getByRole('button', { name: 'ממשיכים' });

/**
 * The first mission a learner ever finishes is followed by the first-win celebration, not the home
 * screen (DashboardView `onFirstEverWin`). Leaves it the way a child does: "ממשיכים", then on the
 * "show your parents" step (a signed-in learner's) "למסך הבית" or "למשימה הבאה", without sending
 * anything (sending pays one-time diamonds). Call it after the victory button was pressed.
 */
export async function leaveFirstWin(page: Page, exit: FirstWinExit = 'home'): Promise<void> {
  await firstWinGoOn(page).click({ timeout: CLOUD_TIMEOUT_MS });
  const showOff = page.getByRole('region', { name: 'לשתף את ההורים' });
  const way = exit === 'home' ? /^למסך הבית$/ : /^למשימה הבאה/;
  await showOff.getByRole('button', { name: way }).click();
}

/**
 * Like `leaveFirstWin`, for a victory that may or may not be the learner's first ever: leaves the
 * first-win screen when it shows, and otherwise just waits for the home screen.
 */
export async function leaveFirstWinIfShown(page: Page): Promise<void> {
  // The victory screen must be gone first: the home screen behind it already counts as visible
  await expect(page.getByRole('button', { name: /איסוף פרסים/ })).toBeHidden({ timeout: CLOUD_TIMEOUT_MS });
  const goOn = firstWinGoOn(page);
  await expect(goOn.or(profileButton(page))).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  if (await goOn.isVisible()) await leaveFirstWin(page, 'home');
}

/** The diamonds shown on the home HUD ("50 יהלומי פסטל. פתיחת החנות") */
export async function readHudDiamonds(page: Page): Promise<number> {
  const label = await page.getByRole('button', { name: /פתיחת החנות/ }).getAttribute('aria-label');
  const match = label?.match(/\d+/);
  if (!match) throw new Error(`no diamonds in "${label}"`);
  return Number(match[0]);
}

/** Opens the settings on the account tab (sign-out and account deletion). */
export async function openSettings(page: Page): Promise<void> {
  await profileButton(page).click();
  await page.getByRole('tab', { name: /חשבון/ }).click();
  await expect(page.getByRole('button', { name: 'התנתקות מהחשבון' })).toBeVisible();
}

export async function signOutFromSettings(page: Page): Promise<void> {
  await openSettings(page);
  await page.getByRole('button', { name: 'התנתקות מהחשבון' }).click();
  await expect(page.getByRole('dialog', { name: 'התחברות' })).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
}
