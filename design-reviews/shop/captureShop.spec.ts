/** Screenshots every shop state the redesign touches; the same script makes the before and after sets. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Locator, type Page } from '@playwright/test';
import { getRewardShopItems } from '../../src/data/rewardShop';

const SET = process.env.SHOTS ?? 'before';
const THEMES = ['cozy-studio', 'neon-pop'] as const;
const DIAMONDS = 120;
const OWNED = ['avatar-kpop-bunny', 'sticker-strawberry-croissant'];
const SETTLE_MS = 500;

const items = getRewardShopItems('girl');
const sellable = items.filter((i) => i.category !== 'mystery' && !i.season && i.costDiamonds > 0 && !OWNED.includes(i.id));
const affordable = sellable.filter((i) => i.costDiamonds <= DIAMONDS).sort((a, b) => b.costDiamonds - a.costDiamonds)[0];
const locked = sellable.filter((i) => i.costDiamonds > DIAMONDS).sort((a, b) => a.costDiamonds - b.costDiamonds)[0];
const owned = items.find((i) => i.id === 'sticker-strawberry-croissant')!;
const equipped = items.find((i) => i.id === 'avatar-kpop-bunny')!;
const box = items.find((i) => i.id === 'mystery-bronze')!;

const shop = (page: Page) => page.getByRole('dialog', { name: 'חנות הפרסים' });
const card = (page: Page, title: string): Locator =>
  shop(page).getByRole('heading', { name: title, exact: true }).locator('xpath=ancestor::*[.//button][1]');

async function open(page: Page, theme: string) {
  await page.goto(`/shop-preview.html?theme=${theme}`, { waitUntil: 'load', timeout: 180_000 });
  await shop(page).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0));
  await page.waitForTimeout(SETTLE_MS);
}

async function shot(target: Page | Locator, dir: string, name: string) {
  await (target as Page).waitForTimeout?.(SETTLE_MS);
  await target.screenshot({ path: join(dir, `${name}.png`), animations: 'disabled' });
}

for (const theme of THEMES) {
  test(`shop ${theme}`, async ({ page }, info) => {
    const dir = join('design-reviews', 'shop', SET, `${info.project.name}-${theme}`);
    mkdirSync(dir, { recursive: true });

    await open(page, theme);
    await shot(page, dir, '1-full');
    await shot(shop(page).getByRole('heading', { level: 2 }).locator('xpath=ancestor::*[.//button[@aria-label="סגירה"]][1]'), dir, '2-header');
    await shot(shop(page).getByRole('button', { name: /הכל/ }).locator('xpath=..'), dir, '3-tabs');
    for (const [name, item] of [['affordable', affordable], ['locked', locked], ['owned', owned], ['equipped', equipped], ['mystery', box]] as const) {
      const target = card(page, item.titleHe);
      await target.scrollIntoViewIfNeeded();
      await shot(target, dir, `4-card-${name}`);
    }

    await card(page, locked.titleHe).getByRole('button').click();
    await shop(page).evaluate((el) => el.querySelector('[class*="overflow-y-auto"]')?.scrollTo(0, 0));
    await shot(page, dir, '5-msg-cant-afford');

    await card(page, affordable.titleHe).getByRole('button').click();
    await shot(page, dir, '6-msg-bought');

    await open(page, theme);
    await card(page, box.titleHe).getByRole('button').click();
    await shot(page, dir, '7-mystery-reveal');

    await open(page, theme);
    await shop(page).getByRole('button', { name: /עונתי/ }).click();
    await shot(page, dir, '8-seasonal');
  });
}
