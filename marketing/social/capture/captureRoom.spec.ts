/**
 * V8 + P4: the demo grade-5 learner of V2 (whose victory screen V8 shows) buys a bike with her diamonds, says its
 * name in English, puts it in her furnished room, and buys a new character that then lives there. shots/room
 */
import type { Locator, Page } from '@playwright/test';
import { expectDashboard, startAsNewLearner } from '../../../e2e/support/app';
import { findUid, readDocument } from '../../../e2e/support/emulator';
import { expect, test } from '../../../e2e/support/test';
import { addDays, toLocalDateStr } from '../../../src/data/examPrep';
import { boxOf, hear, scriptMicrophone, seedLearner, ShotFolder } from './support';

const ROOM = {
  'wall-left': ['room-clock', 13, 14], 'wall-right': ['room-picture', 86, 14],
  shelf1: ['room-robot', 66, 24], shelf2: ['room-trophy', 73, 24], shelf3: ['room-books', 86, 38], shelf4: ['room-cactus', 92, 38],
  'window-sill': ['room-teddy', 38, 52], 'desk-top': ['room-lamp', 72, 58], desk2: ['room-globe', 84, 60],
  'floor-left': ['room-plant', 6, 92], 'floor-right': ['room-sofa', 82, 92], ball: ['room-ball', 69, 95],
} as const;
/** Animals wear only what fits them. Not the girl avatar: her dress hangs apart from her head */
const OUTFIT = { head: 'wear-crown' };
const NEW_ITEM = { titleHe: 'אופניים', nameEn: 'bike' };
const NEW_CHARACTER = 'שביט שועל הכוכבים';

const cardOf = (shop: Locator, title: string): Locator => shop.locator('article').filter({ has: shop.page().getByRole('heading', { name: title, exact: true }) });

async function openShop(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'חנות', exact: true }).filter({ visible: true }).first().click();
  const shop = page.getByRole('dialog', { name: 'חנות הפרסים' });
  await expect(shop).toBeVisible();
  return shop;
}

async function buy(page: Page, shots: ShotFolder, name: string, tab: RegExp, title: string): Promise<void> {
  const shop = await openShop(page);
  await shop.getByRole('group', { name: 'סינון לפי סוג פריט' }).getByRole('button', { name: tab }).click();
  const card = cardOf(shop, title);
  // The pictures load as they come into view; then the card stands low, so the holiday items below it stay out of the picture
  for (let i = 0; i < 6; i++) { await card.evaluate((el, by) => { const list = el.closest('.overflow-y-auto'); if (list) list.scrollTop = by * 400; }, i); await page.waitForTimeout(150); }
  await card.evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await shots.take(page, `shop-${name}`, 1200);
  shots.meta[`${name}CardBox`] = await boxOf(card);
  shots.meta[`${name}BuyBox`] = await boxOf(card.getByRole('button'));
  await card.getByRole('button').click();
  await expect(shop.getByText(new RegExp(`פתחת את "${title}`))).toBeVisible();
  await shots.take(page, `shop-${name}-ok`, 900);
  await shop.getByRole('button', { name: 'סגירה' }).click();
  await expectDashboard(page);
}

async function openRoom(page: Page): Promise<void> {
  await page.getByRole('button', { name: /החדר שלי/ }).filter({ visible: true }).first().click();
  await page.waitForTimeout(1500);
}
const closeRoom = (page: Page): Promise<void> => page.getByRole('dialog').getByRole('button', { name: /סגירה|סגור|חזרה/ }).first().click();
const toTop = (page: Page): Promise<void> => page.evaluate(() => document.querySelectorAll('*').forEach((el) => { el.scrollTop = 0; }));

test('buying for the room, and a new character', async ({ page, learner }) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(12_000);
  const shots = new ShotFolder('room');
  await scriptMicrophone(page);
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'מאיה', age: 10 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('the learner has no account');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);
  const today = toLocalDateStr(new Date());
  await seedLearner(uid, {
    missionProgress: { 'g5-u1-m1': 3, 'g5-u1-m2': 3 },
    unlockedRewardIds: [...Object.values(ROOM).map(([id]) => id), ...Object.values(OUTFIT)],
    equippedAvatarEmoji: '🐼',
    room: {
      placements: Object.fromEntries(Object.entries(ROOM).map(([key, [id]]) => [key, id])),
      positions: { ...Object.fromEntries(Object.entries(ROOM).map(([key, [, x, y]]) => [key, { x, y }])), 'object:games-book': { x: 17, y: 97 } },
      outfit: OUTFIT,
    },
    'stats.xp': 290, 'stats.level': 3, 'stats.stars': 6, 'stats.diamonds': 214,
    'stats.streakDays': 5, 'stats.streakLastDateStr': addDays(today, -1), 'stats.totalActiveDays': 6,
  });
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await expectDashboard(page);
  await shots.take(page, 'home', 2000);
  await openRoom(page);
  await shots.take(page, 'room-0');
  await closeRoom(page);

  await buy(page, shots, 'bike', /חדר|קישוט|עיצוב/, NEW_ITEM.titleHe);
  await openRoom(page);
  const bike = page.getByRole('region', { name: 'הפריטים שלי' }).getByRole('button', { name: /אופניים/ });
  await bike.scrollIntoViewIfNeeded();
  await shots.take(page, 'room-items');
  shots.meta.itemBox = await boxOf(bike);
  await bike.click();
  await shots.take(page, 'room-spots', 1200);
  // The zone's button covers the whole scene and is cut to the floor: a place on the free floor, front left
  const zone = page.getByRole('button', { name: /^להניח כאן/ }).first();
  const scene = await boxOf(zone);
  shots.meta.sceneBox = scene;
  const spot = { x: scene.width * 0.3, y: scene.height * 0.9 };
  shots.meta.spotBox = { x: scene.x + spot.x - 10, y: scene.y + spot.y - 10, width: 20, height: 20 };
  shots.save();
  await zone.click({ position: spot });
  await shots.take(page, 'say-0', 1200);
  const microphone = page.getByRole('button', { name: /לחצי ודברי|הבנתי, בואו נדבר/ });
  shots.meta.sayBox = await boxOf(microphone);
  await microphone.click();
  await shots.take(page, 'say-1', 300);
  await hear(page, NEW_ITEM.nameEn);
  await shots.take(page, 'say-ok', 900);
  const put = page.getByRole('button', { name: /להניח בחדר/ });
  await put.scrollIntoViewIfNeeded();
  shots.meta.putBox = await boxOf(put);
  await put.click();
  await page.waitForTimeout(1200);
  await toTop(page);
  await shots.take(page, 'room-1-named', 400);
  await closeRoom(page);
  await openRoom(page);
  await shots.take(page, 'room-1');
  await closeRoom(page);

  await buy(page, shots, 'fox', /אווטאר|דמויות/, NEW_CHARACTER);
  await openRoom(page);
  await shots.take(page, 'room-2');
  shots.save();
});
