import { test, expect } from '@playwright/test';

/** The page names a manifest a browser can fetch, and every icon in it is really served. */
test('the game can be added to a home screen from where it is served', async ({ page }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const address = new URL(href!, page.url());
  const answer = await page.request.get(address.href);
  expect(answer.ok()).toBe(true);
  const manifest = (await answer.json()) as {
    short_name: string;
    start_url: string;
    icons: { src: string; type: string; sizes: string; purpose: string }[];
  };
  expect(manifest.short_name).toBe('The Way');
  // Where it starts is the page itself.
  expect(new URL(manifest.start_url, address).href).toBe(new URL('.', page.url()).href);
  for (const icon of manifest.icons) {
    const picture = await page.request.get(new URL(icon.src, address).href);
    expect(picture.ok(), icon.src).toBe(true);
    expect(picture.headers()['content-type'], icon.src).toContain(icon.type);
  }
  // A launcher asks for a picture of each size it draws, and one it may cut to its own shape;
  // the browser draws each at the size the manifest gives it.
  const drawn = await page.evaluate(
    (sources) =>
      Promise.all(
        sources.map(
          (src) =>
            new Promise<string>((resolve) => {
              const image = new Image();
              image.onload = () => resolve(`${image.naturalWidth}x${image.naturalHeight}`);
              image.onerror = () => resolve('not a picture');
              image.src = src;
            }),
        ),
      ),
    manifest.icons.map((icon) => new URL(icon.src, address).href),
  );
  const sized = manifest.icons.filter((icon) => icon.sizes !== 'any');
  expect(drawn.filter((_, index) => manifest.icons[index]!.sizes !== 'any')).toEqual(
    sized.map((icon) => icon.sizes),
  );
  expect(drawn).not.toContain('not a picture');
  const offered = (purpose: string) =>
    sized.filter((icon) => icon.purpose === purpose).map((icon) => icon.sizes);
  expect(offered('any')).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(offered('maskable')).toEqual(['512x512']);
});

/**
 * Chrome on Android reloads a page when a finger is drawn down from its top, even a page that
 * cannot scroll. The world's canvas takes its own touches, but a drag that began on a window's
 * heading, the chatbox or the story card pulled the game down and started it again.
 */
test('a finger drawn down the frame cannot pull the page down to reload it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Saves & settings' })).toBeVisible();
  const held = () =>
    page.evaluate(() =>
      [document.documentElement, document.body].map((element) => {
        const style = getComputedStyle(element);
        return [style.overscrollBehaviorY, style.overscrollBehaviorX];
      }),
    );
  // The browser reads this from the page's root; older ones read the body.
  expect(await held()).toEqual([
    ['none', 'none'],
    ['none', 'none'],
  ]);
  // And nothing the frame opens takes it away again.
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect((await held())[0]).toEqual(['none', 'none']);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflowY)).toBe('hidden');
});

/**
 * A phone's browser may enlarge text by itself; Safari does when the phone is turned sideways.
 * The frame's sizes are set to the pixel and its windows measured to hold their words, so the
 * page asks for its text as written. (Emulation never enlarges, so this reads the request.)
 */
test('the frame asks a phone not to enlarge its text by itself', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Saves & settings' })).toBeVisible();
  const asked = () =>
    page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return (
        style.getPropertyValue('text-size-adjust') ||
        style.getPropertyValue('-webkit-text-size-adjust')
      );
    });
  expect(await asked()).toBe('100%');
  // The page for a wrong address is drawn in the same face, and asks the same.
  await page.goto('/404.html');
  expect(await asked()).toBe('100%');
});

/**
 * A phone browser takes two quick taps on a page as "zoom into this", and Safari does so even
 * on a page made for the phone's width. Two taps on a tab or a story card are just two taps.
 */
test('two quick taps on the frame are not a zoom into it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Saves & settings' })).toBeVisible();
  const touch = (selector: string) =>
    page.evaluate((selector) => {
      // What a touch may do is the least that the element and everything around it allow.
      const allowed = new Set(['pan-x', 'pan-y', 'pinch-zoom', 'double-tap-zoom']);
      const names: Record<string, string[]> = {
        auto: ['pan-x', 'pan-y', 'pinch-zoom', 'double-tap-zoom'],
        manipulation: ['pan-x', 'pan-y', 'pinch-zoom'],
        none: [],
      };
      for (let at = document.querySelector(selector); at; at = at.parentElement) {
        const value = getComputedStyle(at).touchAction;
        const keeps = names[value] ?? value.split(' ');
        for (const gesture of [...allowed]) if (!keeps.includes(gesture)) allowed.delete(gesture);
      }
      return [...allowed].sort();
    }, selector);
  // The frame scrolls and pinches as before, and no longer zooms at a double tap.
  expect(await touch('#ui .welcome-card')).toEqual(['pan-x', 'pan-y', 'pinch-zoom']);
  expect(await touch('#ui button')).toEqual(['pan-x', 'pan-y', 'pinch-zoom']);
  // The world still takes every touch for itself.
  expect(await touch('#game-canvas')).toEqual([]);
});
