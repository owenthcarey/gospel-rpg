import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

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

/** A list of what is within reach kept the width it had without its scrollbar, and ran under it. */
test('a scrolling list of what is within reach gives way to its scrollbar', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 560 });
  const save = await readFile('tests/fixtures/saves/v8-resting-place-unfinished.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await page.evaluate(() => (document.documentElement.dataset.textSize = 'large'));
  await dismiss(page);
  await settled(page);
  const tray = page.locator('#action-tray');
  await expect(tray.locator('button').first()).toBeVisible();
  await expect
    .poll(() =>
      tray.evaluate((list) => ({
        scrolls: list.scrollHeight > list.clientHeight,
        under: list.scrollWidth - list.clientWidth,
      })),
    )
    .toEqual({ scrolls: true, under: 0 });
});

/** Safari keeps no room beside a short page for the bar of a long one, so the tabs moved across. */
test('the journal’s tabs stand still, and a page with nothing to scroll shows no bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  // A notice in the window would take a row of the short page.
  await expect(page.locator('#toast')).toBeHidden();
  await page.locator('.toolbar [data-action="journal"]').click();
  const body = page.locator('#overlay .panel-body');
  const turned = async (name: string) => {
    const tab = page.locator(`#overlay .journal-categories [data-value="${name}"]`);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    const window = await body.evaluate((node) => {
      const { right, top, height } = node.getBoundingClientRect();
      return {
        tabs: [...node.querySelectorAll<HTMLElement>('.journal-categories button')].map((tab) => [
          tab.offsetLeft,
          tab.offsetWidth,
        ]),
        long: node.scrollHeight > node.clientHeight,
        strip: { x: right - 14, y: top + 1, width: 12, height: height - 2 },
      };
    });
    /** The darkest there is where the bar stands. */
    const png = (await page.screenshot({ clip: window.strip })).toString('base64');
    const darkest = await page.evaluate(async (data) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const canvas = document.createElement('canvas');
      canvas.width = picture.width;
      canvas.height = picture.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(picture, 0, 0);
      const { data: drawn } = context.getImageData(0, 0, canvas.width, canvas.height);
      return drawn.reduce((least, part, at) => (at % 4 === 0 ? Math.min(least, part) : least), 255);
    }, png);
    return { ...window, darkest };
  };
  const stories = await turned('stories');
  const places = await turned('places');
  expect([stories.long, places.long], 'a long page and a short one').toEqual([true, false]);
  expect(places.tabs).toEqual(stories.tabs);
  expect(places.darkest, 'bare parchment beside the short page').toBeGreaterThan(130);
});
