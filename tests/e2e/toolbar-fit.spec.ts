import { test, expect } from '@playwright/test';
import { ready, settled } from '../helpers/connection-browser';

/**
 * On a 390px phone the stone tabs ran 10px past the top bar's padding to the screen's edge, with
 * the gear's tab narrower than the rest; on narrower phones they ran further.
 */
test('the phone tabs are even stone slots inside the top bar at every phone width', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The touch layout');
  await ready(page);
  await settled(page);
  for (const width of [414, 390, 375, 360, 320]) {
    await page.setViewportSize({ width, height: 760 });
    await page.waitForTimeout(150);
    const fit = await page.evaluate(() => {
      const bar = document.querySelector('.toolbar')!.getBoundingClientRect();
      const tabs = [...document.querySelectorAll<HTMLElement>('.toolbar button')]
        .filter((b) => b.offsetParent)
        .map((b) => b.getBoundingClientRect());
      const mark = document.querySelector('.logo-hud .logo-mark')?.getBoundingClientRect();
      return {
        right: bar.right,
        widths: tabs.map((t) => Math.round(t.width)),
        overlap: !!mark && mark.right > bar.left,
      };
    });
    expect(fit.widths, `tabs at ${width}px`).toEqual([44, 44, 44, 44, 44]);
    expect(fit.right, `bar's edge at ${width}px`).toBeLessThanOrEqual(width - 8);
    expect(fit.overlap).toBe(false);
  }
});
