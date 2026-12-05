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
