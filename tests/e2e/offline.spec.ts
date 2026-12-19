import { test, expect } from '@playwright/test';
import { settled } from '../helpers/connection-browser';

// Every other journey keeps the worker out; this one is about it.
test.use({ serviceWorkers: 'allow' });

/**
 * Added to a home screen, the game opens in its own window, and with no connection that window
 * showed the browser's "no internet" page: nothing of the game was kept on the device.
 */
test('once visited, the game opens and plays without a connection', async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  // The worker takes the page it was registered from.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-region', 'capernaum');
  // A while into a journey the game asks for the rest of itself; here, at once.
  const whole = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        navigator.serviceWorker.addEventListener('message', (event) => {
          const data = event.data as { type?: string; whole?: boolean };
          if (data.type === 'filled') resolve(data.whole === true);
        });
        void navigator.serviceWorker.ready.then((registration) =>
          registration.active!.postMessage({ type: 'fill' }),
        );
      }),
  );
  expect(whole, 'all of the game was fetched').toBe(true);
  await page.locator('.toolbar [data-action="settings"]').click();
  await expect(page.locator('.settings-note').first()).toContainText(
    'The game itself is kept on this device, and opens without a connection.',
  );
  await expect(page.locator('#save-indicator')).toHaveText(/saved/i);

  await context.setOffline(true);
  await page.reload();
  // The title, with the journey that was under way.
  await expect(page.getByRole('button', { name: 'Continue your journey' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue your journey' }).click();
  await expect(canvas).toHaveAttribute('data-region', 'capernaum');
  await settled(page);
  await expect(page.locator('#quest-card')).toContainText('A place by the water');
  // A place not yet visited is there too: its models answer from what was kept.
  const far = await page.evaluate(async () => {
    const names = (await caches.keys()).length;
    const cache = await caches.open('the-way-offline-v1');
    const kept = (await cache.keys()).map((request) => request.url);
    const models = kept.filter((url) => url.endsWith('.glb'));
    const answers = await Promise.all(models.map((url) => fetch(url).then((r) => r.ok)));
    return { names, models: models.length, answered: answers.filter(Boolean).length };
  });
  expect(far.names).toBe(1);
  expect(far.models).toBeGreaterThan(100);
  expect(far.answered).toBe(far.models);
  // And it is the kept copy that answers, not a network this test only believes is cut: a
  // stand-in left under a picture's name comes back as it was left.
  const stood = await page.evaluate(async () => {
    const cache = await caches.open('the-way-offline-v1');
    const address = new URL('assets/items/net.webp', location.href).href;
    await cache.put(address, new Response('a stand-in net'));
    const passed = await fetch('sw.js').then(
      () => 'reached the network',
      () => 'no network',
    );
    return { answer: await (await fetch(address)).text(), passed };
  });
  expect(stood.passed).toBe('no network');
  expect(stood.answer).toBe('a stand-in net');
  await context.setOffline(false);
});

test('with a connection, the network’s copy of a model is the one served', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  // Something stale under a model's name, as an older build would have left it.
  const served = await page.evaluate(async () => {
    const cache = await caches.open('the-way-offline-v1');
    const address = new URL('assets/models/traveler.glb', location.href).href;
    await cache.put(address, new Response('an older traveler'));
    const answer = await fetch(address);
    const bytes = (await answer.arrayBuffer()).byteLength;
    // And what it fetched replaces the stale copy.
    await new Promise((resolve) => setTimeout(resolve, 200));
    const kept = (await (await cache.match(address))!.arrayBuffer()).byteLength;
    return { bytes, kept };
  });
  expect(served.bytes).toBeGreaterThan(100_000);
  expect(served.kept).toBe(served.bytes);
});
