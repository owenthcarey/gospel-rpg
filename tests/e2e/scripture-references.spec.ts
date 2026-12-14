import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready } from '../helpers/connection-browser';

/** The journey recap broke "Mark 4:35–41" with "Mark" at a line's end and the verses below. */
test('every window keeps a Scripture reference on one line', async ({ page }) => {
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v9-cove-berthed.json', 'utf8')),
  ).state;
  await ready(page, state);
  await dismiss(page);
  const whole = async () => {
    const references = page.locator('#overlay .scripture-ref');
    await expect(references).not.toHaveCount(0);
    for (const reference of await references.all()) {
      if (!(await reference.isVisible())) continue;
      const lines = await reference.evaluate((node) => {
        const tops = new Set([...node.getClientRects()].map((rect) => Math.round(rect.top)));
        return tops.size;
      });
      expect(lines, (await reference.textContent()) ?? '').toBe(1);
    }
  };
  await page.locator('.toolbar [data-action="journal"]').click();
  await whole();
  await page.locator('.journey-tools [data-action="recap"]').click();
  await expect(page.locator('#overlay')).toContainText('Your journey so far');
  await whole();
  await expect(page.locator('#overlay .scripture-ref', { hasText: 'Mark 4:35–41' })).toHaveCount(1);
});
