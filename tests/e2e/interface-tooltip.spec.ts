import { test, expect } from '@playwright/test';
import { ready, settled } from '../helpers/connection-browser';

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
  await page.getByRole('button', { name: 'Close menu', exact: true }).click();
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
