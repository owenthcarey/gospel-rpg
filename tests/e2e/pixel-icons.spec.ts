import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready } from '../helpers/connection-browser';

const saved = async (name: string) =>
  parseSave(JSON.parse(await readFile(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;

/** Every icon shown whose cells do not each fill whole pixels, by its place and size. */
const unevenIcons = (page: Page) =>
  page.evaluate(() => {
    const shown = [...document.querySelectorAll('svg.icon')].filter(
      (icon) => icon.getClientRects().length,
    );
    const uneven = shown
      .filter(({ clientWidth, clientHeight }) => clientWidth % 16 || clientHeight !== clientWidth)
      .map(
        (icon) =>
          `${icon.parentElement!.className || icon.parentElement!.tagName} ${icon.clientWidth}x${icon.clientHeight}`,
      );
    return { count: shown.length > 0, uneven };
  });

/**
 * The icons are bitmaps of sixteen cells a side, as the lettering beside them is. They were thin
 * lines drawn at ten sizes between 10 and 44 pixels, soft at every one of them.
 */
test('every icon is drawn at a whole multiple of its sixteen cells', async ({ page }) => {
  await ready(page, await saved('v8-resting-place-unfinished'));
  await dismiss(page);
  const expectEven = () =>
    expect.poll(() => unevenIcons(page)).toEqual({ count: true, uneven: [] });
  await expectEven();
  await page.locator('.objective-toggle').click();
  await expect(page.locator('.step-mark .icon').first()).toBeVisible();
  await expectEven();
  await page.locator('.objective-toggle').click();
  for (const menu of ['journal', 'inventory', 'map', 'settings']) {
    await page.locator(`.toolbar [data-action="${menu}"]`).click();
    await expect(page.locator('#overlay .panel')).toBeVisible();
    await expectEven();
    await page.keyboard.press('Escape');
    await expect(page.locator('#overlay .panel')).toHaveCount(0);
  }
});

/** Each mark was a turned corner of a box or the browser's own triangle, soft on a 1× screen. */
test('fold marks and the setting’s tick are marks of the pixel face', async ({ page }) => {
  await ready(page, await saved('v8-resting-place-unfinished'));
  await dismiss(page);
  const mark = (selector: string, part: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node, pseudo) => {
        const style = getComputedStyle(node, pseudo);
        const face = style.fontFamily.includes('Way Pixel');
        return `${style.content.replace(/["']/g, '').split(' ')[0]} ${face} ${style.transform}`;
      }, part);
  const toggle = '.quest-card .objective-toggle';
  expect(await mark(toggle, '::after')).toBe('▾ true none');
  await page.locator(toggle).click();
  await expect(page.locator(toggle)).toHaveAttribute('aria-expanded', 'true');
  expect(await mark(toggle, '::after')).toBe('▴ true none');
  await page.locator(toggle).click();

  await page.locator('.toolbar [data-action="settings"]').click();
  const audio = page.locator('.setting-row input[type="checkbox"]').first();
  await audio.setChecked(true);
  expect(await mark('.setting-row input[type="checkbox"]', '::before')).toBe('✓ true none');
  await page.keyboard.press('Escape');

  await page.locator('.toolbar [data-action="map"]').click();
  await page.locator('.map-destinations [data-value="rest-breeze"]').click();
  const targets = page.locator('.work-panel .work-targets > summary');
  await expect(targets).toBeVisible({ timeout: 30_000 });
  expect(await mark('.work-targets > summary', '::before')).toBe('▸ true none');
  await targets.click();
  await expect.poll(() => mark('.work-targets > summary', '::before')).toBe('▾ true none');
});
