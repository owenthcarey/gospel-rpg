import { expect, test } from '@playwright/test';
import { settled } from '../helpers/connection-browser';
import { visitSimon } from '../helpers/dialogue-reading-browser';

/**
 * In a short desktop window the docked conversation was held to half the height, and Simon's
 * first page ran its source line out of sight below a scroll nobody would find.
 */
test('a short desktop window shows a whole conversation page with its source', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The docked conversation is the desktop frame.');
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings', exact: true }).click();
  await page.locator('#import-save').setInputFiles('tests/fixtures/saves/v1-arrival.json');
  await settled(page);
  await visitSimon(page, false);
  const box = page.locator('.dialogue-box');
  await expect(box.locator('.dialogue-source')).toContainText('Original dialogue');
  const fit = await box.evaluate((element) => {
    const source = element.querySelector('.dialogue-source')!.getBoundingClientRect();
    return {
      scrolls: element.scrollHeight > element.clientHeight + 1,
      sourceBottom: source.bottom,
      boxBottom: element.getBoundingClientRect().bottom,
    };
  });
  expect(fit.scrolls).toBe(false);
  expect(fit.sourceBottom).toBeLessThanOrEqual(fit.boxBottom);
  expect(fit.boxBottom).toBeLessThanOrEqual(640);
});
