import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';
import { dismiss, importState, settled } from '../helpers/connection-browser';

/** A new journey's loading screen read "The journey continues" before it had begun. */
test('the loading screen begins a new journey and continues a saved one', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'One frame is enough for the wording');
  await page.goto('/');
  // Record each eyebrow the veil shows, however briefly it stands.
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { eyebrows: string[] }).eyebrows = []);
    new MutationObserver(() => {
      const text = document.querySelector('.veil-eyebrow')?.textContent;
      if (text && seen.at(-1) !== text) seen.push(text);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const eyebrows = () =>
    page.evaluate(() => (window as unknown as { eyebrows: string[] }).eyebrows);
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('low');
  await dismiss(page);
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  await settled(page);
  expect(await eyebrows()).toEqual(['The journey begins']);
  const saved = importSave(
    await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8'),
  ).state;
  await page.locator('.toolbar [data-action="settings"]').click();
  await importState(page, saved);
  expect(await eyebrows()).toEqual(['The journey begins', 'The journey continues']);
});
