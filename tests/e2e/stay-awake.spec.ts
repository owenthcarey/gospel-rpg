import { test, expect, type Page } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

interface Wake {
  asked: number;
  held: number;
  hidden: boolean;
}
const wake = (page: Page) =>
  page.evaluate(() => ({ ...(window as unknown as { wake: Wake }).wake }));
/** The page is put in the background or brought back, as a phone does with its apps. */
const hide = (page: Page, hidden: boolean) =>
  page.evaluate((hidden) => {
    const state = (window as unknown as { wake: Wake & { release(): void } }).wake;
    state.hidden = hidden;
    if (hidden) state.release();
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

/**
 * The game never asked the screen to stay on, so a phone dimmed and then locked half a
 * minute into a reading. The five minutes themselves are counted in the unit tests.
 */
test('a journey under way keeps the screen awake, and the title screen does not', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const state = { asked: 0, held: 0, hidden: false, release() {} };
    const releases = new Set<() => void>();
    state.release = () => {
      for (const release of [...releases]) release();
    };
    Object.assign(window, { wake: state });
    Object.defineProperty(document, 'hidden', { get: () => state.hidden });
    Object.defineProperty(document, 'visibilityState', {
      get: () => (state.hidden ? 'hidden' : 'visible'),
    });
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        request: (type: string) => {
          if (type !== 'screen' || state.hidden) return Promise.reject(new Error('NotAllowed'));
          state.asked++;
          state.held++;
          const listeners = new Set<() => void>();
          const release = () => {
            if (!releases.delete(release)) return;
            state.held--;
            for (const listener of listeners) listener();
          };
          releases.add(release);
          return Promise.resolve({
            release: () => Promise.resolve(release()),
            addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
          });
        },
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Saves & settings' }).click();
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
  expect(await wake(page)).toMatchObject({ asked: 0, held: 0 });

  await ready(page);
  await dismiss(page);
  await settled(page);
  await expect.poll(() => wake(page)).toMatchObject({ asked: 1, held: 1 });

  // Touches while it is held ask for nothing more.
  await page.locator('.toolbar [data-action="journal"]').click();
  await page.keyboard.press('Escape');
  expect(await wake(page)).toMatchObject({ asked: 1, held: 1 });

  // The browser takes the lock as the page is hidden; the game asks again on return.
  await hide(page, true);
  expect(await wake(page)).toMatchObject({ asked: 1, held: 0 });
  await hide(page, false);
  await expect.poll(() => wake(page)).toMatchObject({ asked: 2, held: 1 });
});
