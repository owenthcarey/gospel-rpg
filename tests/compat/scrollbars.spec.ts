import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

// The pixel too many that brought the bar is a rounding of a plain screen's.
test.use({ deviceScaleFactor: 1 });

/** Safari's engine stood a bar along the foot of a low talk, with nothing sideways to scroll to. */
test('a low talk has no bar along its foot', async ({ page }) => {
  await page.setViewportSize({ width: 1001, height: 560 });
  const save = await readFile('tests/fixtures/saves/v9-across-the-lake-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page.getByRole('button', { name: 'Open local map', exact: true }).click();
  await page.locator('.map-destinations [data-value="home-shore"]').click();
  const answers = page.locator('.conversation-context .home-encounter > .context-actions');
  await expect(answers.locator('button').first()).toBeVisible();
  const body = page.locator('.conversation-context .panel-body');
  await expect
    .poll(() =>
      body.evaluate((node: HTMLElement) => {
        const { borderTopWidth, borderBottomWidth } = getComputedStyle(node);
        return {
          scrolls: node.scrollHeight > node.clientHeight,
          bar: Math.round(
            node.offsetHeight -
              node.clientHeight -
              parseFloat(borderTopWidth) -
              parseFloat(borderBottomWidth),
          ),
        };
      }),
    )
    .toEqual({ scrolls: true, bar: 0 });
});

/** A list of what is within reach kept the width it had without its scrollbar, and ran under it. */
test('a scrolling list of what is within reach gives way to its scrollbar', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 560 });
  const save = await readFile('tests/fixtures/saves/v8-resting-place-unfinished.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  await dismiss(page);
  await settled(page);
  const tray = page.locator('#action-tray');
  await expect(tray.locator('button').first()).toBeVisible();
  await expect
    .poll(() =>
      tray.evaluate((list) => ({
        scrolls: list.scrollHeight > list.clientHeight,
        under: list.scrollWidth - list.clientWidth,
      })),
    )
    .toEqual({ scrolls: true, under: 0 });
});
