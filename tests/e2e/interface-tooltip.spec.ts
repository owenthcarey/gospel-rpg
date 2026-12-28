import { test, expect } from '@playwright/test';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/**
 * A stone tab named itself twice under the mouse: Journal in the corner, as the classic client
 * does, and a second later "Travel journal (J)" in the system's own tooltip box beside it.
 */
test('a hovered interface control is named in the corner without a browser tooltip', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Hover belongs to the desktop pointer');
  await ready(page);
  await settled(page);
  await dismiss(page);
  const journal = page.locator('.toolbar [data-action="journal"]');
  const satchel = page.locator('.toolbar [data-action="inventory"]');
  const hint = page.locator('.interface-hint');
  await expect(journal).toHaveAttribute('title', 'Travel journal (J)');
  await journal.hover();
  await expect(hint).toHaveText('Journal');
  await expect(journal).not.toHaveAttribute('title');
  // Moving on to the next tab gives the first its tooltip back and holds the second's.
  await satchel.hover();
  await expect(hint).toHaveText('Satchel');
  await expect(journal).toHaveAttribute('title', 'Travel journal (J)');
  await expect(satchel).not.toHaveAttribute('title');
  // Back over the world, every title is where it was.
  await page.mouse.move(500, 300);
  await expect(hint).toBeHidden();
  await expect(satchel).toHaveAttribute('title', 'Satchel (I)');
  await expect(page.locator('[data-quiet-title]')).toHaveCount(0);
  // The minimap reads as the ground does, and a walk it starts redraws it without the box.
  const minimap = page.locator('.minimap');
  const box = (await minimap.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4);
  await expect(hint).toHaveText('Walk here');
  await expect(minimap).not.toHaveAttribute('title');
  const player = page.locator('#minimap-player');
  const start = await player.getAttribute('transform');
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.4);
  await expect.poll(() => player.getAttribute('transform')).not.toBe(start);
  await expect(minimap).not.toHaveAttribute('title');
  await page.mouse.move(500, 300);
  await expect(minimap).toHaveAttribute('title', 'Click to walk. Enter opens the local map.');
});

/**
 * A window's cross and the journal's stories are named too. The words used to outlive a window
 * closed under a mouse that did not move, as an item's did when Escape closed the satchel.
 */
test('the corner names a window’s controls and forgets them with the window', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Hover belongs to the desktop pointer');
  await ready(page);
  await settled(page);
  await dismiss(page);
  const hint = page.locator('.interface-hint');
  const ground = page.locator('.world-walk-hint, .world-action-hint');
  await page.mouse.move(500, 300);
  await page.keyboard.press('j');
  const story = page.locator('.panel [data-action="open-story"]').first();
  const title = await story.evaluate(
    (button) => button.closest('article')!.querySelector('h3')!.textContent!,
  );
  await story.hover();
  await expect(hint).toHaveText('Read ' + title);
  await expect(hint.locator('.interface-hint-item')).toHaveCSS('color', 'rgb(255, 144, 64)');
  await page.locator('.panel .panel-header [data-action="close"]').hover();
  await expect(hint).toHaveText('Close');
  // On a short screen the window's frame stands where the words would be.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 1024, height: 600 });
  await expect(hint).toBeHidden();
  await page.setViewportSize(size);
  await page.locator('.panel .panel-header [data-action="close"]').hover();
  await expect(hint).toHaveText('Close');
  await expect(hint).toBeVisible();
  // The mouse stays where it is while the window goes from under it.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(hint).toBeHidden();
  await expect(ground.filter({ visible: true })).toHaveCount(1);
  // The emotes stand over the world without stopping it, and go the same way.
  await page.locator('.toolbar [data-action="emotes"]').click();
  await page.locator('.emote-grid button').first().hover();
  await expect(hint).toHaveText('Perform Wave');
  await expect(ground.filter({ visible: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.emote-grid')).toBeHidden();
  await expect(hint).toBeHidden();
  await expect(ground.filter({ visible: true })).toHaveCount(1);
});

/** Safari's engine never says a control was entered when it comes back under a still mouse. */
test('the corner names a control as soon as the mouse stirs over it', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Hover belongs to the desktop pointer');
  await ready(page);
  await settled(page);
  await dismiss(page);
  await page.evaluate(() =>
    window.addEventListener('pointerover', (event) => event.stopImmediatePropagation(), true),
  );
  const map = (await page.locator('.toolbar [data-action="map"]').boundingBox())!;
  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  await page.mouse.move(map.x + map.width / 2 + 2, map.y + map.height / 2);
  await expect(page.locator('.interface-hint')).toHaveText('Map');
  await expect(page.locator('.interface-hint')).toBeVisible();
});
