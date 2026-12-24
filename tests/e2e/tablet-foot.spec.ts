import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * On a tablet held sideways the list of what is within reach stood in the middle of the screen,
 * over the traveler and the landing they were working at, and a notice above it covered more.
 */
test('on a sideways tablet the list and the notice leave the traveler in sight', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'A touch screen as wide as a desktop');
  const save = await readFile('tests/fixtures/saves/v11-landing-observed.json', 'utf8');
  for (const [width, height] of [
    [1180, 820],
    [1024, 768],
  ] as const) {
    await page.setViewportSize({ width, height });
    await ready(page, parseSave(JSON.parse(save)).state);
    await dismiss(page);
    await settled(page);
    const tray = page.locator('#action-tray');
    const notice = page.locator('#toast');
    await expect(tray).toBeVisible();
    await expect(notice).toBeVisible();
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const box = (query: string) => {
              const node = document.querySelector<HTMLElement>(query);
              return node && node.offsetHeight > 0 ? node.getBoundingClientRect() : undefined;
            };
            const list = box('#action-tray');
            const note = box('#toast');
            const camera = box('.camera-controls');
            if (!list || !note || !camera) return 'not drawn yet';
            const meets = (query: string) => {
              const other = box(query);
              return (
                !!other &&
                note.left < other.right &&
                note.right > other.left &&
                note.top < other.bottom &&
                note.bottom > other.top
              );
            };
            return {
              // The camera keeps the traveler near the middle.
              middleClear: list.left > innerWidth / 2 + 40,
              underCamera: list.top >= camera.bottom,
              noticeAtFoot: innerHeight - note.bottom <= 24,
              noticeMeets: ['#action-tray', '.control-hints', '.traveler-card'].filter(meets),
            };
          }),
        { message: `${width}×${height}` },
      )
      .toEqual({ middleClear: true, underCamera: true, noticeAtFoot: true, noticeMeets: [] });
    // The last of the list is still in reach where it has to scroll.
    const last = tray.locator('button').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 0.95 });
  }
});
