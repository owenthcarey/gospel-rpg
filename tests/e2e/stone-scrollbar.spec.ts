import { expect, test, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled, visit } from '../helpers/connection-browser';

/**
 * The stone scrollbar was drawn with an arrow at each end that no browser showed, and windows had
 * a flat strip of their own. A press where an arrow stands paged the reading by its whole height.
 */
test('windows and lists scroll on one stone bar, by the arrows at its ends', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A touch screen scrolls by the page itself');
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  const pressed = async (list: Locator) => {
    await expect(list).toBeVisible();
    const bar = await list.evaluate((node: HTMLElement) => {
      const box = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const [left, right] = [style.borderLeftWidth, style.borderRightWidth].map(parseFloat);
      return {
        width: node.offsetWidth - node.clientWidth - left! - right!,
        middle: box.right - right! - 8,
        top: box.top + node.clientTop,
        foot: box.top + node.clientTop + node.clientHeight,
      };
    });
    const at = () => list.evaluate((node) => node.scrollTop);
    await page.mouse.click(bar.middle, bar.foot - 8);
    await expect.poll(at).toBeGreaterThan(0);
    // A page's worth would still be on its way.
    await page.waitForTimeout(400);
    const down = await at();
    await page.mouse.click(bar.middle, bar.top + 8);
    await expect.poll(at).toBe(0);
    return { width: bar.width, line: down <= 60 };
  };
  // A bar asked for as thin is the system's own, of another width on every system.
  await expect(page.locator('#quest-card')).toHaveCSS('scrollbar-width', 'auto');
  await page.locator('.toolbar [data-action="settings"]').click();
  const window = page.locator('#overlay .panel-body');
  expect(await pressed(window), 'a window').toEqual({ width: 16, line: true });
  await page.keyboard.press('Escape');
  await page.locator('.toolbar [data-action="map"]').click();
  const places = page.locator('.map-destinations');
  expect(await pressed(places), 'a list of places').toEqual({ width: 16, line: true });
});

/** Each stood behind a scrollbar as long as itself, for the sake of less than a line. */
test('a short talk and a short scene are read without scrolling', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone reads both on its own fold');
  const open = async (name: string) =>
    ready(
      page,
      parseSave(JSON.parse(await readFile(`tests/fixtures/saves/${name}.json`, 'utf8'))).state,
    );
  const past = (reading: Locator) =>
    expect.poll(() => reading.evaluate((node) => node.scrollHeight - node.clientHeight));
  await page.setViewportSize({ width: 1001, height: 560 });
  await open('v8-living-galilee-complete');
  await dismiss(page);
  await settled(page);
  await visit(page, 'neri');
  for (const [width, height] of [
    [1001, 560],
    [1024, 600],
  ] as const) {
    await page.setViewportSize({ width, height });
    await past(page.locator('.conversation-context .panel-body')).toBe(0);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await open('v5-interrupted-roof');
  await settled(page);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  await past(page.locator('.scene-reading')).toBe(0);
});

/**
 * A page with a bar is narrower by the bar's width than one without. Turning between the two moved
 * the journal's and the map's tabs across, out from under the pointer that had just pressed them.
 */
test('the tabs of the journal and the map stand still as their pages turn', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A touch screen’s bars take no room');
  // Tall enough for the local map and too short for the journey map.
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  // A notice in the window would take a row of the short pages.
  await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
  const body = page.locator('#overlay .panel-body');
  /** Each tab's place across the window, and whether the page under them has more to read. */
  const measured = (tabs: string) =>
    body.evaluate(
      (node, tabs) => ({
        tabs: [...node.querySelectorAll<HTMLElement>(`${tabs} button`)].map((tab) => [
          tab.offsetLeft,
          tab.offsetWidth,
        ]),
        long: node.scrollHeight > node.clientHeight,
      }),
      tabs,
    );
  await page.locator('.toolbar [data-action="map"]').click();
  await expect(page.locator('#overlay .map-destinations')).toBeVisible();
  const local = await measured('.map-tabs');
  await page.getByRole('button', { name: 'Journey map' }).click();
  await expect(page.locator('#overlay .journey-atlas-surface')).toBeVisible();
  const journey = await measured('.map-tabs');
  expect(local.tabs).toHaveLength(2);
  expect([local.long, journey.long], 'a short page and a long one').toEqual([false, true]);
  expect(journey.tabs).toEqual(local.tabs);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const turned = async (name: string) => {
    const tab = page.locator(`#overlay [data-action="journal-category"][data-value="${name}"]`);
    await tab.first().click();
    await expect(
      page.locator(`#overlay .journal-categories [data-value="${name}"]`),
    ).toHaveAttribute('aria-pressed', 'true');
    return measured('.journal-categories');
  };
  const stories = await turned('stories');
  const memories = await turned('memories');
  expect(stories.tabs).toHaveLength(5);
  expect([stories.long, memories.long], 'a long page and a short one').toEqual([true, false]);
  expect(memories.tabs).toEqual(stories.tabs);
});

/** In the classic frame a long talk's words and answers ran right up against its scrollbar. */
test('a long talk’s words keep clear of its scrollbar', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A talk docks in the classic frame');
  const save = await readFile('tests/fixtures/saves/v10-way-home-complete.json', 'utf8');
  await page.setViewportSize({ width: 1280, height: 640 });
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await page
    .locator('.world-label[data-value="eliab"]')
    .first()
    .evaluate((label) => (label as HTMLElement).click());
  const talk = page.locator('#overlay .conversation-context');
  await expect(talk).toBeVisible({ timeout: 40_000 });
  const place = await talk.evaluate((node) => {
    const body = node.querySelector<HTMLElement>('.panel-body')!;
    const words = document.createRange();
    words.selectNodeContents(body.querySelector('.panel-lead')!);
    const answer = body.querySelector('.context-actions button')!.getBoundingClientRect();
    const { left, right } = body.getBoundingClientRect();
    return {
      scrolls: body.scrollHeight > body.clientHeight,
      beside: left + body.clientWidth - Math.max(words.getBoundingClientRect().right, answer.right),
      fromEdge: node.getBoundingClientRect().right - right,
    };
  });
  expect(place.scrolls).toBe(true);
  expect(place.beside).toBeGreaterThanOrEqual(16);
  // The bar stands at the window's edge, as the journal's does.
  expect(place.fromEdge).toBeLessThanOrEqual(8);
});
