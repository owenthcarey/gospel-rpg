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
    [1366, 1024],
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

/** Upright, a story scene stands in the middle, but its words were set against the right edge. */
test('on an upright tablet a scene’s words stand in the middle, under the scene', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'A tablet');
  await page.setViewportSize({ width: 820, height: 1180 });
  const save = await readFile('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  const leaf = page.locator('.scene-controls');
  await expect(leaf).toBeVisible();
  for (const [width, height] of [
    [820, 1180],
    [768, 1024],
    [835, 1194],
    // Two apps side by side on a tablet, where its links also took a second row.
    [694, 1024],
    [641, 960],
    [690, 600],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        async () => {
          const box = (await leaf.boundingBox())!;
          return Math.abs(box.x - (width - box.x - box.width)) <= 1.5;
        },
        { message: `${width}×${height}` },
      )
      .toBe(true);
    await expect
      .poll(
        () =>
          leaf
            .locator('.scene-secondary button')
            .evaluateAll(
              (links) =>
                new Set(links.map((link) => Math.round(link.getBoundingClientRect().top))).size,
            ),
        { message: `rows of links at ${width}×${height}` },
      )
      .toBe(1);
  }
});

/** Larger words were held to less height than the ordinary ones, and their last row was hidden. */
test('beside a scene on a sideways tablet, large words have room to be read whole', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'A tablet');
  await page.setViewportSize({ width: 1180, height: 820 });
  const save = await readFile('tests/fixtures/saves/v5-interrupted-roof.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await expect(page.locator('.scene-controls')).toBeVisible();
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15000 });
  await page.evaluate(() => {
    document.documentElement.dataset.textSize = 'large';
  });
  await expect
    .poll(() =>
      page
        .locator('.scene-reading')
        .evaluate((reading) => reading.scrollHeight - reading.clientHeight),
    )
    .toBeLessThanOrEqual(1);
});

/** The reading panel can rise nearly to the top bar, and a notice in the middle lay over it. */
test('on a sideways tablet a notice keeps to the scene beside its words', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'A tablet');
  await page.setViewportSize({ width: 1180, height: 820 });
  const save = await readFile('tests/fixtures/saves/v5-interrupted-roof.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await expect(page.locator('.scene-controls')).toBeVisible();
  for (const [width, height] of [
    [1180, 820],
    [1024, 768],
  ] as const) {
    await page.setViewportSize({ width, height });
    const gap = () =>
      page.evaluate(() => {
        // The notice is shown afresh each time, so its fading does not hurry the measuring.
        const notice = document.querySelector<HTMLElement>('#toast')!;
        notice.hidden = false;
        const words = document.querySelector('.scene-controls')!.getBoundingClientRect();
        const box = notice.getBoundingClientRect();
        return box.width > 200 && box.left >= 0 && box.right <= words.left;
      });
    await expect.poll(gap, { message: `${width}×${height}` }).toBe(true);
  }
});

/** The title card hid its last button there, and "More below" was set half a screen too low. */
test('on a sideways tablet the title card shows its last button, or says where it is', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'A tablet');
  await page.setViewportSize({ width: 1024, height: 768 });
  const save = await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.reload();
  const card = page.locator('.welcome-card');
  await expect(card.locator('.welcome-recap')).toBeVisible({ timeout: 60_000 });
  await expect(card.locator('.welcome-saves')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.welcome-more')).toBeHidden();
  await card.getByText('Where you left off').click();
  await expect(page.locator('.welcome-more')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.welcome-more')).toHaveText('More below ↓');
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
});

/** A large tablet was told to right-drag, and "Tap a name to speak." beside it broke in half. */
test('the foot of a large tablet names a gesture a finger has, each on one line', async ({
  page,
  isMobile,
}) => {
  const save = await readFile('tests/fixtures/saves/v11-landing-north.json', 'utf8');
  // With a mouse, the row that names a gesture is a window's too short for the chatbox.
  await page.setViewportSize(
    isMobile ? { width: 1366, height: 1024 } : { width: 1366, height: 550 },
  );
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  const hints = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.control-hints > span:not(.chat-filters)')]
        .filter((hint) => hint.offsetHeight > 0)
        .map((hint) => ({ said: hint.innerText.trim(), oneLine: hint.offsetHeight < 20 })),
    );
  if (isMobile)
    await expect.poll(hints).toEqual([
      { said: 'Tap a name to speak.', oneLine: true },
      { said: 'Two fingers to look', oneLine: true },
    ]);
  else await expect.poll(async () => (await hints()).at(-1)?.said).toBe('Right-drag to look');
});
