import { test, expect, type Page } from '@playwright/test';
import { dismiss, ready } from '../helpers/connection-browser';

/** How far apart two named people stand on the screen: it grows as the camera draws in. */
const span = (page: Page) =>
  page.evaluate(() => {
    const [a, b] = ['simon', 'miriam'].map((id) =>
      document
        .querySelector<HTMLElement>(`.world-label[data-value="${id}"]`)!
        .getBoundingClientRect(),
    );
    return Math.hypot(a!.x + a!.width / 2 - b!.x - b!.width / 2, a!.y - b!.y);
  });

/** Sends the world an event and says whether the page's own answer to it was declined. */
const sendWorld = (page: Page, type: string, init: Record<string, number | boolean>) =>
  page.locator('#game-canvas').evaluate(
    (canvas, [kind, fields]) => {
      const event =
        kind === 'wheel'
          ? new WheelEvent('wheel', {
              bubbles: true,
              cancelable: true,
              ...(fields as WheelEventInit),
            })
          : Object.assign(new Event(kind as string, { bubbles: true, cancelable: true }), fields);
      canvas.dispatchEvent(event);
      return event.defaultPrevented;
    },
    [type, init] as const,
  );

/**
 * A pinch on a laptop's trackpad over the world magnified the whole page: the frame slid off
 * the window while the camera, in Chromium, drew in as well. The world now answers it alone.
 */
test('a trackpad pinch over the world moves the camera and leaves the page as it is', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A laptop trackpad; a phone pinches with two fingers on the glass');
  await ready(page);
  await dismiss(page);
  await expect.poll(() => span(page)).toBeGreaterThan(0);
  const wide = await span(page);

  // Chromium and Firefox send a pinch as a wheel turned with Ctrl held.
  // Spreading the fingers by half again comes as small turns adding up to about -40.
  for (let i = 0; i < 8; i++)
    expect(await sendWorld(page, 'wheel', { ctrlKey: true, deltaY: -5 })).toBe(true);
  await expect.poll(async () => (await span(page)) / wide).toBeGreaterThan(1.15);
  // A plain turn of the wheel is the camera's as before, and is not taken from the page.
  expect(await sendWorld(page, 'wheel', { deltaY: 40 })).toBe(false);
  await page.waitForTimeout(700);

  // Safari sends a gesture: closing the fingers to half their spread draws the camera back.
  const near = await span(page);
  expect(await sendWorld(page, 'gesturestart', { scale: 1 })).toBe(true);
  expect(await sendWorld(page, 'gesturechange', { scale: 0.5 })).toBe(true);
  await expect.poll(async () => (await span(page)) / near).toBeLessThan(0.96);
  expect(await sendWorld(page, 'gestureend', { scale: 0.5 })).toBe(true);

  // Behind an open window the camera keeps still.
  await page.waitForTimeout(700);
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog')).toBeVisible();
  await sendWorld(page, 'gesturestart', { scale: 1 });
  await sendWorld(page, 'gesturechange', { scale: 2 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const held = await span(page);
  await page.waitForTimeout(500);
  expect((await span(page)) / held).toBeCloseTo(1, 2);
  // The page itself was never magnified.
  expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
});
