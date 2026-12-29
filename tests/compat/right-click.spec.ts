import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * Firefox numbers the mouse differently from other browsers, and after one right-click in the
 * world no click on the ground walked again.
 */
test('a click still walks after a right-click', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v9-cove-berthed.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const { width, height } = page.viewportSize()!;
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const player = page.locator('#minimap-player');
  const stands = () => player.getAttribute('transform');
  for (const [x, y] of [
    [0.5, 0.42],
    [0.44, 0.46],
  ] as const) {
    await page.mouse.click(width * 0.5, height * 0.55, { button: 'right' });
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    const before = await stands();
    await page.mouse.click(width * x, height * y);
    await expect.poll(stands).not.toBe(before);
    // Come to rest, so that the next walk is the next click's.
    await expect
      .poll(async () => {
        const at = await stands();
        await page.waitForTimeout(400);
        return at === (await stands());
      })
      .toBe(true);
  }
});
