import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { displayRegion } from '../../src/game/connection/accounts';
import { importSave } from '../../src/persistence/schema';
import { ready, settled } from '../helpers/connection-browser';

/**
 * A device keeps one autosave. With the game open in two tabs, the older tab saved what it
 * knew whenever it was left or closed, over everything done in the newer tab since. The tab
 * a journey is continued in now keeps it, and the other stops saving and says so.
 */
test('a journey continued in a second tab is no longer saved from the first', async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  // The first tab begins a journey on the shore.
  await ready(page);
  const shore = await page.locator('#game-canvas').getAttribute('data-region');
  // A second tab takes up a journey that stands somewhere else.
  const lanes = importSave(
    readFileSync('tests/fixtures/saves/v6-living-capernaum.json', 'utf8'),
  ).state;
  expect(displayRegion(lanes)).not.toBe(shore);
  const second = await context.newPage();
  await ready(second, lanes);

  // The first says where the journey went, in a window with one way on and no way round.
  const moved = page.getByRole('alertdialog', { name: 'Continued in another tab' });
  await expect(moved).toBeVisible();
  await expect(moved).toContainText('nothing more is saved from this one');
  await expect(moved.getByRole('button')).toHaveCount(1);
  await expect(moved.getByRole('button', { name: 'Load it here' })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  await expect(moved).toBeVisible();
  await expect(page.locator('#hud')).toHaveAttribute('inert', '');
  // The save line no longer says the journey is saved from here.
  await expect(page.locator('#save-indicator')).toHaveText('Not saved here · open in another tab');
  await expect(second.getByRole('alertdialog')).toHaveCount(0);

  // Leaving the first tab no longer writes its older journey over the second's.
  await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'));
  });
  await page.waitForTimeout(500);
  await second.reload();
  await second.getByRole('button', { name: 'Continue your journey' }).click();
  await expect(second.locator('#game-canvas')).toHaveAttribute(
    'data-region',
    displayRegion(lanes),
    { timeout: 60_000 },
  );
  await settled(second);

  // Loading it in the first tab takes it up from where it now stands, and the second is told.
  await moved.getByRole('button', { name: 'Load it here' }).click();
  await page.getByRole('button', { name: 'Continue your journey' }).click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', displayRegion(lanes), {
    timeout: 60_000,
  });
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(second.getByRole('alertdialog', { name: 'Continued in another tab' })).toBeVisible();
});

test('a second tab left on its title screen does not disturb the first', async ({
  page,
  context,
}) => {
  await ready(page);
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.getByRole('button', { name: 'Continue your journey' })).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(second.getByRole('alertdialog')).toHaveCount(0);
});
