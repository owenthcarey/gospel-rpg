import { test, expect } from '@playwright/test';

test.use({ javaScriptEnabled: false });

/**
 * The loading screen is in the page itself, so it shows with scripts off too, and its bar
 * used to fill for ever over the one line that said why nothing would come.
 */
test('a browser with scripts off is told so, not shown a bar that never finishes', async ({
  page,
}) => {
  await page.goto('/');
  const word = page.locator('#loading .loading-noscript');
  await expect(word).toBeVisible();
  await expect(word).toContainText('The Way needs JavaScript');
  await expect(word).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#loading-message')).toBeHidden();
  await expect(page.locator('#loading .loading-line')).toBeHidden();
  await expect(page.locator('#loading h1')).toHaveText('The Way');
});
