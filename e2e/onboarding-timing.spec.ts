import { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { expectDashboard, GRADE_LABELS } from './support/app';
import { answerStep, buildSentence, MAX_ROUNDS, missionDialog, NEXT_STEP, skipVoiceButton } from './support/mission';

/**
 * Onboarding timing (opt-in): a new learner from the link to the home screen after their first
 * mission, on a phone, with animations on. Each screen is logged with the seconds since the link
 * opened, the taps so far and the typed fields so far. The robot answers instantly, so the time is
 * only the app's own waits and animations; a child's reading time comes on top. Read-aloud is
 * blocked in e2e, so audio time is not counted either.
 *
 * Run: ONBOARDING_TIMING=1 npx firebase emulators:exec --only auth,firestore --project demo-english-vibe
 *      "npx playwright test e2e/onboarding-timing.spec.ts --project=mobile"
 */
test.skip(!process.env.ONBOARDING_TIMING, 'opt-in: set ONBOARDING_TIMING=1');
test.use({ reducedMotion: 'no-preference' });

const CLOUD_TIMEOUT_MS = 20_000;
const DEFAULT_GRADE_INDEX = 3;

interface Mark {
  screen: string;
  seconds: number;
  taps: number;
  typed: number;
}

class Tracker {
  private readonly startedAt = Date.now();
  private typed = 0;
  readonly marks: Mark[] = [];

  constructor(private readonly page: Page) {}

  type(): void {
    this.typed += 1;
  }

  async mark(screen: string): Promise<void> {
    const taps = await this.page.evaluate(() => (window as unknown as { __taps?: number }).__taps ?? 0);
    const seconds = Math.round((Date.now() - this.startedAt) / 100) / 10;
    this.marks.push({ screen, seconds, taps, typed: this.typed });
  }

  async markOnce(screen: string): Promise<void> {
    if (!this.marks.some((mark) => mark.screen === screen)) await this.mark(screen);
  }
}

async function countTaps(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.addEventListener(
      'click',
      () => {
        const counted = window as unknown as { __taps?: number };
        counted.__taps = (counted.__taps ?? 0) + 1;
      },
      true
    );
  });
}

async function walkMiniLesson(mission: Locator, track: Tracker, label: string): Promise<void> {
  const practice = mission.getByRole('button', { name: /יאללה לתרגול/ });
  const next = mission.getByRole('button', { name: /^הבא/ });
  const firstStep = mission.getByRole('button', { name: NEXT_STEP }).or(skipVoiceButton(mission));
  await expect(practice.or(next).or(mission.locator('button[dir="auto"]').first())).toBeVisible({
    timeout: CLOUD_TIMEOUT_MS,
  });
  if (!(await practice.or(next).first().isVisible())) return;
  await track.mark(label);
  for (let card = 0; card < MAX_ROUNDS && !(await practice.isVisible()); card++) await next.click();
  await practice.click();
  await expect(firstStep.or(mission.locator('button[dir="auto"]').first())).toBeVisible();
}

async function playSteps(page: Page, mission: Locator, track: Tracker): Promise<void> {
  const check = mission.getByRole('button', { name: /בדיקת משפט/ });
  const doneReading = mission.getByRole('button', { name: /קראתי, לשאלה/ });
  const collect = page.getByRole('button', { name: /איסוף פרסים/ });
  await track.markOnce('first question on screen');
  for (let round = 1; round <= MAX_ROUNDS && !(await collect.isVisible()); round++) {
    if (await skipVoiceButton(mission).isVisible()) await track.mark(`step ${round}: voice step (mic)`);
    if (await check.isVisible()) {
      await buildSentence(mission);
      await check.click();
    } else {
      if (await doneReading.isVisible()) await doneReading.click();
      await answerStep(page, mission);
    }
    await track.markOnce('first answer done');
    await page.getByRole('button', { name: NEXT_STEP }).click();
  }
  await expect(collect).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  await track.mark('victory: collect button shown');
  await collect.click();
}

async function passFirstWin(page: Page, track: Tracker): Promise<void> {
  await expect(page.getByRole('heading', { name: /כל הכבוד/ })).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  await track.mark('first-win celebration');
  await page.getByRole('button', { name: /^(ממשיכים|לא עכשיו)$/ }).click();
  const reminder = page.getByRole('heading', { name: /שאזכיר/ });
  const showOff = page.getByRole('heading', { name: /שלחו להורים/ });
  await expect(reminder.or(showOff)).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  if (await reminder.isVisible()) {
    await track.mark('reminder ask');
    await page.getByRole('button', { name: /לא עכשיו/ }).click();
  }
  await expect(showOff).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  await track.mark('show-off to parents');
  await expect(page.getByRole('button', { name: 'העתקת ההודעה' })).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  await track.mark('show-off message ready');
  await page.getByRole('button', { name: 'אולי אחר כך' }).click();
}

