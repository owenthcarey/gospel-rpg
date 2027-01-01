import { expect, test, type Page } from '@playwright/test';
import { dismiss, ready } from '../helpers/connection-browser';

const box = async (page: Page, selector: string) =>
  (await page.locator(selector).first().boundingBox())!;

/** A 900px journal in a 1280px window covered the run orb’s energy and the top of the tab row. */
test('windows keep clear of the minimap and its orbs in the desktop frame', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop frame');
  // The title has no minimap, and keeps its card centered.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const card = await box(page, '.welcome-card');
  expect(Math.abs(card.x + card.width / 2 - 640)).toBeLessThan(2);
  await ready(page);
  await dismiss(page);
  for (const width of [1100, 1280, 1600]) {
    await page.setViewportSize({ width, height: 800 });
    await page.locator('.toolbar [data-action="journal"]').click();
    const panel = await box(page, '#overlay .panel');
    const run = await box(page, '.run-orb');
    const map = await box(page, '.minimap');
    const tabs = await box(page, '.toolbar');
    // Nor over the tab row beneath it.
    expect(panel.y + panel.height).toBeLessThanOrEqual(tabs.y);
    expect(panel.x + panel.width).toBeLessThanOrEqual(run.x);
    expect(panel.x + panel.width).toBeLessThanOrEqual(map.x);
    expect(panel.x).toBeGreaterThanOrEqual(0);
    // Where there is room beside the cluster, the window stays in the middle of the screen.
    if (width === 1600) expect(Math.abs(panel.x + panel.width / 2 - width / 2)).toBeLessThan(2);
    await page.keyboard.press('Escape');
    await expect(page.locator('#overlay .panel')).toHaveCount(0);
  }
});

/**
 * The journal keeps one size from tab to tab: the screen's height less 72px, and 1,000px at most.
 * At nine tenths of a 1440p monitor it was a column 1,296px tall, its first page ending 300px
 * above the foot.
 */
test('the journal keeps one size from tab to tab and stops growing on a tall monitor', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop frame');
  await ready(page);
  await dismiss(page);
  for (const [width, height, tall] of [
    [1440, 900, 828],
    [1920, 1080, 1000],
    [2560, 1440, 1000],
    [3440, 1440, 1000],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.locator('.toolbar [data-action="journal"]').click();
    const tabs = page.locator('#overlay .journal-categories button');
    await expect(tabs).toHaveCount(5);
    const sizes = [];
    for (let index = 0; index < 5; index++) {
      await tabs.nth(index).click();
      await expect(tabs.nth(index)).toHaveAttribute('aria-pressed', 'true');
      const panel = await box(page, '#overlay .panel');
      sizes.push([panel.width, panel.height].map(Math.round));
      // It stands in the middle of the screen's height, a little above for the tab row.
      expect(
        Math.abs(panel.y + panel.height / 2 - height / 2),
        `${width}×${height}`,
      ).toBeLessThanOrEqual(24);
    }
    expect(sizes, `${width}×${height}`).toEqual(Array(5).fill([900, tall]));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});
