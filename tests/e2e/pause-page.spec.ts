import { test, expect } from '@playwright/test';

/**
 * Where the browser cannot draw the world, the game stops on a page of its own. That page said
 * what was needed twice over, and told a player whose connection was fine to check it.
 */
test('a browser that cannot draw the world is told so once, and what to do', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext as (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) => unknown;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) {
      return args[0] === 'webgl2' ? null : real.apply(this, args);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('/');
  const pause = page.locator('#loading .loading-error');
  await expect(pause.getByRole('heading', { name: 'A pause on the journey' })).toBeVisible();
  const said = await pause.locator('p').allInnerTexts();
  expect(said).toEqual([
    'The Way needs WebGL 2 to draw its world. Use a current browser with hardware acceleration turned on.',
    'Existing saves stay on this device.',
  ]);
  // The one thing to do is under the player's hand, and on the screen.
  const retry = pause.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeFocused();
  await expect(retry).toBeInViewport({ ratio: 1 });
  const box = (await pause.boundingBox())!;
  const view = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  // Trying again starts the game afresh.
  const loaded = page.waitForEvent('load');
  await page.keyboard.press('Enter');
  await loaded;
  await expect(pause).toBeVisible();
});

test('a start that fails for any other reason blames no one place', async ({ page }) => {
  // It said the village could not be loaded, whatever it was and wherever the journey stood.
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      if (query.includes('reduced-motion')) throw new Error('A start that fails');
      return real(query);
    };
  });
  await page.goto('/');
  const pause = page.locator('#loading .loading-error');
  await expect(pause.locator('p').first()).toHaveText('The game could not be loaded.');
  await expect(pause.getByRole('button', { name: 'Try again' })).toBeFocused();
});
