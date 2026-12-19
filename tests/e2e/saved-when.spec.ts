import { test, expect } from '@playwright/test';

/**
 * The time a journey was saved was written in the device's language: on a phone set to Arabic
 * the slot read right to left, in Arabic letters and figures and a borrowed face, inside the
 * English frame. The game speaks English; the reader keeps their own clock.
 */
for (const [locale, shape] of [
  ['ar-EG', /^[A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} [AP]M$/],
  ['fr-FR', /^\d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2}$/],
] as const)
  test.describe(`on a device set to ${locale}`, () => {
    test.use({ locale });
    test('a saved journey’s time is in the game’s own language', async ({ page }) => {
      await page.goto('/');
      expect(await page.evaluate(() => navigator.language)).toBe(locale);
      await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
      await expect(page.locator('#save-indicator')).toHaveText(/saved/i);
      await page.locator('.toolbar [data-action="settings"]').click();
      const time = page.locator('.save-slot .slot-time').first();
      // English letters and Latin figures only: all of it is in the frame's pixel face.
      await expect(time).toHaveText(shape);
      // And the browser is not invited to reword the page into the device's language.
      expect(await page.evaluate(() => document.documentElement.translate)).toBe(false);
    });
  });
