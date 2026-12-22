import { expect, test, type Page } from '@playwright/test';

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
      // A dot between them belongs to one line alone.
      dots: [...node.querySelectorAll('.phrase, .phrase-dot')]
        .filter((part) => part.getClientRects().length)
        .some((part) => part.textContent!.includes('·')),
    };
  });
  expect(layout.lines).toBe(2);
  expect(layout.leafBeside).toBe(true);
  expect(layout.leafBefore).toBe(true);
  expect(layout.dots).toBe(false);
  // Wide enough for one line, the dot parts them again.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(line).toHaveText('A quiet adventure · Explore at your own pace');
  await expect(line.locator('.phrase-dot')).toBeVisible();
});

/** Where the title card's parts stand, by class. */
const parts = (page: Page) =>
  page.locator('.welcome-card').evaluate((card) => {
    const frame = card.getBoundingClientRect();
    const box = (selector: string) => {
      const node = card.querySelector(selector);
      if (!node) return null;
      const range = document.createRange();
      range.selectNodeContents(node);
      const ink = range.getBoundingClientRect();
      const rect = node.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        ink: (ink.left + ink.right) / 2,
      };
    };
    const style = getComputedStyle(card);
    return {
      centre: (frame.left + frame.right) / 2,
      inner: frame.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth),
      bottom: frame.bottom,
      scrolls: card.scrollHeight > card.clientHeight + 1,
      meta: box('.welcome-meta'),
      saves: box('.welcome-saves'),
      recap: box('.welcome-recap'),
      begin: box('.primary-button'),
      again: box('.text-button:not(.welcome-saves)'),
    };
  });

/**
 * On a phone held sideways the closing line shared its row with Saves & settings and was
 * centred in what the button left, 70px to the left of everything above it.
 */
test('sideways, the title’s closing line sits under the card’s centre', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone held sideways');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await expect(page.locator('.welcome-meta')).toBeVisible();
  const card = await parts(page);
  expect(Math.abs(card.meta!.ink - card.centre)).toBeLessThanOrEqual(1);
  expect(Math.abs(card.saves!.right - card.inner)).toBeLessThanOrEqual(1);
  expect(card.scrolls).toBe(false);
  // The narrowest keep the button whole on its one line beside it.
  await page.setViewportSize({ width: 480, height: 320 });
  const narrow = await parts(page);
  expect(narrow.saves!.bottom - narrow.saves!.top).toBeLessThanOrEqual(44);
  expect(narrow.meta!.right).toBeLessThanOrEqual(narrow.saves!.left);
});

/**
 * A returning traveler's card, sideways, set the recap flush left above Continue with half
 * the card empty beside it, and pushed Start a new journey and Saves & settings below the fold.
 */
test('sideways, a returning traveler’s title card fits with the recap beside Continue', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a phone held sideways');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-region', 'capernaum');
  await expect(page.locator('#save-indicator')).toHaveText(/saved/i);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Continue your journey' })).toBeVisible();
  const card = await parts(page);
  expect(card.scrolls).toBe(false);
  for (const part of [card.recap, card.begin, card.again, card.meta, card.saves]) {
    expect(part).not.toBeNull();
    expect(part!.bottom).toBeLessThanOrEqual(card.bottom);
  }
  // Continue and Start a new journey stand beside the recap, not under it.
  expect(card.begin!.left).toBeGreaterThanOrEqual(card.recap!.right);
  expect(card.begin!.top).toBeGreaterThanOrEqual(card.recap!.top);
  expect(card.again!.bottom).toBeLessThanOrEqual(card.recap!.bottom + 1);
  expect(Math.abs(card.saves!.right - card.inner)).toBeLessThanOrEqual(1);
});
