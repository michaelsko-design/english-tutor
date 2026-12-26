/**
 * V5 + P6: a demo grade-8 learner plans for an exam six days away, practises the first day, and (five days later, by the
 * page's clock) passes the mock exam and gets the "Exam Ready" certificate. The full plan is a Pro feature, so his plan is a Pro one.
 */
import type { Locator, Page } from '@playwright/test';
import { expectDashboard, startAsNewLearner } from '../../../e2e/support/app';
import { findUid, readDocument } from '../../../e2e/support/emulator';
import { expect, test } from '../../../e2e/support/test';
import { GRADE_8_EXAM_BANK } from '../../../src/data/curriculum/examBank/grade8';
import { addDays, toLocalDateStr } from '../../../src/data/examPrep';
import type { ExamPrepPlan } from '../../../src/types/learner';
import { boxOf, seedLearner, ShotFolder } from './support';

const DAYS_AHEAD = 6;
/** Practice scores of a learner who gets better */
const SCORES = [75, 88, 88, 100, 100];
/** Each question's options: a word can be right in one question and wrong in another */
const ITEMS: { question: string; correct: string; wrong: string[] }[] = [];
for (const unit of Object.values(GRADE_8_EXAM_BANK)) {
  unit.vocabulary.forEach((item) => ITEMS.push({ question: item.clozeEn, correct: item.answer, wrong: item.wrong }));
  unit.grammar.forEach((item) => ITEMS.push({ question: item.questionEn, correct: item.correct, wrong: item.wrong }));
  unit.passages.forEach((passage) => passage.questions.forEach((item) => ITEMS.push({ question: item.questionEn, correct: item.correct, wrong: item.wrong })));
}
/** Dates in Israeli order in the date field */
test.use({ launchOptions: { args: ['--lang=he'] } });
const log = (text: string): void => console.log(`[${new Date().toISOString().slice(14, 19)}] ${text}`);
const nextButton = (page: Page): Locator => page.getByRole('button', { name: /לשאלה הבאה|לתוצאות/ });

/** Answers the question on screen; its right option comes from the grade's question bank */
async function answer(page: Page, session: Locator, isRight: boolean): Promise<{ x: number; y: number; width: number; height: number }> {
  const options = session.locator('button[dir="auto"]');
  await expect(options.first()).toBeVisible();
  const texts = (await options.allInnerTexts()).map((text) => text.trim());
  const plain = (text: string): string => text.replace(/[^A-Za-z0-9]/g, '');
  const shown = plain(await session.innerText());
  const item = ITEMS.find(({ question, correct, wrong }) => question.split('____').every((part) => shown.includes(plain(part))) && texts.every((text) => text === correct || wrong.includes(text)) && texts.includes(correct));
  const right = item ? texts.indexOf(item.correct) : -1;
  if (right < 0) throw new Error(`no known answer: ${texts.join(' | ')}`);
  const pick = options.nth(isRight ? right : (right + 1) % texts.length);
  const box = await boxOf(pick);
  await pick.click();
  await expect(nextButton(page)).toBeVisible();
  return box;
}

