import { test, expect } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * Sent to a printer, the journal came out as the screen did: a blank rectangle where the world
 * was, the window's frame cut at the foot of the first sheet, and every button and tab drawn on
 * the paper. A window now prints as a plain reading on as many sheets as it needs.
 */
test('a window sent to a printer is a plain reading, and the screen is left as it was', async ({
  page,
}) => {
  await ready(page);
  await settled(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const panel = page.locator('#overlay .panel');
  const body = panel.locator('.panel-body');
  await expect(body.locator('p').first()).toBeVisible();
  const screen = await panel.evaluate((node) => getComputedStyle(node).position);

  await page.emulateMedia({ media: 'print' });
  // The world cannot be put on paper, and nothing on the sheet can be pressed.
  await expect(page.locator('#game-canvas')).toBeHidden();
  await expect(page.locator('#hud')).toBeHidden();
  await expect(panel.locator('button:visible')).toHaveCount(0);
  await expect(panel.locator('.panel-footer')).toBeHidden();
  // The reading is still there, black on white, and runs on down the paper rather than being
  // cut at a window's height.
  await expect(page.locator('#panel-title')).toBeVisible();
  await expect(page.locator('#panel-title')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('#panel-title')).toHaveCSS('text-shadow', 'none');
  await expect(body.locator('p').first()).toBeVisible();
  await expect(body).toHaveCSS('overflow-y', 'visible');
  await expect(body).toHaveCSS('max-height', 'none');
  await expect(panel).toHaveCSS('position', 'static');
  // No frame is left around a row that held only buttons.
  expect(
    await panel.evaluate(
      (node) =>
        [...node.querySelectorAll<HTMLElement>('nav, div, span')].filter(
          (row) =>
            row.checkVisibility() &&
            row.querySelector('button') &&
            ![...row.querySelectorAll<HTMLElement>('*')].some(
              (inner) => inner.checkVisibility() && inner.textContent.trim(),
            ),
        ).length,
    ),
  ).toBe(0);

  // Back on the screen the window stands where it stood, with its buttons.
  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('#game-canvas')).toBeVisible();
  await expect(panel).toHaveCSS('position', screen);
  await expect(panel.locator('button:visible').first()).toBeVisible();
});

test('with nothing open, the paper names the game and the story at hand', async ({ page }) => {
  await ready(page);
  await settled(page);
  await dismiss(page);
  await expect(page.locator('#quest-card h1')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#game-canvas')).toBeHidden();
  await expect(page.locator('#hud .brand')).toBeVisible();
  await expect(page.locator('#quest-card h1')).toBeVisible();
  await expect(page.locator('#hud button:visible')).toHaveCount(0);
  await expect(page.locator('.minimap-wrap')).toBeHidden();
});
