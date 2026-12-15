import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { ready } from '../helpers/connection-browser';

/** Visible lines of the reading that its fold cuts through, as the reading stands now. */
const cutLines = (page: Page) =>
  page.evaluate(() => {
    const reading = document.querySelector<HTMLElement>('#scene-controls .scene-reading')!;
    const fold = reading.getBoundingClientRect().top + reading.clientTop + reading.clientHeight;
    const walker = document.createTreeWalker(reading, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const cut: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (!node.textContent!.trim() || parent.closest('.sr-only') || !parent.checkVisibility())
        continue;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects())
        if (rect.width && rect.top < fold - 1 && rect.bottom > fold + 1)
          cut.push(node.textContent!.trim().slice(0, 40));
    }
    return cut;
  });

/**
 * On a phone a scene's reading ran out through the middle of the Scripture's first line, its
 * letters sliced above the cue that says the Scripture is below.
 */
test('a scene’s reading stops between two lines on a phone', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'A phone’s short reading.');
  for (const fixture of ['v7-nain-checkpoint', 'v9-storm-waking']) {
    const save = await readFile(`tests/fixtures/saves/${fixture}.json`, 'utf8');
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page, parseSave(JSON.parse(save)).state);
    const reading = page.locator('#scene-controls .scene-reading');
    await expect(reading).toBeVisible();
    await expect(page.locator('#scene-controls .scene-more')).toBeVisible();
    await expect.poll(() => cutLines(page), { message: fixture }).toEqual([]);
    // Turned on its side and back, the reading still ends on a whole line.
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => cutLines(page), { message: `${fixture} held wide` }).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => cutLines(page), { message: `${fixture} upright again` }).toEqual([]);
  }
});