/** Opens the app on the sign-in gate; the dev server's first compile can time out, so it retries once. */
async function openGate(page: Page): Promise<void> {
  const options = { waitUntil: 'domcontentloaded', timeout: 60_000 } as const;
  try {
    await page.goto('/', options);
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes('Timeout')) throw error;
    await page.goto('/', options);
  }
  await expect(page.getByRole('dialog', { name: 'התחברות' })).toBeVisible({ timeout: 60_000 });
}

async function signUp(page: Page, track: Tracker, username: string, pin: string, gradeIndex: number): Promise<void> {
  const gate = page.getByRole('dialog', { name: 'התחברות' });
  await track.mark('sign-in gate');
  await gate.getByRole('button', { name: /חדש\/ה כאן/ }).click();
  await track.mark('who-is-learning form');
  await gate.getByLabel('איך קוראים לך?').fill('נועה');
  track.type();
  if (gradeIndex !== DEFAULT_GRADE_INDEX) await gate.getByRole('button', { name: GRADE_LABELS[gradeIndex] }).click();
  await gate.getByRole('checkbox', { name: /קראתי ואני מסכים/ }).check();
  await gate.getByRole('button', { name: 'המשך' }).click();
  const usernameField = gate.getByLabel(/שם משתמש/);
  await expect(usernameField).toBeVisible();
  await track.mark('username + PIN form');
  // The username comes prefilled (not counted as typing); the test sets its own to stay unique
  await expect(usernameField).not.toHaveValue('');
  await usernameField.fill(username);
  await gate.getByLabel(/^(בחר )?קוד סודי/).fill(pin);
  track.type();
  await gate.getByRole('button', { name: /יצירת חשבון/ }).click();
}

async function openChest(page: Page, track: Tracker): Promise<string> {
  const chest = page.getByRole('button', { name: 'פתיחת תיבת המתנה' });
  await expect(chest).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  await track.mark('welcome chest');
  await chest.click();
  const next = page.getByRole('button', { name: /נלמד אותיות|משימה ראשונה/ });
  await expect(next).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
  await track.mark('gift card (+50 diamonds)');
  const label = (await next.textContent()) ?? '';
  await next.click();
  return label;
}

function report(title: string, marks: Mark[]): void {
  const lines = marks.map((mark) => `${String(mark.seconds).padStart(6)}s  taps ${String(mark.taps).padStart(3)}  typed ${mark.typed}  ${mark.screen}`);
  // The report is the point of this opt-in spec
  process.stdout.write(`\n=== ${title} ===\n${lines.join('\n')}\n`);
  test.info().annotations.push({ type: 'timing', description: JSON.stringify(marks) });
}

const PATHS = [
  { title: 'grade 1 (school grade 1)', gradeIndex: 0 },
  { title: 'grade 3 (school grade 3)', gradeIndex: 2 },
  { title: 'grade 5 (school grade 5)', gradeIndex: 4 },
];

for (const path of PATHS) {
  test(`timed onboarding: ${path.title}`, async ({ page, learner }) => {
    test.setTimeout(240_000);
    await countTaps(page);
    await openGate(page);
    // The clock starts on the sign-in gate: page load on the dev server says nothing about production
    const track = new Tracker(page);
    await signUp(page, track, learner.username, learner.pin, path.gradeIndex);
    const label = await openChest(page, track);

    if (/אותיות/.test(label)) {
      const lesson = page.getByRole('dialog', { name: 'השיעור הראשון' });
      await expect(lesson).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
      await track.mark('first letters lesson (read only)');
      await lesson.getByRole('button', { name: 'הבא' }).click();
      await lesson.getByRole('button', { name: /סיימנו/ }).click();
      await passFirstWin(page, track);
      await expectDashboard(page);
      await track.mark('home (no mission played yet)');
      await page.getByRole('button', { name: /בואי נשחק!/ }).first().click();
      const mission = missionDialog(page);
      await mission.getByRole('button', { name: /יאללה, בואי נתחיל/ }).click();
      await track.mark('mission intro passed');
      await walkMiniLesson(mission, track, 'mini-lesson (same letters again)');
      await playSteps(page, mission, track);
      await expectDashboard(page);
      await track.mark('home after the first mission');
    } else {
      const mission = missionDialog(page);
      await expect(mission).toBeVisible({ timeout: CLOUD_TIMEOUT_MS });
      await track.mark('first mission opened by itself');
      await walkMiniLesson(mission, track, 'mini-lesson');
      await playSteps(page, mission, track);
      await passFirstWin(page, track);
      await expectDashboard(page);
      await track.mark('home after the first mission');
    }

    report(path.title, track.marks);
  });
}
