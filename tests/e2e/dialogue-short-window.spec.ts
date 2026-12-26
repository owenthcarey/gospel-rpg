import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';
import { visitSimon } from '../helpers/dialogue-reading-browser';

/**
 * In a short desktop window the docked conversation was held to half the height, and Simon's
 * first page ran its source line out of sight below a scroll nobody would find.
 */
test('a short desktop window shows a whole conversation page with its source', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The docked conversation is the desktop frame.');
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings', exact: true }).click();
  await page.locator('#import-save').setInputFiles('tests/fixtures/saves/v1-arrival.json');
  await settled(page);
  await visitSimon(page, false);
  const box = page.locator('.dialogue-box');
  await expect(box.locator('.dialogue-source')).toContainText('Original dialogue');
  const fit = await box.evaluate((element) => {
    const source = element.querySelector('.dialogue-source')!.getBoundingClientRect();
    return {
      scrolls: element.scrollHeight > element.clientHeight + 1,
      sourceBottom: source.bottom,
      boxBottom: element.getBoundingClientRect().bottom,
    };
  });
  expect(fit.scrolls).toBe(false);
  expect(fit.sourceBottom).toBeLessThanOrEqual(fit.boxBottom);
  expect(fit.boxBottom).toBeLessThanOrEqual(640);
});

/**
 * On a phone held wide a story's dialogue stands so near the top bar that the notice above it,
 * kept 12px clear of the dialogue, lay across the menus. It stands in the bar instead, over the
 * game's name and beside the menus.
 */
for (const view of [
  { width: 568, height: 320 },
  { width: 844, height: 390 },
])
  test(`a notice above a story’s dialogue leaves the menus clear at ${view.width}×${view.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(view);
    const save = JSON.parse(readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8'));
    // Out on the lake, a step from the mooring rope once back on the shore.
    await ready(page, { ...parseSave(save).state, position: { x: 6, z: 3.6 } });
    await dismiss(page);
    await settled(page);
    await expect(page.locator('#toast')).toBeHidden({ timeout: 20_000 });
    await page.locator('[data-action="scene-leave"]').click();
    await expect(page.locator('#toast')).toContainText('Your place on the lake is kept');
    await expect(page.locator('#nearby-action')).toContainText('Mooring rope');
    await page.locator('#nearby-action').click();
    await expect(page.locator('#overlay.dialogue-overlay .dialogue-box')).toBeVisible();
    await expect(page.locator('#toast')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const rect = (selector: string) =>
            document.querySelector(selector)!.getBoundingClientRect();
          const overlap = (a: DOMRect, b: DOMRect) =>
            Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
            Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          const notice = rect('#toast');
          return {
            menus: overlap(notice, rect('.toolbar')),
            dialogue: overlap(notice, rect('.dialogue-box')),
            inView: notice.top >= 0 && notice.left >= 0 && notice.right <= innerWidth,
            // Measured while it still stands: one gone overlaps nothing.
            shown: !document.querySelector<HTMLElement>('#toast')!.hidden && notice.height > 0,
          };
        }),
      )
      .toEqual({ menus: 0, dialogue: 0, inView: true, shown: true });
    // Every word of it is in sight, not cut at the bar's edge.
    const toast = page.locator('#toast');
    await expect(toast).toBeVisible();
    expect(await toast.evaluate((node) => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
  });

/**
 * In the smallest window with large type the talk has two layouts, and which it took turned on
 * half a pixel that each of them gave and took back: it changed from one to the other on every
 * frame, for as long as it stood open.
 */
test('a neighbor’s talk comes to rest in the smallest window with large type', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: 320, height: 320 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings', exact: true }).click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.locator('[data-setting="reducedMotion"]').check();
  await page.locator('#import-save').setInputFiles('tests/fixtures/saves/v1-arrival.json');
  await settled(page);
  await visitSimon(page, isMobile);
  const layouts = () =>
    page.locator('.dialogue-box').evaluate(async (box) => {
      const seen: string[] = [];
      for (let frame = 0; frame < 40; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (seen.at(-1) !== box.className) seen.push(box.className);
      }
      return seen.length;
    });
  await expect.poll(layouts, { timeout: 15_000 }).toBe(1);
  // A mouse's scrollbar leaves the answer too narrow for one line, and the whole card scrolls.
  if (!isMobile) return;
  // It rests with the speech and a whole answer in view together, and the cross in its corner.
  await expect(page.locator('.dialogue-box')).toHaveClass(/dialogue-compact-reading/);
  const right = (selector: string) =>
    page.locator(`.dialogue-main header ${selector}`).evaluate((node) => {
      return node.getBoundingClientRect().right;
    });
  expect(await right('.icon-button')).toBeGreaterThan(await right('.conversation-motion'));
});
