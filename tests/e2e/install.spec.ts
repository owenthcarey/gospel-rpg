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
