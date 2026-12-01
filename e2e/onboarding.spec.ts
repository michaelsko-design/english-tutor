import { findUid, readDocument } from './support/emulator';
import { answerStep, MAX_ROUNDS, missionDialog, NEXT_STEP } from './support/mission';
import { expect, test } from './support/test';
import {
  completeOnboarding,
  exitMissionButton,
  expectDashboard,
  GRADE_LABELS,
  register,
} from './support/app';

test.describe('onboarding, grade 3 and up', () => {
  test('a new grade 4 learner starts on their first mission, and leaving it goes home', async ({ page, learner }) => {
    await register(page, learner, '/', { name: 'נועה', age: 9 });
    await completeOnboarding(page, { name: 'נועה', age: 9 });

    await page.getByRole('button', { name: 'פתיחת תיבת המתנה' }).click();
    await page.getByRole('button', { name: /משימה ראשונה/ }).click();

    // The mission opened by itself (no tour yet)
    await expect(exitMissionButton(page)).toBeVisible({ timeout: 20_000 });
    await exitMissionButton(page).click();

    // Left unfinished: no first win, no tour: straight to the home screen
    await expect(page.getByRole('heading', { name: /כל הכבוד/ })).toHaveCount(0);
    await expectDashboard(page);
  });

  test('a new 3rd grader starts on grade 1 at the explorer tier, keeping grade 3 as the school grade', async ({
    page,
    learner,
  }) => {
    await register(page, learner, '/', { name: 'נועה', age: 8 });
    await completeOnboarding(page, { name: 'נועה', age: 8 });

    // English starts in 3rd grade: the chest leads to the grade-1 letters mission, not a grade-3 mission
    await page.getByRole('button', { name: 'פתיחת תיבת המתנה' }).click();
    await page.getByRole('button', { name: /נלמד אותיות/ }).click();
    await expect(missionDialog(page).getByRole('button', { name: /יאללה לתרגול/ })).toBeVisible({ timeout: 20_000 });

    const uid = await findUid(learner.username);
    await expect
      .poll(async () => readDocument(`learners/${uid}`))
      .toMatchObject({ gradeId: 'grade-1', schoolGradeId: 'grade-3', preferredTier: 'explorer' });
  });
});

test.describe('onboarding', () => {
  test('a new learner says who they are on the sign-in screen, and it is saved to the cloud', async ({ page, learner }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 60_000 });
    const gate = page.getByRole('dialog', { name: 'התחברות' });
    await gate.getByRole('button', { name: /חדש\/ה כאן/ }).click();

    // Under 13: the form waits for the name, then for a parent's consent
    await gate.getByRole('button', { name: 'המשך' }).click();
    await expect(gate.getByText(/כתבו את השם/)).toBeVisible();
    await gate.getByLabel('איך קוראים לך?').fill('עידו');
    await gate.getByRole('button', { name: /בן/ }).click();
    await gate.getByRole('button', { name: GRADE_LABELS[0] }).click();
    await gate.getByRole('button', { name: 'המשך' }).click();
    await expect(gate.getByText(/צריך שהורה יאשר/)).toBeVisible();
    await gate.getByRole('checkbox', { name: /קראתי ואני מסכים/ }).check();
    await gate.getByRole('button', { name: 'המשך' }).click();

    // A username made from the name is offered; the learner picks the secret code
    await expect(gate.getByLabel(/שם משתמש/)).toHaveValue(/^[a-z]+\d{2}$/);
    await gate.getByLabel(/שם משתמש/).fill(learner.username);
    await gate.getByLabel(/^(בחר )?קוד סודי/).fill(learner.pin);
    await gate.getByRole('button', { name: /יצירת חשבון/ }).click();

    // No first-run form: the first launch speaks to a boy, then the home screen shows his grade
    await expect(page.getByText(/ברוך הבא/)).toBeVisible({ timeout: 20_000 });

    // Grade 1: the chest, then the letters mission by itself: the letter cards (one card, no idea card),
    // then three real questions; finishing them is the first win and starts the streak
    await page.getByRole('button', { name: 'פתיחת תיבת המתנה' }).click();
    await page.getByRole('button', { name: /נלמד אותיות/ }).click();
    const mission = missionDialog(page);
    await expect(mission.getByRole('img', { name: 'כרטיס 1 מתוך 1' })).toBeVisible({ timeout: 20_000 });
    await mission.getByRole('button', { name: /יאללה לתרגול/ }).click();
    let stepsPlayed = 0;
    for (let isLastStep = false; !isLastStep && stepsPlayed < MAX_ROUNDS; stepsPlayed++) {
      await answerStep(page, mission);
      const next = page.getByRole('button', { name: NEXT_STEP });
      isLastStep = /סיום משימה/.test((await next.textContent()) ?? '');
      await next.click();
    }
    expect(stepsPlayed).toBe(3);
    await page.getByRole('button', { name: /איסוף פרסים/ }).click();
    // The first win: a celebration with the first streak day and, on the same screen, the reminder ask
    // (where the browser can; headless Chromium cannot, so a plain "go on" shows instead)
    await expect(page.getByRole('heading', { name: /כל הכבוד/ })).toBeVisible();
    await expect(page.getByText(/יום 1 ברצף/)).toBeVisible();
    await page.getByRole('button', { name: /^(ממשיכים|לא עכשיו)$/ }).click();
    // Then "show your parents": a message with a new parent link, ready to send (or skip)
    await expect(page.getByRole('heading', { name: /שלחו להורים/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'העתקת ההודעה' })).toBeVisible();
    // The way on is the next mission: its intro opens on the home screen
    await page.getByRole('button', { name: /למשימה הבאה/ }).click();
    await expect(missionDialog(page).getByRole('button', { name: /יאללה, בואי? נתחיל/ })).toBeVisible({ timeout: 20_000 });
    await exitMissionButton(page).click();
    await expectDashboard(page);
    // Back home after the first mission: a one-time pointer at Play (onboarding audit step 7)
    await expect(page.getByRole('status').filter({ hasText: 'לוחצים כאן ומשחקים!' })).toBeVisible();
    // The grade label sits in the map peek, which wide screens hide; the map itself is always there
    await expect(page.locator('#mission-map')).toBeVisible();

    const uid = await findUid(learner.username);
    await expect
      .poll(async () => readDocument(`learners/${uid}`))
      .toMatchObject({
        isOnboarded: true,
        name: 'עידו',
        gender: 'boy',
        age: 6,
        gradeId: 'grade-1',
        preferredTier: 'explorer',
        themeId: 'cozy-studio',
        isShabbatObserver: false,
        hasSeenWelcomeGiftModal: true,
        stats: { streakDays: 1 },
      });
  });
});
