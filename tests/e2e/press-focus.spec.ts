import { expect, test, type Page } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * Safari takes the keyboard from whatever has it when a button is pressed, and gives it to no
 * one. This has the test's browser do the same, unless the page keeps the press from it.
 */
async function withholdFocus(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let kept = true;
    window.addEventListener('mousedown', (event) => {
      kept = true;
      if (!(event.target instanceof Element) || !event.target.closest('button, summary')) return;
      if (event.defaultPrevented) return;
      kept = false;
      event.preventDefault();
      // To the page this is a press nobody has asked anything of.
      Object.defineProperty(event, 'defaultPrevented', { get: () => kept });
      event.preventDefault = () => (kept = true);
    });
    window.addEventListener(
      'mouseup',
      () => {
        if (!kept) (document.activeElement as HTMLElement | null)?.blur();
      },
      true,
    );
  });
}

/** Nothing had looked away from "Replace?", so a press elsewhere left it standing. */
test('where a press gives no button the keyboard, a question about a save still minds it', async ({
  page,
}) => {
  await withholdFocus(page);
  await ready(page);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  const save = page.locator('[data-action="save-slot"][data-value="slot-1"]');
  const kept = () =>
    page
      .locator('.save-slot')
      .first()
      .evaluate((slot) => slot.textContent?.includes('Empty'));
  await save.click();
  await expect.poll(kept).toBe(false);

  await save.click();
  await expect(save).toHaveText('Replace?');
  await page.locator('#overlay .panel-header h2').click();
  await expect(save, 'a press elsewhere takes the question back').toHaveText('Save', {
    // Well inside the four seconds after which it goes by itself.
    timeout: 1500,
  });

  // And the second press, on a button that has the keyboard already, is still an answer.
  await save.click();
  await expect(save).toHaveText('Replace?');
  await page.waitForTimeout(700);
  await save.click();
  await expect(save).toHaveText('Save', { timeout: 1500 });
  await expect(save).toBeFocused();
  await expect(page.locator('#toast')).toContainText('Your journey has been saved to Journey 1.');
});

/** A score pressed at the foot of its list was drawn out of sight, not being the one in use. */
test('where a press gives no button the keyboard, the score just played stays in sight', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A phone keeps its music list inside Settings');
  await withholdFocus(page);
  await page.addInitScript(() =>
    localStorage.setItem(
      'the-way:music-unlocked',
      JSON.stringify(['first-light', 'lantern-lanes', 'a-great-calm']),
    ),
  );
  await page.setViewportSize({ width: 1024, height: 560 });
  await ready(page);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="music"]').click();
  const last = page.locator('.music-panel .music-track').last();
  await last.click();
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  expect(
    await last.evaluate((track) => {
      const list = track.closest('.music-list')!.getBoundingClientRect();
      const row = track.getBoundingClientRect();
      return Math.max(0, list.top - row.top, row.bottom - list.bottom);
    }),
  ).toBe(0);
  await expect(last).toBeFocused();
});
