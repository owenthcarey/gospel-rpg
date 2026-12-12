import { expect, test } from '@playwright/test';

// Chrome lays out a closed disclosure's content while refusing it focus, so Tab once stalled
// on the journal's folded "Elsewhere on your journey" instead of moving past it.
test('Tab and Shift+Tab pass a closed disclosure in the journal', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.locator('[data-setting="quality"]').selectOption('low');
  await page
    .locator('#import-save')
    .setInputFiles('tests/fixtures/saves/v8-resting-place-unfinished.json');
  await expect(page.locator('#hud')).toBeVisible();
  await page.locator('.toolbar [data-action="journal"]').click();
  const summary = page.locator('.panel summary', { hasText: 'Elsewhere on your journey' });
  await expect(summary).toBeVisible();
  await expect(summary.locator('xpath=..')).not.toHaveAttribute('open', '');
  await summary.focus();
  await page.keyboard.press('Tab');
  await expect(summary).not.toBeFocused();
  await expect(page.getByRole('button', { name: 'Browse all stories' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(summary).toBeFocused();
  // The folded stories are skipped on the way back up too.
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.panel :focus')).toHaveCount(1);
  await expect(summary).not.toBeFocused();
});
