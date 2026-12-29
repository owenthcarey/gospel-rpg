import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';
import { importSave } from '../../src/persistence/schema';

/**
 * Safari and Firefox tell a page that its window has changed before the media queries it holds
 * have the new answer. The frame was laid out from the old one and nothing asked again: a small
 * phone turned upright kept the five camera buttons of a wide one open over the world, and a
 * notice lay over the last gestures. Chromium answers in time, so here it is made to answer as
 * they do.
 */
test('a window turned keeps nothing of the frame it had', async ({ page }) => {
  await page.addInitScript(() => {
    const ask = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const list = ask(query);
      let held = list.matches;
      list.addEventListener('change', (event) => (held = event.matches));
      Object.defineProperty(list, 'matches', { get: () => held });
      return list;
    };
  });
  await page.setViewportSize({ width: 667, height: 330 });
  await ready(
    page,
    importSave(await readFile('tests/fixtures/saves/v5-carrying-water.json', 'utf8')).state,
  );
  await dismiss(page);
  await settled(page);
  const camera = page.getByRole('button', { name: 'Show camera controls' });
  const zoom = page.getByRole('button', { name: 'Zoom in' });
  await expect(camera).toBeHidden();
  await expect(zoom).toBeVisible();
  // Upright, one button stands for the camera's five; on its side again they all come back.
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(camera).toBeVisible();
  await expect(zoom).toBeHidden();
  await page.setViewportSize({ width: 667, height: 330 });
  await expect(camera).toBeHidden();
  await expect(zoom).toBeVisible();
});
