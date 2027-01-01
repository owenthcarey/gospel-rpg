import { test, expect, type Page } from '@playwright/test';
import { newGame } from '../../src/game/types';
import { ready, visit } from '../helpers/connection-browser';

/** The entrance animations playing on the open window's backdrop and surface. */
const entrances = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a instanceof CSSAnimation && a.playState === 'running')
      .map((a) => (a.effect as KeyframeEffect).target as Element)
      .filter((target) => target.parentElement?.id === 'overlay')
      .map((target) => target.className),
  );

/**
 * Switching a journal tab or answering in a conversation rebuilt the open window, which then
 * faded and rose in again from nothing, blinking with every click.
 */
test('an open window redraws in place and only plays its entrance when it opens', async ({
  page,
}) => {
  await ready(page, newGame());
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/overlay-redrawn/);
  await page.locator('[data-action="journal-category"][data-value="people"]').first().click();
  await expect(page.locator('#overlay')).toHaveClass(/overlay-redrawn/);
  expect(await entrances(page)).toEqual([]);

  await visit(page, 'simon');
  await expect(page.locator('#overlay')).not.toHaveClass(/overlay-redrawn/);
  await page.locator('.dialogue-choices button').nth(1).click();
  await expect(page.locator('#overlay')).toHaveClass(/overlay-redrawn/);
  expect(await entrances(page)).toEqual([]);
});

/**
 * One window opened in another's place took the dimming away with the old one and brought it in
 * again with the new, so the world flashed bright between them.
 */
test('a window opened in another’s place keeps the world dim', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, newGame());
  const title = page.locator('#overlay #panel-title');
  const overlay = page.locator('#overlay');
  await page.keyboard.press('j');
  await expect(title).toHaveText('A traveler’s journal');
  await expect(overlay).not.toHaveClass(/overlay-redrawn/);
  await page.keyboard.press('m');
  await expect(title).not.toHaveText('A traveler’s journal');
  await expect(overlay).toHaveClass(/overlay-redrawn/);
  expect(await entrances(page)).toEqual([]);
  if (isMobile) return;
  // The docked satchel leaves the world bright, so a window opened after it comes in as usual.
  await page.keyboard.press('Escape');
  await page.keyboard.press('i');
  await expect(page.locator('#overlay .satchel-surface')).toBeVisible();
  await page.keyboard.press('j');
  await expect(title).toHaveText('A traveler’s journal');
  await expect(overlay).not.toHaveClass(/overlay-redrawn/);
});
