/** The mascot of the older learners' design (Kai the raccoon), drawn by the app and saved without its background: shots/mascot */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expectDashboard, startAsNewLearner } from '../../../e2e/support/app';
import { findUid, readDocument } from '../../../e2e/support/emulator';
import { missionDialog } from '../../../e2e/support/mission';
import { expect, test } from '../../../e2e/support/test';
import { seedLearner } from './support';

const OUT = join(process.cwd(), 'marketing', 'social', 'shots', 'mascot');
const SIZE = 340;

/** Shows the mascot now on the screen alone and large for one picture, then puts the page back */
async function saveMascot(page: Page, name: string): Promise<void> {
  const width = await page.evaluate(async (size) => {
    const img = document.querySelector<HTMLImageElement>('[role="dialog"] div[aria-hidden="true"].select-none img');
    if (!img) throw new Error('no mascot on this screen');
    const alone = document.createElement('div');
    const copy = Object.assign(new Image(), { src: img.currentSrc });
    alone.id = 'mascot-alone';
    alone.style.cssText = `position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999`;
    copy.style.cssText = 'width:100%;height:100%;object-fit:contain';
    alone.append(copy);
    const hide = document.createElement('style');
    hide.id = 'mascot-hide';
    hide.textContent = 'html,body{background:transparent!important}body>*:not(#mascot-alone){visibility:hidden!important}body *{visibility:hidden!important}#mascot-alone,#mascot-alone *{visibility:visible!important}';
    document.head.append(hide);
    document.body.append(alone);
    await copy.decode();
    return copy.naturalWidth;
  }, SIZE);
  await page.screenshot({ path: join(OUT, `kai-${name}.png`), omitBackground: true, clip: { x: 0, y: 0, width: SIZE, height: SIZE } });
  await page.evaluate(() => { document.getElementById('mascot-alone')?.remove(); document.getElementById('mascot-hide')?.remove(); });
  console.log(`${name}: ${width}px`);
}

test('the raccoon, waving and cheering', async ({ page, learner }) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(12_000);
  mkdirSync(OUT, { recursive: true });
  await page.goto('/', { waitUntil: 'load', timeout: 240_000 });
  await startAsNewLearner(page, learner, { name: 'איתי', age: 13 });
  const uid = await findUid(learner.username);
  if (!uid) throw new Error('the learner has no account');
  await expect.poll(async () => (await readDocument(`learners/${uid}`))?.isOnboarded, { timeout: 20_000 }).toBe(true);
  await seedLearner(uid, { gender: 'boy', gradeId: 'grade-7', schoolGradeId: 'grade-8', preferredTier: 'challenger' });
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await expectDashboard(page);
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'בוא נשחק!' }).click();
  const mission = missionDialog(page);
  const begin = mission.getByRole('button', { name: /יאללה, בוא נתחיל/ });
  await expect(begin).toBeVisible();
  await page.waitForTimeout(800);
  await saveMascot(page, 'wave');
  await begin.click();
  const nextCard = mission.getByRole('button', { name: /^הבא/ });
  await nextCard.click();
  await nextCard.click();
  await mission.locator('button').filter({ hasText: /^rides$/ }).first().click();
  await page.waitForTimeout(800);
  await saveMascot(page, 'cheer');
});
