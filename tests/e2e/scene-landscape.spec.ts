import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, holdNotices, ready, settled, visit } from '../helpers/connection-browser';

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

/**
 * In large text a scene rises nearly to the menus on a small upright window, and a notice stood
 * across its heading.
 */
test('a notice clears a scene’s heading in large text', async ({ page, isMobile }) => {
  const save = await readFile('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8');
  await holdNotices(page);
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.getByRole('button', { name: 'Settings and saves' }).first().click();
  await page.locator('[data-setting="textSize"]').selectOption('large');
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay .panel')).toHaveCount(0);
  await expect(page.locator('#scene-controls')).toBeVisible();
  for (const [width, height] of isMobile
    ? ([
        [360, 640],
        [390, 844],
      ] as const)
    : ([
        [641, 640],
        [700, 720],
        [768, 800],
        [834, 1133],
      ] as const)) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const toast = document.querySelector<HTMLElement>('#toast')!;
            const notice = toast.getBoundingClientRect();
            const scene = document.querySelector('#scene-controls')!.getBoundingClientRect();
            const menus = document.querySelector('.topbar .toolbar')!.getBoundingClientRect();
            return toast.offsetHeight > 0 && notice.top >= menus.bottom
              ? Math.max(0, notice.bottom - scene.top)
              : 'not beneath the menus';
          }),
        `${width}×${height}`,
      )
      .toBe(0);
  }
});

/**
 * Held upright, a phone gave the scene's three quiet choices two rows, "Return to the house"
 * alone on the second. The words kept 137px at 390px wide and 77px at 320px.
 */
test('a phone held upright gives a scene’s choices one row and its words the rest', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'A phone held upright is a touch layout.');
  const save = await readFile('tests/fixtures/saves/v5-interrupted-roof.json', 'utf8');
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, parseSave(JSON.parse(save)).state);
  const panel = page.locator('#scene-controls');
  await expect(panel).toBeVisible();
  for (const { width, height, room } of [
    { width: 390, height: 844, room: 175 },
    { width: 320, height: 568, room: 120 },
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => panel.evaluate((node) => node.querySelector('.scene-reading')!.clientHeight), {
        message: `reading at ${width}×${height}`,
        timeout: 15_000,
      })
      .toBeGreaterThanOrEqual(room);
    const choices = await panel.locator('.scene-secondary button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const box = button.getBoundingClientRect();
        return {
          top: Math.round(box.top),
          height: Math.round(box.height),
          cut: button.scrollWidth > button.clientWidth || button.scrollHeight > button.clientHeight,
        };
      }),
    );
    expect(choices).toHaveLength(3);
    expect(new Set(choices.map((choice) => choice.top)).size, `rows at ${width}px`).toBe(1);
    expect(choices.every((choice) => choice.height >= 44 && !choice.cut)).toBe(true);
  }
});

/**
 * A replay's four links wrapped by themselves, and in a panel beside the scene "Return to your
 * journey" stood alone on a second row.
 */
test('a replay’s four links stand in one row or in pairs', async ({ page, isMobile }) => {
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1366, height: 768 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.locator('.panel button', { hasText: 'Replay Gospel scenes' }).first().click();
  await page.locator('.replay-library button[data-value^="lake:"]').nth(1).click();
  const links = page.locator('.scene-secondary button');
  await expect(links).toHaveCount(4, { timeout: 30_000 });
  for (const [width, height, rows] of isMobile
    ? ([
        [390, 844, 2],
        [768, 1024, 1],
        [1024, 768, 2],
      ] as const)
    : ([
        [1024, 768, 2],
        [1120, 630, 2],
        [1180, 800, 1],
        [1366, 768, 1],
      ] as const)) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          links.evaluateAll((nodes) => {
            const counts = new Map<number, number>();
            for (const node of nodes) {
              const row = Math.round(node.getBoundingClientRect().top / 8);
              counts.set(row, (counts.get(row) ?? 0) + 1);
            }
            return [...counts.values()];
          }),
        { message: `${width}×${height}` },
      )
      .toEqual(rows === 1 ? [4] : [2, 2]);
  }
});

// A window a pixel taller than the shortest phone's fell to one line of an account, and to half a
// button of the work, while most of it showed the ground behind.
test('a short window keeps lines of an account and a button of the work', async ({ page }) => {
  const open = async (name: string) => {
    const save = await readFile(`tests/fixtures/saves/${name}.json`, 'utf8');
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page, parseSave(JSON.parse(save)).state);
  };
  const room = async (width: number, height: number, selector: string, least: number) => {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => page.locator(selector).evaluate((node) => node.clientHeight), {
        message: `${selector} at ${width}×${height}`,
        timeout: 15_000,
      })
      .toBeGreaterThanOrEqual(least);
  };
  await holdNotices(page);
  await open('v5-interrupted-roof');
  await expect(page.locator('#scene-controls')).toBeVisible();
  await expect(page.locator('#toast')).toBeVisible();
  for (const [width, height, least] of [
    [390, 421, 80],
    [520, 480, 100],
    [694, 541, 120],
  ] as const) {
    await room(width, height, '.scene-reading', least);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const notice = document.querySelector('#toast')!.getBoundingClientRect();
          const title = document.querySelector('.scene-heading h1')!.getBoundingClientRect();
          return (
            Math.min(notice.right, title.right) - Math.max(notice.left, title.left) <= 0 ||
            Math.min(notice.bottom, title.bottom) - Math.max(notice.top, title.top) <= 0
          );
        }),
      )
      .toBe(true);
  }
  await open('v8-channel-prepared');
  await dismiss(page);
  await visit(page, 'channel-turn');
  await expect(page.locator('.work-panel')).toBeVisible();
  await room(390, 421, '.work-body', 110);
  await room(600, 480, '.work-body', 110);
  // And a small phone, between its browser's bars, where three supplies were cut through.
  await room(375, 553, '.work-body', 150);
});
