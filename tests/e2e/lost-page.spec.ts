import { test, expect } from '@playwright/test';

/**
 * A mistyped or outdated link to the published game showed the host's own error page. The
 * build now writes `404.html`, the page a static host shows for an address that is not there.
 */
test('a missing address shows the game’s own page, which leads back to the game', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/404.html');
  await expect(page).toHaveTitle('Page not found · The Way');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This road goes no further.');
  const drawn = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      pixel: document.fonts.check('700 24px "Way Pixel"') && document.fonts.size === 2,
      sideways: document.documentElement.scrollWidth > innerWidth,
      face: getComputedStyle(document.querySelector('h1')!).fontFamily,
    };
  });
  expect(drawn).toEqual({
    pixel: true,
    sideways: false,
    face: expect.stringMatching(/^"Way Pixel"/),
  });

  const home = page.getByRole('link', { name: 'Return to the shore' });
  const box = (await home.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await home.click();
  await expect(page.getByRole('button', { name: /^(Begin|Continue) your journey$/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('shown for an address folders deep, it still finds the game', async ({ page, baseURL }) => {
  const lost = await (await page.request.get('/404.html')).text();
  // A static host answers a missing address at any depth with this one file.
  await page.route('**/an/old/link', (route) =>
    route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: lost }),
  );
  await page.goto('/an/old/link');
  const home = page.getByRole('link', { name: 'Return to the shore' });
  await expect(home).toBeVisible();
  // Beside the page there is no game; the manifest is found two folders up.
  await expect(home).toHaveJSProperty('href', new URL('/', baseURL).href);
  await home.click();
  await expect(page.getByRole('button', { name: /^(Begin|Continue) your journey$/ })).toBeVisible();
});
