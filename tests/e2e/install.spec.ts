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
    icons: { src: string; type: string }[];
  };
  expect(manifest.short_name).toBe('The Way');
  // Where it starts is the page itself.
  expect(new URL(manifest.start_url, address).href).toBe(new URL('.', page.url()).href);
  for (const icon of manifest.icons) {
    const picture = await page.request.get(new URL(icon.src, address).href);
    expect(picture.ok(), icon.src).toBe(true);
    expect(picture.headers()['content-type'], icon.src).toContain(icon.type);
  }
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
