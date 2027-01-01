import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, exported, ready, settled } from '../helpers/connection-browser';

test('the Music tab replays heard scores beside the world without opening Settings', async ({
  page,
  isMobile,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'the-way:music-unlocked',
      JSON.stringify(['first-light', 'lantern-lanes']),
    ),
  );
  await ready(page);
  await settled(page);
  const before = await exported(page);
  await dismiss(page);
  const tab = page.locator('.toolbar [data-action="music"]');
  if (isMobile) {
    // Phones keep the music list inside Settings; their top bar has no room for a sixth tab.
    await expect(tab).toBeHidden();
    return;
  }
  const panel = page.getByRole('region', { name: 'Music' });
  await expect(panel).toBeHidden();
  await tab.click();
  await expect(panel).toBeVisible();
  await expect(tab).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.locator('.music-now')).toHaveText('Playing: First Light on the Water');
  // Heard scores play; scores still ahead stay red and say in the chatbox where they are heard.
  const tracks = panel.locator('.music-track');
  await expect(tracks).toHaveCount(2);
  await expect(panel.locator('.music-list li.unheard')).toHaveCount(7);
  // The corner says what a click will do with each, as it does for the classic list: the
  // action, and the score's name in the items' orange.
  const hint = page.locator('.interface-hint');
  await tracks.nth(1).hover();
  await expect(hint).toHaveText('Play Lanterns in the Lanes');
  await expect(hint.locator('.interface-hint-item')).toHaveText('Lanterns in the Lanes');
  await expect(hint.locator('.interface-hint-item')).toHaveCSS('color', 'rgb(255, 144, 64)');
  await panel.locator('.music-locked[data-value="olive-path"]').hover();
  await expect(hint).toHaveText('Unlock hint Where the Olives Grow');
  await panel.locator('.music-locked[data-value="olive-path"]').click();
  await expect(page.locator('.chat-log')).toContainText(
    'You have not heard this music yet. It plays along the Galilean road.',
  );
  await expect(panel.locator('.music-now')).toHaveText('Playing: First Light on the Water');
  await tracks.nth(1).click();
  await expect(panel.locator('.music-now')).toHaveText('Playing: Lanterns in the Lanes');
  await expect(tracks.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Return to area music' }).click();
  await expect(panel.locator('.music-now')).toHaveText('Playing: First Light on the Water');
  await expect(panel.getByRole('button', { name: 'Return to area music' })).toHaveCount(0);
  // Escape closes the panel and returns focus; opening Emotes or a menu also closes it.
  await tracks.first().focus();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(tab).toBeFocused();
  await tab.click();
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole('region', { name: 'Emotes' })).toBeVisible();
  await tab.click();
  await expect(page.getByRole('region', { name: 'Emotes' })).toBeHidden();
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(panel).toBeHidden();
  await dismiss(page);
  const after = await exported(page);
  expect({ ...after, position: before.position, playTime: before.playTime }).toEqual(before);
});

/**
 * On a phone each heard score was a 44px row for a finger while the scores still ahead kept
 * the list's 18px line, so the list opened and closed its gaps from one row to the next.
 */
test("a phone's music list keeps one even row for every score", async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The touch layout');
  await page.addInitScript(() =>
    localStorage.setItem(
      'the-way:music-unlocked',
      JSON.stringify(['first-light', 'lantern-lanes']),
    ),
  );
  await ready(page);
  await settled(page);
  await dismiss(page);
  await page.locator('.toolbar [data-action="settings"]').click();
  const rows = await page
    .locator('.music-list li')
    .evaluateAll((items) => items.map((li) => Math.round(li.getBoundingClientRect().height)));
  expect(rows).toHaveLength(9);
  // One height for every row: hosted Linux measures them all at 43px, this Mac at 44px.
  expect(new Set(rows).size).toBe(1);
  expect(rows[0]).toBeGreaterThanOrEqual(43);
  const track = await page
    .locator('.music-track')
    .first()
    .evaluate((b) => [
      b.getBoundingClientRect().height,
      b.parentElement!.getBoundingClientRect().height,
    ]);
  expect(track[0]).toBe(track[1]);
});

/** Playing a score drew the list afresh from its top, and the score just pressed was gone. */
test('the score just played stays in sight on a short screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone keeps its music list inside Settings');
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
  await expect(last).toBeFocused();
  const place = await last.evaluate((track) => {
    const list = track.closest('.music-list')!;
    const [row, frame] = [track.getBoundingClientRect(), list.getBoundingClientRect()];
    return {
      scrolls: list.scrollHeight > list.clientHeight,
      above: Math.max(0, frame.top - row.top),
      below: Math.max(0, row.bottom - frame.bottom),
    };
  });
  expect(place).toEqual({ scrolls: true, above: 0, below: 0 });
});

/** The panel gives up height as more comes within reach, and it came off the list's foot. */
test('the score just played stays in sight as more comes within reach', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A phone keeps its music list inside Settings');
  await page.addInitScript(() =>
    localStorage.setItem(
      'the-way:music-unlocked',
      JSON.stringify(['first-light', 'lantern-lanes', 'a-great-calm']),
    ),
  );
  const save = JSON.parse(readFileSync('tests/fixtures/saves/v10-saved-route.json', 'utf8'));
  await page.setViewportSize({ width: 1024, height: 600 });
  await ready(page, parseSave(save).state);
  await dismiss(page);
  await settled(page);
  await page.locator('.toolbar [data-action="music"]').click();
  const last = page.locator('.music-panel .music-track').last();
  await last.click();
  await expect(last).toBeFocused();
  const height = () => page.locator('.music-panel').evaluate((panel) => panel.clientHeight);
  const before = await height();
  // The saved route's bar stands already; the shore's own actions join it down on the beach.
  await expect(async () => {
    for (const key of ['d', 'd', 'd', 's']) await page.keyboard.press(key, { delay: 200 });
    await expect(page.locator('#action-tray')).toBeVisible({ timeout: 250 });
  }).toPass({ timeout: 15_000 });
  await expect.poll(height).toBeLessThan(before - 20);
  await expect(last).toBeFocused();
  await expect
    .poll(() =>
      last.evaluate((track) => {
        const [row, frame] = [track, track.closest('.music-list')!].map((node) =>
          node.getBoundingClientRect(),
        );
        return Math.max(0, frame!.top - row!.top, row!.bottom - frame!.bottom);
      }),
    )
    .toBe(0);
});
