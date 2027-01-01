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

/**
 * In the Chapter I transcript the reference link and each source line are flex rows; wrapping
 * the reference split their text into separate items, so the row's gap opened a wide space
 * inside "Luke 5:1–11 · World English Bible" and after "WEB ·".
 */
test('a reference kept whole leaves its line’s spacing as it was', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The spacing is the same in every frame');
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8')),
  ).state;
  await ready(page, state);
  await page.getByRole('button', { name: 'Read transcript', exact: true }).click();
  const lines = page.locator('#overlay :is(.source-link, .transcript .caption-source)', {
    has: page.locator('.scripture-ref'),
  });
  await expect(lines).not.toHaveCount(0);
  for (const line of await lines.all()) {
    // The reference sits in the same run as the words before it, a single space away.
    const gap = await line
      .locator('.scripture-ref')
      .first()
      .evaluate((reference) => {
        const range = document.createRange();
        const before = reference.previousSibling;
        if (!before) return 0;
        range.selectNodeContents(before);
        const end = range.getClientRects();
        return reference.getBoundingClientRect().left - end[end.length - 1]!.right;
      });
    expect(gap, (await line.textContent()) ?? '').toBeLessThan(3);
    const after = await line
      .locator('.scripture-ref')
      .first()
      .evaluate((reference) => {
        const next = reference.nextSibling;
        if (!next || !next.textContent?.trim()) return 0;
        const range = document.createRange();
        range.selectNodeContents(next);
        const [start] = range.getClientRects();
        return start!.left - reference.getBoundingClientRect().right;
      });
    expect(after, (await line.textContent()) ?? '').toBeLessThan(3);
  }
});
