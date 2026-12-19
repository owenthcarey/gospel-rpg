import { spawn, type ChildProcess } from 'node:child_process';
import { test, expect } from '@playwright/test';

// The rest of this suite keeps the worker out; this case is about it.
test.use({ serviceWorkers: 'allow' });

/**
 * The game kept on the device opens with no server to ask. The Chromium suite cuts the network
 * with the browser's own switch (tests/e2e/offline.spec.ts); here the game is served by a
 * second server that is then stopped, which is a network that truly does not answer and works
 * the same in every browser.
 */
const PORT = 4176;
const ADDRESS = `http://127.0.0.1:${PORT}/`;

const answers = () =>
  fetch(ADDRESS).then(
    (response) => response.ok,
    () => false,
  );

async function serve(): Promise<ChildProcess> {
  const args = ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1'];
  args.push('--port', String(PORT), '--strictPort');
  // Locally the suite builds into its own folder; CI serves the build it was handed.
  if (!process.env.CI) args.push('--outDir', '.compat-dist');
  const server = spawn(process.execPath, args, { stdio: 'ignore' });
  await expect.poll(answers, { timeout: 30_000 }).toBe(true);
  return server;
}

async function stop(server: ChildProcess): Promise<void> {
  if (server.exitCode === null) {
    const gone = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await gone;
  }
  await expect.poll(answers, { timeout: 10_000 }).toBe(false);
}

test('once visited, the game opens and plays with its server gone', async ({ page }) => {
  // The first place loads while the worker is still installing beside it. A slow hosted
  // Firefox took more than the usual half minute over that (run 50473295332), so this start
  // is given longer than a start with nothing else going on.
  test.setTimeout(240_000);
  const server = await serve();
  try {
    await page.goto(ADDRESS);
    // The worker takes the page it was registered from.
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
    const canvas = page.locator('#game-canvas');
    await expect(canvas).toHaveAttribute('data-region', 'capernaum', { timeout: 90_000 });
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
    await expect(page.locator('#save-indicator')).toHaveText(/saved/i);

    await stop(server);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Continue your journey' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue your journey' }).click();
    await expect(canvas).toHaveAttribute('data-region', 'capernaum', { timeout: 60_000 });
    await expect(page.locator('#quest-card')).toContainText('A place by the water');
    // Places not yet visited are there too.
    const kept = await page.evaluate(async () => {
      const cache = await caches.open('the-way-offline-v1');
      const models = (await cache.keys())
        .map((request) => request.url)
        .filter((url) => url.endsWith('.glb'));
      const answered = await Promise.all(
        models.map((url) =>
          fetch(url).then(
            (response) => response.ok,
            () => false,
          ),
        ),
      );
      return { models: models.length, answered: answered.filter(Boolean).length };
    });
    expect(kept.models).toBeGreaterThan(100);
    expect(kept.answered).toBe(kept.models);
  } finally {
    await stop(server);
  }
});
