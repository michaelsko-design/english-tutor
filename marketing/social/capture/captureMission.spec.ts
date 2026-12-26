/**
 * V2 + P3 + P7: a demo grade-5 learner's daily mission (home, every step, victory), then the item it
 * earned is put in the room. Each level is its own test, with its own shots folder.
 */
import type { Locator, Page } from '@playwright/test';
import { expectDashboard, leaveFirstWinIfShown, startAsNewLearner } from '../../../e2e/support/app';
import { findUid, readDocument } from '../../../e2e/support/emulator';
import { answerOptions, MAX_ROUNDS, missionDialog, NEXT_STEP, skipVoiceButton } from '../../../e2e/support/mission';
import { expect, test } from '../../../e2e/support/test';
import { addDays, toLocalDateStr } from '../../../src/data/examPrep';
import { ROOM_REWARD_ORDER } from '../../../src/data/roomRewards';
import { boxOf, hear, scriptMicrophone, seedLearner, ShotFolder } from './support';

/** The right answers of mission g5-u1-m2 in both levels; the questions and their order change on every play */
const RIGHT = new Set([
  'rabbit', 'parrot', 'hamster', 'ארנב', 'תוכי', 'אוגר',
  'The rabbit has a short tail.', 'The parrot has green wings.', 'gray', 'a parrot',
]);
/** What the mission's voice step may ask for */
const SPOKEN = ['My rabbit has long ears and a short tail.', 'My rabbit has long ears.'];
/** The mission's 3 stars earn the next item in the order: everything before the robot is already hers */
const NEW_ITEM = { id: 'room-robot', nameEn: 'robot' };
const PLACEMENTS = {
  'wall-left': 'room-clock', 'wall-right': 'room-picture', 'board-1': 'room-star', 'board-2': 'room-rainbow',
  'window-sill': 'room-teddy', 'desk-top': 'room-lamp', 'floor-left': 'room-plant', 'floor-right': 'room-sofa',
};

const nextButton = (page: Page): Locator => page.getByRole('button', { name: NEXT_STEP });

/** A phone's story step shows the story first, its question after this button */
const toQuestionButton = (mission: Locator): Locator => mission.getByRole('button', { name: /קראתי, לשאלה/ });

/** The first time, a card explains the browser's question and its button opens the microphone */
const microphoneButton = (scope: Locator | Page): Locator => scope.getByRole('button', { name: /לחצי ודברי|הבנתי, בואו נדבר/ });

async function openMission(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'בואי נשחק!' }).click();
  const mission = missionDialog(page);
  await expect(mission.getByRole('button', { name: /יאללה, בואי נתחיל/ })).toBeVisible();
  return mission;
}

async function startMission(mission: Locator): Promise<void> {
  await mission.getByRole('button', { name: /יאללה, בואי נתחיל/ }).click();
  const skipLesson = mission.getByRole('button', { name: /דילוג/ });
  const progress = mission.locator('button[dir="auto"]').first();
  await expect(skipLesson.or(progress).first()).toBeVisible();
  if (await skipLesson.isVisible()) await skipLesson.click();
}

async function captureStep(page: Page, mission: Locator, shots: ShotFolder, name: string): Promise<Record<string, unknown>> {
  await shots.take(page, `${name}-0`, 900);
  const text = await mission.innerText();
  let toQuestionBox = null;
  if (await toQuestionButton(mission).isVisible()) {
    toQuestionBox = await boxOf(toQuestionButton(mission));
    await toQuestionButton(mission).click();
    await shots.take(page, `${name}-question`, 700);
  }
  if (await skipVoiceButton(mission).isVisible()) {
    const target = SPOKEN.find((sentence) => text.includes(sentence));
    if (!target) { await skipVoiceButton(mission).click(); return { kind: 'voice', text, wasSkipped: true }; }
    const microphone = microphoneButton(mission);
    const tap = await boxOf(microphone);
    await microphone.click();
    await shots.take(page, `${name}-1`, 300);
    await hear(page, target);
    await expect(nextButton(page)).toBeVisible();
    await shots.take(page, `${name}-ok`);
    return { kind: 'voice', text, taps: [tap] };
  }
  const bank = mission.getByLabel('בנק המילים');
  if (await bank.isVisible()) {
    const chips = (await bank.getByRole('button').allTextContents()).map((word) => word.trim()).filter(Boolean);
    const words = SPOKEN.map((sentence) => sentence.replace('.', '').split(' ')).find((list) => [...list].sort().join() === [...chips].sort().join());
    if (!words) throw new Error(`no sentence for the chips ${chips.join(' ')}`);
    const taps = [];
    for (const [i, word] of words.entries()) {
      const chip = bank.getByRole('button', { name: word, exact: true, disabled: false }).first();
      taps.push(await boxOf(chip));
      await chip.click();
      await shots.take(page, `${name}-${i + 1}`, 250);
    }
    const check = mission.getByRole('button', { name: /בדיק/ });
    const checkBox = (await check.isVisible()) ? await boxOf(check) : null;
    if (checkBox) await check.click();
    await expect(nextButton(page)).toBeVisible();
    await shots.take(page, `${name}-ok`);
    return { kind: 'sentence', text, words, taps, checkBox };
  }
  const options = answerOptions(mission);
  for (let i = 0; i < (await options.count()); i++) {
    if (!RIGHT.has((await options.nth(i).innerText()).trim())) continue;
    const tap = await boxOf(options.nth(i));
    await options.nth(i).click();
    await expect(nextButton(page)).toBeVisible();
    await shots.take(page, `${name}-ok`);
    return { kind: 'choice', text, toQuestionBox, taps: [tap] };
  }
  throw new Error(`no known right answer: ${text}`);
}

