/**
 * V4 + P5: a demo grade-8 learner takes the level test, gets grade 7, and plays its first mission (free):
 * the Hebrew mini-lesson on the little -s, the mission's questions, and the map with what was done.
 */
import type { Page } from '@playwright/test';
import { expectDashboard, leaveFirstWinIfShown, startAsNewLearner } from '../../../e2e/support/app';
import { findUid, readDocument } from '../../../e2e/support/emulator';
import { answerOptions, buildSentence, MAX_ROUNDS, missionDialog, NEXT_STEP, skipVoiceButton } from '../../../e2e/support/mission';
import { expect, test } from '../../../e2e/support/test';
import { addDays, toLocalDateStr } from '../../../src/data/examPrep';
import { CURRICULUM_BY_GRADE } from '../../../src/test/curriculum';
import { boxOf, seedLearner, ShotFolder } from './support';

/** The level test's right answers, from the same mission data the app builds its questions from */
const RIGHT = new Map<string, Set<string>>();
const addRight = (question: string, answer: string): void => { RIGHT.set(question, (RIGHT.get(question) ?? new Set()).add(answer)); };
for (const pack of Object.values(CURRICULUM_BY_GRADE)) {
  for (const mission of pack.units.flatMap((unit) => unit.missions)) {
    if (!mission.drillSeed) continue;
    for (const word of mission.vocabulary) addRight(`What does "${word.wordEn}" mean?`, word.translationHe);
    addRight(mission.drillSeed.rule.questionEn, mission.drillSeed.rule.correct);
  }
}
/** Knows grade 7, not yet grade 8: right and wrong answers that settle on grade 7 */
const IS_KNOWN = [true, false, true, false, false, true, false, true, false, true];
const log = (text: string): void => console.log(`[${new Date().toISOString().slice(14, 19)}] ${text}`);

async function takeTest(page: Page, shots: ShotFolder): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'מבחן רמה' });
  await dialog.getByRole('button', { name: 'כן, אני יודע לקרוא', exact: true }).click();
  await shots.take(page, 'test-intro', 1200);
  const start = dialog.getByRole('button', { name: /נתחיל/ });
  shots.meta.testStartBox = await boxOf(start);
  await start.click();
  const questions = [];
  for (const [i, isKnown] of IS_KNOWN.entries()) {
    const question = (await dialog.getByRole('heading').innerText()).trim();
    const options = dialog.locator('button[dir="auto"]');
    const texts = (await options.allInnerTexts()).map((text) => text.trim());
    const right = texts.findIndex((text) => RIGHT.get(question)?.has(text));
    if (right < 0) throw new Error(`no known answer: ${question} | ${texts.join(' | ')}`);
    await shots.take(page, `test${i + 1}-0`, 350);
    // A question that is too hard gets the honest answer the test offers
    const pick = isKnown ? options.nth(right) : dialog.getByRole('button', { name: /לא יודע/ });
    const tap = await boxOf(pick);
    await pick.click();
    await shots.take(page, `test${i + 1}-ok`, 350);
    const next = dialog.getByRole('button', { name: /^הבא|לתוצאות/ });
    questions.push({ question, texts, right, isKnown, tap, nextBox: await boxOf(next) });
    await next.click();
  }
  shots.meta.questions = questions;
}

