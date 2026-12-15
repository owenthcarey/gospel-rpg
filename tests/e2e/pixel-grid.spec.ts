import { expect, test, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready } from '../helpers/connection-browser';

/** How far a label's first glyph sits from a whole pixel; the face is drawn crisply within 0.1. */
const offGrid = (label: Locator) =>
  label.evaluate((node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let text: Node | null;
    while ((text = walker.nextNode()) && !text.textContent?.trim());
    const range = document.createRange();
    range.selectNodeContents(text!);
    const start = range.getBoundingClientRect().left;
    return Math.abs(start - Math.round(start));
  });

/**
 * At 1× the pixel face smeared wherever a centered label started half a pixel in: "Your satchel"
 * over the docked satchel, and "Cheer", "Agree", "Think" and "Shrug" under their emotes.
 */
test('the side tabs’ centered labels are drawn on whole pixels', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1280, height: 800 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-supply-on-the-road.json', 'utf8')),
  ).state;
  await ready(page, state);
  await dismiss(page);
  await page.locator('.toolbar [data-action="emotes"]').click();
  const labels = await page.locator('.emote-grid button > span').all();
  expect(labels.length).toBeGreaterThan(10);
  for (const label of labels) await expect.poll(() => offGrid(label)).toBeLessThan(0.1);
  await page.locator('.toolbar [data-action="inventory"]').click();
  const title = page.locator('#overlay .panel-header h2');
  await expect(title).toHaveText('Your satchel');
  await expect.poll(() => offGrid(title)).toBeLessThan(0.1);
});

/** The journal's tabs took their widths from their labels, so no label could be set alone. */
test('the journal’s tabs share their row evenly with their labels on whole pixels', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The tabs share a row from 768px');
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="journal"]').click();
  const tabs = await page.locator('.journal-categories > button').all();
  expect(tabs).toHaveLength(5);
  const widths = await Promise.all(
    tabs.map((tab) => tab.evaluate((node) => node.getBoundingClientRect().width)),
  );
  expect(new Set(widths.map(Math.round)).size).toBe(1);
  for (const tab of tabs) await expect.poll(() => offGrid(tab)).toBeLessThan(0.1);
});
