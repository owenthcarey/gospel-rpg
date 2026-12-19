import { test, expect, type Locator } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/** What a control looks like: its own fill, ink and edge, and its picture's. */
const look = (control: Locator) =>
  control.evaluate((node) =>
    [node, ...node.querySelectorAll('*')]
      .slice(0, 4)
      .map((part) => {
        const style = getComputedStyle(part);
        return [
          style.backgroundColor,
          style.backgroundImage,
          style.color,
          style.boxShadow,
          style.filter,
          style.transform,
          style.textDecorationColor,
        ].join(' ');
      })
      .join(' | '),
  );

/**
 * A touch screen keeps the last tap as a hover. The Emotes tab tapped shut stayed lit, nearly
 * as it is when open, until something else was tapped; every hover style did the same. The
 * build now keeps hover styles to screens where something can hover, and gives a touch screen
 * the same look while a finger is down.
 */
test('a tap does not leave a control lit as though pointed at', async ({ page, isMobile }) => {
  await ready(page);
  await dismiss(page);
  await settled(page);
  const emotes = page.locator('.toolbar [data-action="emotes"]');
  const journal = page.locator('.toolbar [data-action="journal"]');
  const rest = await look(emotes);
  const journalRest = await look(journal);
  if (isMobile) {
    expect(await page.evaluate(() => matchMedia('(any-hover: hover)').matches)).toBe(false);
    await emotes.tap();
    await expect(emotes).toHaveAttribute('aria-expanded', 'true');
    expect(await look(emotes), 'open, it is lit').not.toBe(rest);
    await emotes.tap();
    await expect(emotes).toHaveAttribute('aria-expanded', 'false');
    // Its fill eases back over a moment.
    await expect.poll(() => look(emotes), 'shut, it is as it was').toBe(rest);
    // Even while the browser counts the tab as hovered, nothing is drawn for that.
    await emotes.hover();
    expect(await emotes.evaluate((node) => node.matches(':hover'))).toBe(true);
    await page.waitForTimeout(400);
    expect(await look(emotes), 'hovered, it is as it was').toBe(rest);
    // A window's buttons and the title's links are the same.
    await page.locator('.toolbar [data-action="settings"]').tap();
    const save = page.locator('[data-action="save-slot"][data-value="slot-3"]');
    await save.scrollIntoViewIfNeeded();
    const saveRest = await look(save);
    await save.hover();
    await page.waitForTimeout(400);
    expect(await look(save)).toBe(saveRest);
    // Under a press it is lit, as a pointer over it would light it, and at rest when let go.
    await page.mouse.down();
    await expect.poll(() => look(save), 'pressed').not.toBe(saveRest);
    const box = (await save.boundingBox())!;
    // Lifted off the button, so the press saves nothing.
    await page.mouse.move(box.x - 40, box.y);
    await page.mouse.up();
    await expect.poll(() => look(save), 'let go').toBe(saveRest);
    await expect(page.locator('[data-action="load-slot"][data-value="slot-3"]')).toBeDisabled();
    return;
  }
  // Where a pointer hovers, it still lights what it is over.
  expect(await page.evaluate(() => matchMedia('(any-hover: hover)').matches)).toBe(true);
  await journal.hover();
  await expect.poll(() => look(journal)).not.toBe(journalRest);
  await page.locator('.toolbar [data-action="settings"]').click();
  const save = page.locator('[data-action="save-slot"][data-value="slot-3"]');
  const saveRest = await look(save);
  await save.hover();
  await expect.poll(() => look(save)).not.toBe(saveRest);
  // And the keyboard's ring, which shared rules with hover, is still drawn.
  await page.mouse.move(2, 2);
  await page.keyboard.press('Escape');
  await journal.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(journal).toBeFocused();
  expect(await journal.evaluate((node) => getComputedStyle(node).outlineStyle)).not.toBe('none');
});
