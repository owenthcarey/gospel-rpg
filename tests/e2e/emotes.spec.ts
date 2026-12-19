import { test, expect } from '@playwright/test';
import { dismiss, exported, ready, settled } from '../helpers/connection-browser';

test('the Emotes tab plays a gesture without changing the journey and keeps keyboard movement', async ({
  page,
}) => {
  await ready(page);
  const before = await exported(page);
  await dismiss(page);
  await settled(page);
  const tab = page.locator('.toolbar [data-action="emotes"]');
  const panel = page.getByRole('region', { name: 'Emotes' });
  await expect(panel).toBeHidden();
  await tab.click();
  await expect(panel).toBeVisible();
  await expect(tab).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('button')).toHaveCount(14);
  for (const button of await panel.getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  // Under a mouse the corner says what a click will do, as the classic tab does: Perform, and
  // the gesture's name in the items' orange.
  if (await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)) {
    await panel.getByRole('button', { name: 'Wave' }).hover();
    const hint = page.locator('.interface-hint');
    await expect(hint).toHaveText('Perform Wave');
    await expect(hint.locator('.interface-hint-item')).toHaveText('Wave');
  }
  // The panel is nonmodal: a gesture plays while the world keeps running.
  await panel.getByRole('button', { name: 'Wave' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(panel).toBeVisible();
  const player = page.locator('#minimap-player');
  const still = await player.getAttribute('transform');
  // Letter keys still walk after choosing a gesture.
  await page.keyboard.down('w');
  await expect.poll(() => player.getAttribute('transform')).not.toBe(still);
  await page.keyboard.up('w');
  // Escape closes the panel and returns focus to its tab; a menu also closes it.
  await panel.getByRole('button', { name: 'Bow' }).focus();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(tab).toBeFocused();
  await tab.click();
  await page.locator('.toolbar [data-action="journal"]').click();
  await expect(panel).toBeHidden();
  await dismiss(page);
  const after = await exported(page);
  expect({ ...after, position: before.position, playTime: before.playTime }).toEqual(before);
});

/**
 * On a phone the panel hung from the tabs over the right of the quest card: the card's title
 * and its button were cut mid-word, "Show steps" lay under the gestures and "Choose a story"
 * stayed in reach beside them. There the panel is a sheet of the card's own width.
 */
test('on a narrow screen the open Emotes panel covers the quest card whole', async ({ page }) => {
  await ready(page);
  await settled(page);
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 600, height: 960 },
  ]) {
    await page.setViewportSize(viewport);
    const panel = page.getByRole('region', { name: 'Emotes' });
    if (await panel.isHidden()) await page.locator('.toolbar [data-action="emotes"]').click();
    await expect(panel).toBeVisible();
    const place = await page.evaluate(() => {
      const card = document.querySelector('.quest-card')!.getBoundingClientRect();
      const sheet = document.querySelector('#emote-panel')!.getBoundingClientRect();
      const reach = [...document.querySelectorAll<HTMLElement>('.quest-card button')]
        .filter((button) => button.checkVisibility())
        .filter((button) => {
          // In reach: the card's own control is what a tap at its middle would land on.
          const box = button.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return !!hit && button.contains(hit);
        })
        .map((button) => button.textContent!.trim());
      return {
        // The card is either covered from edge to edge or not touched at all.
        across: sheet.left <= card.left + 1 && sheet.right >= card.right - 1,
        reach,
        inside: sheet.right <= innerWidth && sheet.left >= 0 && sheet.bottom <= innerHeight,
      };
    });
    expect(place, `${viewport.width}×${viewport.height}`).toEqual({
      across: true,
      reach: [],
      inside: true,
    });
    for (const button of await panel.getByRole('button').all()) {
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  }
  // Held wide, a phone's card is a narrow column the panel does not reach.
  await page.setViewportSize({ width: 667, height: 375 });
  const apart = await page.evaluate(() => {
    const card = document.querySelector('.quest-card')!.getBoundingClientRect();
    const sheet = document.querySelector('#emote-panel')!.getBoundingClientRect();
    return sheet.left >= card.right;
  });
  expect(apart).toBe(true);
});

/**
 * A place's plaque stands for a few seconds after arriving, clear of the frame as it stood
 * when the plaque went up. A side panel opened in that time was not counted: on a phone the
 * plaque lay over the lower gestures until it faded.
 */
test('a side panel opened under the arrival plaque moves the plaque clear', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The plaque lasts 4.6 seconds; held longer here, a slow runner still finds it standing.
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) =>
      real(
        handler,
        delay === 3700 || delay === 4600 ? delay * 6 : delay,
        ...rest,
      )) as typeof setTimeout;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin your journey', exact: true }).click();
  const plaque = page.locator('.chapter-card');
  await expect(plaque).toHaveCSS('opacity', '1');
  const lies = () =>
    page.evaluate(() => {
      const card = document.querySelector('.chapter-card');
      const inner = card?.querySelector('.chapter-card-inner')?.getBoundingClientRect();
      const panel = document.querySelector('#emote-panel')!.getBoundingClientRect();
      if (!card || !inner) return 'gone';
      // With nowhere clear to stand, the plaque yields and is not drawn.
      if (getComputedStyle(card).visibility === 'hidden') return 'yielded';
      return panel.width > 0 &&
        inner.left < panel.right &&
        inner.right > panel.left &&
        inner.top < panel.bottom &&
        inner.bottom > panel.top
        ? 'over the panel'
        : 'clear';
    });
  expect(await lies()).toBe('clear');
  await page.locator('.toolbar [data-action="emotes"]').click();
  await expect(page.getByRole('region', { name: 'Emotes' })).toBeVisible();
  await expect.poll(lies).toMatch(/^(clear|yielded)$/);
  // And it is still the plaque that was moved, not one that had already gone.
  await expect(plaque).toHaveCount(1);
});