/** One line per stage, so a stuck run shows where */
const log = (text: string): void => console.log(`[${new Date().toISOString().slice(14, 19)}] ${text}`);

for (const tier of ['explorer', 'challenger']) test(`daily mission screens, ${tier}`, async ({ page, learner }) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(12_000);
  const shots = new ShotFolder(`mission-${tier}`);
  await scriptMicrophone(page);
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'מאיה', age: 10 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('the learner has no account');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);
  const today = toLocalDateStr(new Date());
  await seedLearner(uid, {
    preferredTier: tier,
    missionProgress: { 'g5-u1-m1': 3 },
    unlockedRewardIds: ['room-plant', ...ROOM_REWARD_ORDER.slice(0, ROOM_REWARD_ORDER.indexOf(NEW_ITEM.id))],
    room: { placements: PLACEMENTS },
    'stats.xp': 210,
    'stats.level': 2,
    'stats.stars': 3,
    'stats.streakDays': 4,
    'stats.streakLastDateStr': addDays(today, -1),
    'stats.totalActiveDays': 5,
  });
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await expectDashboard(page);
  await shots.take(page, 'home', 2500);
  shots.meta.playBox = await boxOf(page.getByRole('button', { name: 'בואי נשחק!' }));

  const mission = await openMission(page);
  await shots.take(page, 'intro', 1200);
  shots.meta.introText = await mission.innerText();
  shots.meta.startBox = await boxOf(mission.getByRole('button', { name: /יאללה, בואי נתחיל/ }));
  await startMission(mission);
  // The first question changes on every play: the picture level must ask about the rabbit, like the sentence after it
  const isRabbit = async (): Promise<boolean> => {
    const words = (await answerOptions(mission).allInnerTexts()).map((word) => word.trim());
    return words.includes('rabbit') && !words.includes('hamster') && !words.includes('parrot');
  };
  for (let play = 0; tier === 'explorer' && play < 12 && !(await isRabbit()); play++) {
    await page.reload({ waitUntil: 'load', timeout: 60_000 });
    await expectDashboard(page);
    await openMission(page);
    await startMission(mission);
    await expect(answerOptions(mission).first()).toBeVisible();
  }

  const steps: Record<string, unknown>[] = [];
  const collect = page.getByRole('button', { name: /איסוף פרסים/ });
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    log(`${tier} step ${round}`);
    steps.push(await captureStep(page, mission, shots, `step${round}`));
    const isLast = /סיום/.test((await nextButton(page).textContent()) ?? '');
    await nextButton(page).click();
    if (isLast) break;
  }
  shots.meta.steps = steps;
  shots.save();
  await expect(collect).toBeVisible();
  await page.waitForTimeout(2000);
  // It opens scrolled to its buttons: the stars are at the top
  await page.evaluate(() => document.querySelectorAll('*').forEach((el) => { el.scrollTop = 0; }));
  await shots.take(page, 'victory', 500);
  shots.meta.victoryText = await page.getByRole('dialog').last().innerText();
  shots.meta.collectBox = await boxOf(collect);
  // The room gift is further down, behind the buttons that stay on screen
  await page.evaluate(() => document.querySelectorAll('[role="dialog"], [role="dialog"] *, body > *').forEach((el) => { el.scrollTop = el.scrollHeight; }));
  await page.getByText(/פריט חדש לחדר/).scrollIntoViewIfNeeded();
  await shots.take(page, 'victory-gift', 400);
  shots.meta.giftBox = await boxOf(page.getByText(/פריט חדש לחדר/));
  await collect.click();
  await leaveFirstWinIfShown(page);
  await expectDashboard(page);
  await shots.take(page, 'home-after', 1500);
  shots.save();

  log(`${tier} room`);
  await page.getByRole('button', { name: /החדר שלי/ }).filter({ visible: true }).first().click();
  await shots.take(page, 'room-before', 2500);
  const robot = page.getByRole('region', { name: 'הפריטים שלי' }).getByRole('button', { name: /רובוט/ });
  await robot.scrollIntoViewIfNeeded();
  await shots.take(page, 'room-items');
  shots.meta.robotBox = await boxOf(robot);
  await robot.click();
  await shots.take(page, 'room-spots', 1200);
  const spots = page.getByRole('button', { name: /^להניח כאן/ });
  shots.meta.spots = await Promise.all((await spots.all()).map(async (spot) => ({ name: await spot.getAttribute('aria-label'), box: await spot.boundingBox() })));
  shots.save();
  await spots.first().click();
  await shots.take(page, 'room-say-0', 1200);
  const microphone = microphoneButton(page);
  shots.meta.sayBox = await boxOf(microphone);
  await microphone.click();
  await shots.take(page, 'room-say-1', 300);
  await hear(page, NEW_ITEM.nameEn);
  await shots.take(page, 'room-say-ok', 900);
  const putInRoom = page.getByRole('button', { name: /להניח בחדר/ });
  await putInRoom.scrollIntoViewIfNeeded();
  await shots.take(page, 'room-put', 300);
  shots.meta.putBox = await boxOf(putInRoom);
  await putInRoom.click();
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelectorAll('*').forEach((el) => { el.scrollTop = 0; }));
  await shots.take(page, 'room-after', 500);
  // The robot's name tag covers it until the room is opened again
  await page.getByRole('dialog').getByRole('button', { name: /סגירה|סגור|חזרה/ }).first().click();
  await page.getByRole('button', { name: /החדר שלי/ }).filter({ visible: true }).first().click();
  await shots.take(page, 'room-final', 2000);
  shots.meta.robotInRoom = await page.getByRole('button', { name: /^robot ·/ }).boundingBox();
  shots.save();
});
