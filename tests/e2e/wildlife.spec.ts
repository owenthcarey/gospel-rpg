import { test, expect, type Page } from '@playwright/test';
import { BUTTERFLY_EXAMINE, sceneryExamine } from '../../src/content/scenery-examine';
import { CREATURE_TOUCH, regionWildlife } from '../../src/content/wildlife';
import { newGame } from '../../src/game/types';
import { ready, settled, exported, dismiss } from '../helpers/connection-browser';

const dots = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.minimap .minimap-creatures circle')].map(
      (dot) => dot.getAttribute('cx') + ',' + dot.getAttribute('cy'),
    ),
  );

test('village animals wander as yellow dots, answer Examine and Pet and leave the journey alone', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Beside the donkey tethered behind the market, which stays where it is put.
  await ready(page, { ...newGame(), position: { x: -7, z: -9.5 } });
  await dismiss(page);
  await settled(page);
  const before = await exported(page);
  await dismiss(page);

  const placed = regionWildlife('capernaum');
  await expect(page.locator('.minimap .minimap-creatures circle')).toHaveCount(placed.length);
  const first = await dots(page);
  expect(new Set(first).size).toBe(placed.length);
  // Somebody ambles off within a few rests.
  await expect
    .poll(async () => (await dots(page)).join(' '), { timeout: 30_000 })
    .not.toBe(first.join(' '));

  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-nearest-animal', /^donkey /);
  if (!isMobile) {
    const [, x, y] = (await canvas.getAttribute('data-nearest-animal'))!.split(' ').map(Number);
    const player = page.locator('#minimap-player');
    const position = await player.getAttribute('transform');
    const menu = page.getByRole('menu', { name: 'Choose Option' });
    await page.mouse.click(x!, y!, { button: 'right' });
    await menu.getByRole('menuitem', { name: 'Examine Donkey', exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(page.locator('#toast')).toContainText(sceneryExamine('donkey')!.text);
    await expect(page.getByRole('dialog')).toBeHidden();
    // Examining an animal is a look, never a walk.
    await expect(player).toHaveAttribute('transform', position!);

    // Petting one is a walk over to it, then a pat.
    await page.mouse.click(x!, y!, { button: 'right' });
    await expect(menu.getByRole('menuitem').first()).toHaveText('Pet Donkey');
    await menu.getByRole('menuitem', { name: 'Pet Donkey', exact: true }).click();
    await expect(page.locator('#toast')).toContainText(CREATURE_TOUCH.donkey!.text, {
      timeout: 30_000,
    });
    await expect(player).not.toHaveAttribute('transform', position!);

    // As with a person, hovering names the plain click and the plain click does it.
    await expect(page.locator('#toast')).toBeHidden({ timeout: 15_000 });
    const [, hx, hy] = (await canvas.getAttribute('data-nearest-animal'))!.split(' ').map(Number);
    await page.mouse.move(hx! + 3, hy! + 3);
    await page.mouse.move(hx!, hy!);
    await expect(page.locator('.world-action-hint')).toHaveText('Pet Donkey');
    await page.mouse.click(hx!, hy!);
    await expect(page.locator('#toast')).toContainText(CREATURE_TOUCH.donkey!.text);
  }

  // Reduce motion holds every animal where it stands.
  await page.getByRole('button', { name: 'Settings and saves', exact: true }).click();
  await page.locator('[data-setting="reducedMotion"]').check();
  await dismiss(page);
  await settled(page);
  const held = await dots(page);
  await page.waitForTimeout(6_000);
  expect(await dots(page)).toEqual(held);

  // Butterflies are no dots; held still, each sits on its flower and answers a right-click.
  const [count, bx, by] = (await canvas.getAttribute('data-butterflies'))!.split(' ').map(Number);
  expect(count).toBeGreaterThan(0);
  if (!isMobile) {
    const menu = page.getByRole('menu', { name: 'Choose Option' });
    await page.mouse.click(bx!, by!, { button: 'right' });
    await menu.getByRole('menuitem', { name: 'Examine Butterfly', exact: true }).click();
    await expect(page.locator('#toast')).toContainText(BUTTERFLY_EXAMINE.text);
  }

  const after = await exported(page);
  // Only the clock and where the traveler stands may differ: animals change no journey data.
  expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
  expect(errors).toEqual([]);
});
