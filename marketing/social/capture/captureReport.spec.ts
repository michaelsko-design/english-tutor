/**
 * V3 + P1: the weekly report of a demo grade-4 learner who practised 5 of 7 days. Only missions a
 * free learner can play (units 1-2). Run it on a Friday or Saturday: the week is Sunday-Saturday and
 * the last practice day is the Friday.
 */
import { expectDashboard, startAsNewLearner } from '../../../e2e/support/app';
import { findUid, readDocument } from '../../../e2e/support/emulator';
import { expect, test } from '../../../e2e/support/test';
import { addDays, toLocalDateStr } from '../../../src/data/examPrep';
import { getWeekStart } from '../../../src/data/progressReport';
import { boxOf, seedLearner, ShotFolder } from './support';

const FRIDAY = 5;
/** Tall enough for the whole report in one capture; the video scrolls over it */
const TALL_VIEWPORT = { width: 390, height: 2000 };
const PHONE_VIEWPORT = { width: 390, height: 844 };

interface DemoDay { day: number; sessions: number; voice: number; xp: number; stars?: Record<string, number>; gained?: number; first?: string[] }
/** `day` counts from this week's Sunday; negative days are the week before. Tuesday was skipped. */
const DEMO_DAYS: readonly DemoDay[] = [
  { day: -6, sessions: 1, voice: 1, xp: 45, stars: { 'g4-u1-m1': 2 }, gained: 2, first: ['g4-u1-m1'] },
  { day: -5, sessions: 1, voice: 1, xp: 40, stars: { 'g4-u1-m1': 3 }, gained: 1 },
  { day: -3, sessions: 2, voice: 2, xp: 65, stars: { 'g4-u1-m2': 2 }, gained: 2, first: ['g4-u1-m2'] },
  { day: 0, sessions: 2, voice: 3, xp: 60, stars: { 'g4-u1-m2': 3 }, gained: 1 },
  { day: 1, sessions: 2, voice: 2, xp: 65, stars: { 'g4-u1-m3': 2 }, gained: 2, first: ['g4-u1-m3'] },
  { day: 3, sessions: 2, voice: 4, xp: 70, stars: { 'g4-u2-m1': 3 }, gained: 3, first: ['g4-u2-m1'] },
  { day: 4, sessions: 1, voice: 1, xp: 45, stars: { 'g4-u2-m2': 2 }, gained: 2, first: ['g4-u2-m2'] },
  { day: 5, sessions: 2, voice: 3, xp: 55, stars: { 'g4-u1-m3': 3 }, gained: 1 },
];
const MISSION_PROGRESS = { 'g4-u1-m1': 3, 'g4-u1-m2': 3, 'g4-u1-m3': 3, 'g4-u2-m1': 3, 'g4-u2-m2': 2 };

test('weekly report screens', async ({ page, learner }) => {
  const today = toLocalDateStr(new Date());
  expect(new Date().getDay(), 'run on a Friday or Saturday').toBeGreaterThanOrEqual(FRIDAY);
  const weekStart = getWeekStart(today);
  const shots = new ShotFolder('report');
  // Phones have the native share sheet; headless Chromium has not
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async () => undefined, configurable: true });
  });
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'נועה', age: 9 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('the learner has no account');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);

  const xp = DEMO_DAYS.reduce((sum, day) => sum + day.xp, 0);
  await seedLearner(uid, {
    activityLog: DEMO_DAYS.map((d) => ({
      dateStr: addDays(weekStart, d.day), sessions: d.sessions, voiceWords: d.voice, xpEarned: d.xp,
      threeStarSessions: Object.values(d.stars ?? {}).filter((stars) => stars === 3).length,
      starsGained: d.gained ?? 0, missionStars: d.stars ?? {}, firstCompletedIds: d.first ?? [],
    })),
    missionProgress: MISSION_PROGRESS,
    'stats.xp': xp,
    'stats.level': Math.floor(xp / 150) + 1,
    'stats.stars': 14,
    'stats.streakDays': 3,
    'stats.streakLastDateStr': addDays(weekStart, FRIDAY),
    'stats.totalActiveDays': DEMO_DAYS.length,
  });
  await page.reload({ waitUntil: 'load' });
  await expectDashboard(page);
  await shots.take(page, 'home', 2500);
  const tile = page.getByRole('button', { name: /דוח להורים/ }).filter({ visible: true }).first();
  await tile.scrollIntoViewIfNeeded();
  await shots.take(page, 'home-tile');
  shots.meta.tileBox = await boxOf(tile);
  await tile.click();
  const report = page.getByRole('dialog', { name: /דוח התקדמות/ });
  await expect(report).toBeVisible();
  await shots.take(page, 'report-phone', 1500);
  await page.setViewportSize(TALL_VIEWPORT);
  await shots.take(page, 'report-tall', 1500);
  const sections: Record<string, unknown> = {};
  for (const label of ['השבוע', 'התקדמות כללית', 'מילים שנשלטו השבוע', 'שיתוף הדוח']) {
    sections[label] = await boxOf(report.getByRole('region', { name: label, exact: true }));
  }
  shots.meta.sections = sections;
  shots.meta.shareBox = await boxOf(report.getByRole('button', { name: 'שיתוף הדוח' }));
  shots.meta.reportText = await report.innerText();
  shots.meta.phoneViewport = PHONE_VIEWPORT;
  shots.save();
});