test('level test, then the first mission of the grade it finds', async ({ page, learner }) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(12_000);
  const shots = new ShotFolder('placement');
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'איתי', age: 13 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('the learner has no account');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);
  await seedLearner(uid, {
    gender: 'boy',
    'stats.streakDays': 2,
    'stats.streakLastDateStr': addDays(toLocalDateStr(new Date()), -1),
    'stats.totalActiveDays': 2,
  });
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await expectDashboard(page);
  await shots.take(page, 'home', 2500);

  log('level test');
  await page.getByRole('button', { name: 'מפה', exact: true }).filter({ visible: true }).first().click();
  const open = page.getByRole('button', { name: /איזו רמה מתאימה לי/ }).filter({ visible: true }).first();
  await open.scrollIntoViewIfNeeded();
  await shots.take(page, 'map-before', 1500);
  await open.click();
  await takeTest(page, shots);
  await shots.take(page, 'result', 1500);
  shots.meta.resultText = await page.getByRole('dialog').last().innerText();
  const accept = page.getByRole('button', { name: /עדכן לפי ההמלצה/ });
  await accept.scrollIntoViewIfNeeded();
  await shots.take(page, 'result-end', 400);
  shots.meta.acceptBox = await boxOf(accept);
  shots.save();
  await accept.click();
  await expectDashboard(page);
  await shots.take(page, 'map-grade7', 1500);

  log('mission');
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await expectDashboard(page);
  await shots.take(page, 'home-grade7', 2500);
  const play = page.getByRole('button', { name: 'בוא נשחק!' });
  shots.meta.playBox = await boxOf(play);
  await play.click();
  const mission = missionDialog(page);
  const begin = mission.getByRole('button', { name: /יאללה, בוא נתחיל/ });
  await expect(begin).toBeVisible();
  await shots.take(page, 'intro', 1200);
  await begin.click();
  await shots.take(page, 'lesson-idea', 1500);
  const nextCard = mission.getByRole('button', { name: /^הבא/ });
  await nextCard.click();
  await shots.take(page, 'lesson-examples', 900);
  await nextCard.click();
  await shots.take(page, 'lesson-try-0', 900);
  const rides = mission.locator('button').filter({ hasText: /^rides$/ }).first();
  shots.meta.ridesBox = await boxOf(rides);
  await rides.click();
  await shots.take(page, 'lesson-try-ok', 900);
  await mission.getByRole('button', { name: /תרגול|נתחיל|יאללה|בוא/ }).last().click();

  const steps = [];
  const next = page.getByRole('button', { name: NEXT_STEP });
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    log(`step ${round}`);
    await shots.take(page, `step${round}-0`, 900);
    const text = await mission.innerText();
    const toQuestion = mission.getByRole('button', { name: /קראתי, לשאלה/ });
    if (await toQuestion.isVisible()) { await toQuestion.click(); await shots.take(page, `step${round}-question`); }
    const taps = [];
    if (await skipVoiceButton(mission).isVisible()) await skipVoiceButton(mission).click();
    else if (await mission.getByLabel('בנק המילים').isVisible()) {
      await buildSentence(mission);
      const check = mission.getByRole('button', { name: /בדיק/ });
      if (await check.isVisible()) await check.click();
    } else {
      const options = answerOptions(mission);
      const tryAgain = page.getByRole('button', { name: /נס(י|ה) שוב/ });
      for (let i = 0; i < (await options.count()); i++) {
        taps.push(await boxOf(options.nth(i)));
        await options.nth(i).click();
        await expect(next.or(tryAgain)).toBeVisible();
        if (await next.isVisible()) break;
        await shots.take(page, `step${round}-wrong${i}`, 500);
        await tryAgain.click();
      }
    }
    await expect(next).toBeVisible();
    await shots.take(page, `step${round}-ok`);
    steps.push({ text, taps });
    shots.meta.steps = steps;
    shots.save();
    const isLast = /סיום/.test((await next.textContent()) ?? '');
    await next.click();
    if (isLast) break;
  }
  const collect = page.getByRole('button', { name: /איסוף פרסים/ });
  await expect(collect).toBeVisible();
  await page.waitForTimeout(2000);
  await page.evaluate(() => document.querySelectorAll('*').forEach((el) => { el.scrollTop = 0; }));
  await shots.take(page, 'victory', 500);
  await collect.click();
  await leaveFirstWinIfShown(page);
  await expectDashboard(page);
  await shots.take(page, 'home-after', 1500);

  log('map');
  // Later that week: unit 1 done, unit 2 begun
  await seedLearner(uid, { missionProgress: { 'g7-u1-m1': 3, 'g7-u1-m2': 3, 'g7-u1-m3': 3, 'g7-u2-m1': 2 }, 'stats.streakDays': 5 });
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await expectDashboard(page);
  await shots.take(page, 'home-later', 2500);
  await page.getByRole('button', { name: 'מפה', exact: true }).filter({ visible: true }).first().click();
  await shots.take(page, 'map-later', 2500);
  for (const [i, by] of [500, 500, 500].entries()) {
    await page.mouse.move(195, 500);
    await page.mouse.wheel(0, by);
    await shots.take(page, `map-later-${i + 1}`, 900);
  }
  shots.save();
});

/** The same learner later that week, without the pop-ups of a mission just finished: unit 1 done, unit 2 begun */
test('grade 7 map with a finished unit', async ({ page, learner }) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(12_000);
  const shots = new ShotFolder('placement-map');
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'איתי', age: 13 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('the learner has no account');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);
  await seedLearner(uid, {
    gender: 'boy', gradeId: 'grade-7', schoolGradeId: 'grade-8', preferredTier: 'challenger',
    missionProgress: { 'g7-u1-m1': 3, 'g7-u1-m2': 3, 'g7-u1-m3': 3, 'g7-u2-m1': 2 },
    'stats.xp': 480, 'stats.level': 4, 'stats.stars': 11, 'stats.diamonds': 165,
    'stats.streakDays': 5, 'stats.streakLastDateStr': addDays(toLocalDateStr(new Date()), -1), 'stats.totalActiveDays': 5,
  });
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await expectDashboard(page);
  await shots.take(page, 'home', 2500);
  await page.getByRole('button', { name: 'מפה', exact: true }).filter({ visible: true }).first().click();
  await shots.take(page, 'map', 2500);
  await page.mouse.move(195, 500);
  for (let i = 1; i <= 6; i++) {
    await page.mouse.wheel(0, -160);
    await shots.take(page, `map-up${i}`, 700);
  }
  shots.save();
});
