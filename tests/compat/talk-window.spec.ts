import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready } from '../helpers/connection-browser';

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
