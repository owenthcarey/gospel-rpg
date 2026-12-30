import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, holdNotices, ready, settled, visit } from '../helpers/connection-browser';

/**
 * A notice in a window stands above its footer and takes its room from the page. When it left a
 * page scrolled to its foot, the page slid down by the notice's height: a tap meant for Export
 * fell on the save slot above it. Hosted runs met it as a save export that never downloaded. The
 * guide's button stands at the foot now.
 */
test('a window scrolled to its foot stays put when its notice leaves', async ({ page }) => {
  // Short enough that Settings scrolls in the desktop frame as it does on a phone.
  const size = page.viewportSize()!;
  if (size.width > size.height) await page.setViewportSize({ width: 1024, height: 600 });
  await ready(page);
  await settled(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  const body = page.locator('#overlay .panel > .panel-body');
  const toast = page.locator('#toast');
  const guide = page.locator('#overlay button[data-action="help"]');
  await page.locator('#overlay [data-action="save-slot"]').first().click();
  await expect(toast).toBeVisible();
  // The notice stands in the window, between the page and its footer.
  expect(await toast.evaluate((node) => node.parentElement?.matches('.panel'))).toBe(true);
  const noticeHeight = (await toast.boundingBox())!.height;
  await body.evaluate((node) => (node.scrollTop = node.scrollHeight));
  const foot = await body.evaluate((node) => node.scrollTop);
  expect(foot, 'Settings scrolls').toBeGreaterThan(noticeHeight);
  const before = (await guide.boundingBox())!;
  await expect(toast).toBeHidden({ timeout: 15_000 });
  // The page has its room back and has not moved under the pointer.
  const after = (await guide.boundingBox())!;
  expect(Math.abs(after.y - before.y), 'the button stays where it was').toBeLessThanOrEqual(1);
  expect(await body.evaluate((node) => node.scrollTop)).toBeCloseTo(foot, 0);
  // So a press where the button was still finds it.
  const pressed = await page.evaluate(
    ([x, y]) =>
      document.elementFromPoint(x!, y!)?.closest<HTMLElement>('[data-action]')?.dataset.action,
    [before.x + before.width / 2, before.y + before.height / 2],
  );
  expect(pressed).toBe('help');
  // The blank the notice left closes as the reader scrolls up, the page moving by the scroll
  // alone, and is gone once they have scrolled past it.
  const blank = await body.evaluate((node) => parseFloat(node.style.paddingBottom));
  expect(blank).toBeGreaterThan(noticeHeight / 2);
  await body.evaluate((node) => (node.scrollTop -= 30));
  await expect.poll(async () => Math.round((await guide.boundingBox())!.y - after.y)).toBe(30);
  await expect
    .poll(() => body.evaluate((node) => parseFloat(node.style.paddingBottom)))
    .toBeCloseTo(blank - 30, 0);
  await body.evaluate((node) => (node.scrollTop = 0));
  await expect.poll(() => body.evaluate((node) => node.style.paddingBottom)).toBe('');
  await body.evaluate((node) => (node.scrollTop = node.scrollHeight));
  await expect
    .poll(() => body.evaluate((node) => node.scrollTop))
    .toBeLessThan(foot - noticeHeight / 2);
});

/**
 * A notice in a window takes a row of the reading for at least 4.8 seconds, a third of the
 * page on a phone held sideways, and nothing put it away sooner. A tap or click on it does.
 */
test('a tap on a window’s notice puts it away, and the window stays as it was', async ({
  page,
}) => {
  await ready(page);
  await settled(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  const body = page.locator('#overlay .panel > .panel-body');
  const toast = page.locator('#toast');
  const save = page.locator('#overlay [data-action="save-slot"]').first();
  await save.click();
  await expect(toast).toContainText('Your journey has been saved to Journey 1.');
  await expect(toast).toHaveCSS('cursor', 'pointer');
  await body.evaluate((node) => (node.scrollTop = node.scrollHeight));
  const foot = await body.evaluate((node) => node.scrollTop);
  const exportButton = page.locator('#overlay button[data-action="export"]');
  const before = (await exportButton.boundingBox())!;
  await save.focus();
  const shown = Date.now();
  await toast.click();
  await expect(toast).toBeHidden({ timeout: 1000 });
  expect(Date.now() - shown, 'well inside the notice’s own time').toBeLessThan(3000);
  // The press took nothing from the keyboard, and the page did not slide under the pointer.
  await expect(save).toBeFocused();
  expect(Math.abs((await exportButton.boundingBox())!.y - before.y)).toBeLessThanOrEqual(1);
  expect(await body.evaluate((node) => node.scrollTop)).toBeCloseTo(foot, 0);
  // Its words are still among the chat's messages.
  expect(await page.locator('.chat-log').textContent()).toContain(
    'Your journey has been saved to Journey 1.',
  );
  // Out in the world a notice is laid over the ground and is never in the way of a click.
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay .panel')).toHaveCount(0);
  expect(await toast.evaluate((node) => getComputedStyle(node).pointerEvents)).toBe('none');
});

/**
 * A conversation keeps the row its opening notice stood in, blank, so that its answers stay under
 * the pointer. Kept in a smaller window too, it was room that the speech there went without.
 */
test('the blank a notice leaves in a conversation is gone once the window changes size', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A desktop window');
  await page.setViewportSize({ width: 1280, height: 720 });
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v6-living-capernaum.json', 'utf8'));
  await ready(page, parseSave(save).state);
  await visit(page, 'ruth');
  const body = page.locator('.conversation-context > .panel-body');
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const blank = () => body.evaluate((node) => parseFloat(node.style.paddingBottom) || 0);
  await expect.poll(blank).toBeGreaterThan(20);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(blank).toBe(0);
  // The answers stand on the foot of the page, as they do in a window opened at that size.
  const under = await body.evaluate((node) => {
    const answers = [...node.querySelectorAll<HTMLElement>('.context-actions')];
    const shown = answers.find((list) => list.offsetHeight > 0)!;
    return node.getBoundingClientRect().bottom - shown.getBoundingClientRect().bottom;
  });
  expect(under).toBeLessThanOrEqual(12);
});

/**
 * Safari leaves a pressed button without the focus, and so does a press by voice. Pressed at the
 * foot of the page, a song not heard yet went under the very notice that answered it; and where
 * something further up still held the focus, the page leapt back to that instead.
 */
test('a button pressed without taking the focus stays in sight above its notice', async ({
  page,
}) => {
  // Too narrow for the chatbox, which answers instead where there is one.
  const size = page.viewportSize()!;
  if (size.width > size.height) await page.setViewportSize({ width: 960, height: 600 });
  await ready(page);
  await settled(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  const toast = page.locator('#toast');
  await expect(toast).toBeHidden({ timeout: 15_000 });
  const song = page.locator('#overlay [data-action="music-locked"]').last();
  const place = () =>
    song.evaluate((node) => {
      const own = node.getBoundingClientRect();
      const page = node.closest('.panel-body')!.getBoundingClientRect();
      return { above: own.top - page.top, below: page.bottom - own.bottom };
    });
  await page.locator('#overlay .panel-header button').first().focus();
  await page.locator('#overlay .panel-body button').first().focus();
  // The song stands whole on the last line of the page.
  await song.evaluate((node) => {
    const body = node.closest('.panel-body')!;
    body.scrollTop += node.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
  });
  expect(Math.abs((await place()).below)).toBeLessThanOrEqual(1);
  await song.evaluate((node: HTMLElement) => node.click());
  await expect(toast).toBeVisible();
  await expect(toast).toContainText('You have not heard this music yet');
  const { above, below } = await place();
  expect(above, 'the song is not above the page').toBeGreaterThanOrEqual(-1);
  expect(below, 'the song is not under its notice').toBeGreaterThanOrEqual(-1);
});

/**
 * The map just fits its window. A notice's row gave the page a scrollbar for as long as it stood,
 * and as it left, the list of places moved across by the bar's width, out from under the pointer.
 * A hosted run met it as a press on the list's own arrow that fell beside it.
 */
test('a list beside the map does not move across when the window’s notice leaves', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A touch screen’s bars take no room');
  await page.setViewportSize({ width: 1280, height: 720 });
  await holdNotices(page);
  await ready(page);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="map"]').click();
  const toast = page.locator('#overlay .panel > #toast');
  await expect(toast).toBeVisible();
  const measured = () =>
    page.evaluate(() => {
      const list = document.querySelector<HTMLElement>('#overlay .map-destinations')!;
      const body = list.closest<HTMLElement>('.panel-body')!;
      return {
        left: list.offsetLeft,
        width: list.offsetWidth,
        page: body.clientWidth,
        over: body.scrollHeight > body.clientHeight,
      };
    });
  const { over, ...beside } = await measured();
  expect(over, 'the notice takes room the page needs').toBe(true);
  // What lies behind the notice can still be scrolled to.
  const body = page.locator('#overlay .panel > .panel-body');
  await body.evaluate((node) => (node.scrollTop = node.scrollHeight));
  expect(await body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await body.evaluate((node) => (node.scrollTop = 0));
  await toast.click();
  await expect(toast).toBeHidden();
  expect(await measured()).toEqual({ ...beside, over: false });
  // A window with more to read than it holds has its bar with a notice or without one.
  await page.getByRole('button', { name: 'Journey map' }).click();
  await expect
    .poll(() => body.evaluate((node: HTMLElement) => node.offsetWidth - node.clientWidth))
    .toBe(16);
});
