import { expect, test } from '@playwright/test';
import { act, dismiss, ready, settled, visit } from '../helpers/connection-browser';
import { dock, lakeAction, lakeAt, lakeStart, sail } from '../helpers/lake';

test('Joel’s memory can be read above the answers it leads to', async ({ page }, info) => {
  let s = sail(lakeAction(lakeStart(), 'accept', 'joel'));
  for (const id of ['reeds', 'split-rock']) s = lakeAction(s, 'evidence-' + id, 'lake-' + id);
  await ready(page, lakeAt(dock(s, 'capernaum'), 'joel'));
  const sizes =
    info.project.name === 'mobile-chromium'
      ? ([
          [390, 844],
          [768, 1024],
        ] as const)
      : ([
          [1366, 768],
          [1024, 768],
        ] as const);
  await dismiss(page);
  await settled(page);
  await visit(page, 'joel');
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    // The answers were laid over the memory they are to be chosen by.
    await expect
      .poll(() =>
        page.locator('.conversation-context').evaluate((panel) => {
          const memory = [...panel.querySelectorAll('p')].find((p) =>
            p.textContent!.includes('a long headland shelters a landing'),
          )!;
          const words = memory.getBoundingClientRect();
          const answers = panel
            .querySelector('.context-actions:has([data-action="lake-interpret"])')!
            .getBoundingClientRect();
          return Math.round(answers.top - words.bottom) >= 0;
        }),
      )
      .toBe(true);
    await expect(page.locator('[data-action="lake-interpret"]').last()).toBeInViewport({
      ratio: 1,
    });
  }
  await act(page, 'lake-interpret', 'exposed');
  await expect(page.locator('.crossing-feedback')).toBeFocused();
  await expect(page.locator('.crossing-feedback')).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('joel-reply.png'), scale: 'css' });
  await act(page, 'lake-interpret', 'sheltered');
  await expect(page.locator('#quest-card')).toContainText('sheltered cove');
});
