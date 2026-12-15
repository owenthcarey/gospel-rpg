import { expect, test } from '@playwright/test';

/**
 * At 320px the title's "A quiet adventure · Explore at your own pace" wrapped as one block,
 * its leaf standing apart at the card's left beside the second line.
 */
test('the title’s quiet-adventure line wraps with its leaf on the first line', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const line = page.locator('.welcome-meta');
  await expect(line).toBeVisible();
  const layout = await line.evaluate((node) => {
    const leaf = node.querySelector('.icon')!.getBoundingClientRect();
    const [first, second] = [...node.querySelectorAll('.phrase')].map((phrase) =>
      phrase.getBoundingClientRect(),
    );
    return {
      lines: new Set([first!.top, second!.top].map(Math.round)).size,
      leafBeside: leaf.bottom > first!.top && leaf.top < first!.bottom,
      leafBefore: leaf.right <= first!.left,
    };
  });
  expect(layout.lines).toBe(2);
  expect(layout.leafBeside).toBe(true);
  expect(layout.leafBefore).toBe(true);
});
