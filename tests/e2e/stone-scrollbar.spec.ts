import { expect, test, type Locator } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * The stone scrollbar was drawn with an arrow at each end that no browser showed, and windows had
 * a flat strip of their own. A press where an arrow stands paged the reading by its whole height.
 */
test('windows and lists scroll on one stone bar, by the arrows at its ends', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A touch screen scrolls by the page itself');
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  const pressed = async (list: Locator) => {
    await expect(list).toBeVisible();
    const bar = await list.evaluate((node: HTMLElement) => {
      const box = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const [left, right] = [style.borderLeftWidth, style.borderRightWidth].map(parseFloat);
      return {
        width: node.offsetWidth - node.clientWidth - left! - right!,
        middle: box.right - right! - 8,
        top: box.top + node.clientTop,
        foot: box.top + node.clientTop + node.clientHeight,
      };
    });
    const at = () => list.evaluate((node) => node.scrollTop);
    await page.mouse.click(bar.middle, bar.foot - 8);
    await expect.poll(at).toBeGreaterThan(0);
    // A page's worth would still be on its way.
    await page.waitForTimeout(400);
    const down = await at();
    await page.mouse.click(bar.middle, bar.top + 8);
    await expect.poll(at).toBe(0);
    return { width: bar.width, line: down <= 60 };
  };
  // A bar asked for as thin is the system's own, of another width on every system.
  await expect(page.locator('#quest-card')).toHaveCSS('scrollbar-width', 'auto');
  await page.locator('.toolbar [data-action="settings"]').click();
  const window = page.locator('#overlay .panel-body');
  expect(await pressed(window), 'a window').toEqual({ width: 16, line: true });
  await page.keyboard.press('Escape');
  await page.locator('.toolbar [data-action="map"]').click();
  const places = page.locator('.map-destinations');
  expect(await pressed(places), 'a list of places').toEqual({ width: 16, line: true });
});
