import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { ready } from '../helpers/connection-browser';

/**
 * Safari brings a focused button into view a moment after it is focused without scrolling, for
 * whatever was focused with scrolling before it: a leaf that scrolls whole opened past its words.
 */
test('a scene in the smallest window opens at its first words', async ({ page }) => {
  const save = await readFile('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8');
  await page.setViewportSize({ width: 320, height: 320 });
  await ready(page, parseSave(JSON.parse(save)).state);
  const leaf = page.locator('#scene-controls');
  await expect(leaf.locator('.scene-continue')).toBeFocused();
  // Past the frame in which it is put back.
  await page.waitForTimeout(1000);
  expect(await leaf.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
  expect(await leaf.evaluate((node) => node.scrollTop)).toBe(0);
});
