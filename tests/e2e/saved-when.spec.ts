import { test, expect } from '@playwright/test';

/**
 * The time a journey was saved was written in the device's language: on a phone set to Arabic
 * the slot read right to left, in Arabic letters and figures and a borrowed face, inside the
 * English frame. The game speaks English; the reader keeps their own clock.
 */
for (const [locale, shape] of [
  ['ar-EG', 'Mar 5, 6:58 AM'],
  ['fr-FR', '5 Mar, 06:58'],
] as const)
  test.describe(`on a device set to ${locale}`, () => {
    test.use({ locale });
    test('a saved journey’s time is in the game’s own language', async ({ page }) => {
      // An early hour, whenever this runs: a twenty-four hour clock writes it 06:58, and this
      // once read 6:58 in every run before ten in the morning.
      await page.clock.setFixedTime(new Date(2026, 2, 5, 6, 58));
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

/**
 * The exported file was dated from the universal clock: on the evening of the 18th in Chicago
 * it was named for the 19th.
 */
test.describe('in Chicago, on the evening of the 18th', () => {
  test.use({ timezoneId: 'America/Chicago' });
  test('an exported journey is named for the player’s own day', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-19T03:30:00Z'));
    await page.goto('/');
    await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
    await expect(page.locator('#save-indicator')).toHaveText(/saved/i);
    await page.locator('.toolbar [data-action="settings"]').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export/ }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('the-way-journey-2026-12-18.json');
    // The slot beside it tells the same evening.
    await expect(page.locator('.save-slot .slot-time').first()).toHaveText('Dec 18, 9:30 PM');
  });
});
