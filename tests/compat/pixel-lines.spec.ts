import { readFile } from 'node:fs/promises';
import { expect, test, type Locator } from '@playwright/test';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

// On a finer screen a fraction of a pixel is a whole one.
test.use({ deviceScaleFactor: 1 });

/**
 * How much of what a line's letters cover is drawn in their own color rather than a mix of it and
 * what they stand on, which is all of it when they are on whole pixels.
 */
async function solid(line: Locator): Promise<number> {
  await line.scrollIntoViewIfNeeded();
  // Its words alone, without an icon before them.
  const clip = await line.evaluate((node) => {
    const words = [...node.childNodes].find((child) => child.textContent?.trim())!;
    const range = document.createRange();
    range.selectNodeContents(words);
    const { x, y, width, height } = range.getBoundingClientRect();
    return { x: Math.floor(x) - 1, y: Math.floor(y), width: Math.ceil(width) + 2, height };
  });
  const png = (await line.page().screenshot({ clip })).toString('base64');
  return line.evaluate(async (node, data) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${data}`;
    await picture.decode();
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(picture, 0, 0);
    const { data: drawn } = context.getImageData(0, 0, canvas.width, canvas.height);
    const light = (at: number) => drawn[at]! + drawn[at + 1]! + drawn[at + 2]!;
    const ink = getComputedStyle(node)
      .color.match(/\d+/g)!
      .slice(0, 3)
      .reduce((sum, part) => sum + Number(part), 0);
    // The corner is bare. The stone's own grain is nowhere near halfway to the letters.
    const bare = light(0);
    let full = 0;
    let mixed = 0;
    for (let at = 0; at < drawn.length; at += 4) {
      const reach = (light(at) - bare) / (ink - bare);
      if (reach > 0.9) full++;
      else if (reach > 0.3) mixed++;
    }
    return full / Math.max(1, full + mixed);
  }, png);
}

/**
 * A line moved onto the grid by a translation was still drawn at its old fraction in Firefox, so
 * every volume's value and the small print beneath them were smeared across two pixels.
 */
test('lines moved onto the pixel grid are drawn there', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings', exact: true }).click();
  const lines = page.locator('.audio-control output, .soundtrack-note > small');
  await expect(lines).toHaveCount(5);
  for (const line of await lines.all()) await expect.poll(() => solid(line)).toBeGreaterThan(0.9);
});

/** What is centered on a screen of odd width stands on half a pixel, and so did all its words. */
test('words are sharp in what is centered on a screen of odd width', async ({ page }) => {
  await page.setViewportSize({ width: 853, height: 480 });
  const save = await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await settled(page);
  await dismiss(page);
  const hint = page.locator('.control-hints span').filter({ hasText: 'Click to walk' });
  await expect(hint).toBeVisible();
  await expect.poll(() => solid(hint)).toBeGreaterThan(0.9);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const spaces = page.locator('.satchel-capacity span').filter({ hasText: 'spaces used' });
  await expect(spaces).toBeVisible();
  await expect.poll(() => solid(spaces)).toBeGreaterThan(0.9);
});
