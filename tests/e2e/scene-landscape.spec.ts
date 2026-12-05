import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { ready } from '../helpers/connection-browser';

/**
 * Held wide, a phone gave a Gospel scene's reading panel a two-line title, a roomy frame and a
 * 29px reading area: one line of the narration, with the scripture out of sight. The import
 * notice also lay across the scene's title.
 */
test('a phone held wide keeps a scene’s words in reading room beside the world', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'A phone held wide is a touch layout.');
  const save = await readFile('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8');
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, parseSave(JSON.parse(save)).state);
  const panel = page.locator('#scene-controls');
  await expect(panel).toBeVisible();
  // The smallest phones held wide once left the words a 9px strip.
  for (const { width, height, room } of [
    { width: 844, height: 390, room: 90 },
    { width: 568, height: 320, room: 50 },
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          panel.evaluate((node) => {
            const title = node.querySelector('.scene-heading h1')!;
            return Math.round(
              title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight),
            );
          }),
        { message: `title lines at ${width}×${height}` },
      )
      .toBe(1);
    const reading = await panel.evaluate(
      (node) => node.querySelector('.scene-reading')!.clientHeight,
    );
    expect(reading, `reading room at ${width}×${height}`).toBeGreaterThanOrEqual(room);
    const clear = await page.evaluate(() => {
      const toast = document.querySelector<HTMLElement>('#toast')!;
      if (toast.hidden) return true;
      const notice = toast.getBoundingClientRect();
      const scene = document.querySelector('#scene-controls')!.getBoundingClientRect();
      return notice.right <= scene.left || notice.top >= scene.bottom;
    });
    expect(clear, `the notice stays beside the scene panel at ${width}×${height}`).toBe(true);
  }
});
