import { expect, test } from '@playwright/test';
import { dismiss, ready } from '../helpers/connection-browser';

/**
 * In the desktop frame the stone tabs stand on the foot of the screen and the compass and
 * minimap at its head; a keyboard ring drawn outside them lost the edge that fell off screen.
 */
test('keyboard rings on the frame’s edge controls stay whole on screen', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The desktop frame');
  await page.setViewportSize({ width: 1280, height: 800 });
  await ready(page);
  await dismiss(page);
  const controls = [
    ...(await page.locator('.toolbar button').all()),
    page.locator('.minimap-compass'),
    page.locator('button.minimap'),
  ];
  expect(controls.length).toBeGreaterThan(6);
  for (const control of controls) {
    // A key pressed first makes the next focus a keyboard one, which shows its ring.
    await page.keyboard.press('Shift');
    await control.focus();
    const ring = await control.evaluate((node) => {
      const style = getComputedStyle(node);
      const reach = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
      const box = node.getBoundingClientRect();
      return {
        shown: style.outlineStyle !== 'none',
        top: box.top - reach,
        left: box.left - reach,
        right: box.right + reach,
        bottom: box.bottom + reach,
      };
    });
    const name = await control.evaluate(
      (node) => node.getAttribute('aria-label') ?? node.textContent,
    );
    expect(ring.shown, `${name} shows a ring`).toBe(true);
    expect(ring.top, `${name} top`).toBeGreaterThanOrEqual(0);
    expect(ring.left, `${name} left`).toBeGreaterThanOrEqual(0);
    expect(ring.right, `${name} right`).toBeLessThanOrEqual(1280);
    expect(ring.bottom, `${name} bottom`).toBeLessThanOrEqual(800);
  }
});