test('exam plan, a practice day, the mock exam and the certificate', async ({ page, learner }) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(12_000);
  const shots = new ShotFolder('exam');
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'איתי', age: 13 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('the learner has no account');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);
  const today = toLocalDateStr(new Date());
  const examDate = addDays(today, DAYS_AHEAD);
  await seedLearner(uid, {
    gender: 'boy', gradeId: 'grade-8', schoolGradeId: 'grade-8', preferredTier: 'challenger', isShabbatObserver: true,
    'stats.streakDays': 2, 'stats.streakLastDateStr': addDays(today, -1), 'stats.totalActiveDays': 2,
  });
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await expectDashboard(page);

  log('setup');
  await page.getByRole('button', { name: /^הכנה למבחן/ }).click();
  const card = page.getByRole('region', { name: 'הכנה למבחן' });
  await card.scrollIntoViewIfNeeded();
  await shots.take(page, 'home', 1500);
  shots.meta.homeButtonBox = await boxOf(card.getByRole('button'));
  await card.getByRole('button').click();
  const setup = page.getByRole('dialog', { name: 'הכנה למבחן' });
  await shots.take(page, 'setup-0', 900);
  const date = setup.locator('#exam-date');
  shots.meta.dateBox = await boxOf(date);
  await date.fill(examDate);
  await shots.take(page, 'setup-1', 400);
  for (const unit of [/יחידה 1:/, /יחידה 2:/]) await setup.getByRole('button', { name: unit }).click();
  await shots.take(page, 'setup-2', 400);
  await setup.getByRole('button', { name: /בניית משפטים/, pressed: true }).click();
  const build = setup.getByRole('button', { name: /בניית התוכנית שלי/ });
  await build.scrollIntoViewIfNeeded();
  await shots.take(page, 'setup-3', 400);
  shots.meta.buildBox = await boxOf(build);
  await build.click();

  log('plan');
  await expect.poll(async () => Boolean((await readDocument(`learners/${uid}`))?.examPrep), { timeout: 20_000 }).toBe(true);
  await seedLearner(uid, { 'examPrep.madeWithPro': true });
  await page.reload({ waitUntil: 'load' });
  await expectDashboard(page);
  const openPlan = page.getByRole('button', { name: 'לתוכנית המלאה' });
  if (!(await openPlan.isVisible())) await page.getByRole('button', { name: /^הכנה למבחן/ }).click();
  await openPlan.click();
  const plan = page.getByRole('dialog', { name: 'תוכנית ההכנה למבחן' });
  await shots.take(page, 'plan-0', 900);
  shots.meta.planText = await plan.innerText();
  const startDay = plan.getByRole('button', { name: /^(התחילי|התחל)$/ }).first();
  shots.meta.startDayBox = await boxOf(startDay);
  await startDay.click();

  log('practice');
  const practice = page.getByRole('dialog', { name: 'תרגול למבחן' });
  const questions = [];
  for (let i = 0; i < 3; i += 1) {
    await shots.take(page, `day-${i}-0`, 700);
    const tap = await answer(page, practice, true);
    await shots.take(page, `day-${i}-ok`, 500);
    questions.push({ tap });
    await nextButton(page).click();
  }
  shots.meta.questions = questions;
  shots.save();

  log('five days later');
  const saved = (await readDocument(`learners/${uid}`))?.examPrep as unknown as ExamPrepPlan;
  const days = saved.days.map((day, i) => (day.kind === 'mock' ? day : { ...day, completedAt: `${day.dateStr}T15:20:00.000Z`, scorePercent: SCORES[i] ?? 100 }));
  await seedLearner(uid, {
    'examPrep.days': JSON.parse(JSON.stringify(days)), 'stats.streakDays': DAYS_AHEAD - 1,
    'stats.streakLastDateStr': addDays(today, DAYS_AHEAD - 2),
  });
  await page.clock.setFixedTime(new Date(Date.now() + (DAYS_AHEAD - 1) * 86_400_000));
  await page.reload({ waitUntil: 'load' });
  await expectDashboard(page);
  if (!(await openPlan.isVisible())) await page.getByRole('button', { name: /^הכנה למבחן/ }).click();
  await openPlan.click();
  await shots.take(page, 'plan-done', 900);
  shots.meta.planDoneText = await plan.innerText();
  const startMock = plan.locator('li').last().getByRole('button');
  await startMock.scrollIntoViewIfNeeded();
  await shots.take(page, 'plan-done-end', 400);
  shots.meta.startMockBox = await boxOf(startMock);
  await startMock.click();

  log('mock exam');
  const mock = page.getByRole('dialog', { name: 'סימולציית מבחן' });
  const count = Number((await mock.getByText(/^1\/\d+$/).textContent())?.split('/')[1]);
  const mockTaps = [];
  for (let i = 0; i < count; i += 1) {
    await expect(mock.getByText(`${i + 1}/${count}`)).toBeVisible();
    if (i < 3) await shots.take(page, `mock-${i}-0`, 600);
    mockTaps.push(await answer(page, mock, i !== 5));
    if (i < 3) await shots.take(page, `mock-${i}-ok`, 400);
    await nextButton(page).click();
  }
  shots.meta.mockTaps = mockTaps;
  await shots.take(page, 'result', 3500);
  const result = page.getByRole('dialog', { name: 'תוצאות' });
  shots.meta.resultText = await result.innerText();
  const toCertificate = result.getByRole('button', { name: /לתעודה שלי/ });
  await toCertificate.scrollIntoViewIfNeeded();
  await shots.take(page, 'result-end', 400);
  shots.meta.toCertificateBox = await boxOf(toCertificate);
  await toCertificate.click();
  await shots.take(page, 'certificate', 2500);
  shots.meta.certificateText = await page.getByRole('dialog').last().innerText();
  shots.save();
});
