import { test, expect, type Page } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

const asked = (page: Page) => page.evaluate(() => (window as unknown as { kept: number }).kept);

/**
 * The browser was never asked to keep the game's storage, so it was free to clear saved
 * journeys when the device ran short of space.
 */
test('a save to a slot asks the browser, once, to keep saved journeys', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { kept: 0 });
    let persisted = false;
    Object.defineProperty(navigator.storage, 'persisted', { value: async () => persisted });
    Object.defineProperty(navigator.storage, 'persist', {
      value: async () => {
        (window as unknown as { kept: number }).kept++;
        persisted = true;
        return true;
      },
    });
  });
  await ready(page);
  await dismiss(page);
  await settled(page);
  // Beginning and autosaving ask for nothing: a browser may put the question to the player.
  expect(await asked(page)).toBe(0);

  await page.locator('.toolbar [data-action="settings"]').click();
  const slot = (n: number) => page.locator(`[data-action="save-slot"][data-value="slot-${n}"]`);
  await slot(1).click();
  await expect(page.locator(`[data-action="load-slot"][data-value="slot-1"]`)).toBeEnabled();
  expect(await asked(page)).toBe(1);
  await slot(2).click();
  await expect(page.locator(`[data-action="load-slot"][data-value="slot-2"]`)).toBeEnabled();
  expect(await asked(page)).toBe(1);
});
