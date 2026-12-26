import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import {
  BUTTERFLY_EXAMINE,
  SPARROW_EXAMINE,
  sceneryExamine,
} from '../../src/content/scenery-examine';
import { CREATURE_CALLS, CREATURE_TOUCH, regionWildlife } from '../../src/content/wildlife';
import { newGame } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { ready, settled, exported, dismiss, examined } from '../helpers/connection-browser';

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
    await examined(page, sceneryExamine('donkey')!.text);
    await expect(page.getByRole('dialog')).toBeHidden();
    // Examining an animal is a look, never a walk.
    await expect(player).toHaveAttribute('transform', position!);

    // Petting one is a walk over to it, then a pat.
    await page.mouse.click(x!, y!, { button: 'right' });
    await expect(menu.getByRole('menuitem').first()).toHaveText('Pet Donkey');
    // The traveler reaches out as well as saying so: watch for the gesture from now on,
    // since it lasts only a moment.
    const reached = page.waitForFunction(
      () => document.querySelector('#game-canvas')?.getAttribute('data-action-motion') === 'Use',
      null,
      { timeout: 30_000 },
    );
    await menu.getByRole('menuitem', { name: 'Pet Donkey', exact: true }).click();
    await reached;
    // The pat reads in the chatbox, as an examine does, not as a notice.
    await examined(page, CREATURE_TOUCH.donkey!.text);
    await expect(player).not.toHaveAttribute('transform', position!);

    // As with a person, hovering names the plain click and the plain click does it.
    // A second pat folds into the first line's count, as repeated game messages do.
    const pat = page.locator('.chat-log li').last();
    const [, hx, hy] = (await canvas.getAttribute('data-nearest-animal'))!.split(' ').map(Number);
    await page.mouse.move(hx! + 3, hy! + 3);
    await page.mouse.move(hx!, hy!);
    await expect(page.locator('.world-action-hint')).toHaveText('Pet Donkey');
    await page.mouse.click(hx!, hy!);
    await expect(pat.locator('.chat-repeat')).toHaveText('(×2)', { timeout: 30_000 });
    await expect(pat).toContainText(CREATURE_TOUCH.donkey!.text);
  }

  // Reduce motion holds every animal where it stands, and takes the gulls out of the sky
  // rather than hanging them there.
  await page.getByRole('button', { name: 'Settings and saves', exact: true }).click();
  await page.locator('[data-setting="reducedMotion"]').check();
  await dismiss(page);
  await settled(page);
  const grounded = placed.filter((animal) => animal.asset !== 'gull');
  expect(grounded.length).toBeLessThan(placed.length);
  await expect(page.locator('.minimap .minimap-creatures circle')).toHaveCount(grounded.length);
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
    await examined(page, BUTTERFLY_EXAMINE.text);
  }

  const after = await exported(page);
  // Only the clock and where the traveler stands may differ: animals change no journey data.
  expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
  expect(errors).toEqual([]);
});

test('a cat keeps its place by the bakehouse oven and lets itself be stroked', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const { state } = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v6-interrupted-repair.json', 'utf8')),
  );
  // Across the floor from the oven, with the cat in plain view.
  await ready(page, { ...state, position: { x: 1.5, z: 4.4 } });
  await dismiss(page);
  await settled(page);
  const before = await exported(page);
  await dismiss(page);

  expect(regionWildlife('bakehouse').map((c) => c.asset)).toEqual(['cat']);
  await expect(page.locator('.minimap .minimap-creatures circle')).toHaveCount(1);
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-nearest-animal', /^cat /);
  const first = await dots(page);
  // Now and then it says so, in yellow over its head, as the classic games show it.
  const call = page.locator('.overhead-chat .animal-call');
  await expect(call).toHaveText(CREATURE_CALLS.cat!.calls[0]!, { timeout: 60_000 });
  await expect(call).toHaveCSS('color', 'rgb(255, 255, 0)');
  await expect(call).toHaveCount(0, { timeout: 10_000 });
  if (!isMobile) {
    const [, x, y] = (await canvas.getAttribute('data-nearest-animal'))!.split(' ').map(Number);
    const menu = page.getByRole('menu', { name: 'Choose Option' });
    await page.mouse.click(x!, y!, { button: 'right' });
    await expect(menu.getByRole('menuitem').first()).toHaveText('Pet Cat');
    await menu.getByRole('menuitem', { name: 'Examine Cat', exact: true }).click();
    await examined(page, sceneryExamine('cat')!.text);
    await page.mouse.click(x!, y!, { button: 'right' });
    await menu.getByRole('menuitem', { name: 'Pet Cat', exact: true }).click();
    await expect(page.locator('.chat-log li').last()).toContainText(CREATURE_TOUCH.cat!.text, {
      timeout: 30_000,
    });
    await examined(page, CREATURE_TOUCH.cat!.text);
    // And it answers.
    await expect(call).toHaveText(CREATURE_CALLS.cat!.answer!);
  }
  // It sits and washes, and never gets up: its dot stays where it was.
  await page.waitForTimeout(6_000);
  expect(await dots(page)).toEqual(first);

  const after = await exported(page);
  expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
  expect(errors).toEqual([]);
});

test('a sparrow on the wing answers Examine, as the butterflies under it do', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Choose Option opens on a right-click, which a phone does not have.');
  // A hosted runner draws few frames a second, and a bird can fly from under the pointer
  // between one and the next, so catching one can take a good many tries there.
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const { state } = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8')),
  );
  await ready(page, state);
  await dismiss(page);
  await settled(page);
  const before = await exported(page);
  await dismiss(page);

  const canvas = page.locator('#game-canvas');
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const offer = menu.getByRole('menuitem', { name: 'Examine Sparrow', exact: true });
  // The flock never lands, so point at whichever bird is nearest the middle until one is caught.
  await expect(async () => {
    await page.keyboard.press('Escape');
    const [kind, x, y] = ((await canvas.getAttribute('data-bird')) ?? '').split(' ');
    expect(kind).toBe('sparrow');
    await page.mouse.click(Number(x), Number(y), { button: 'right' });
    await expect(offer).toBeVisible({ timeout: 400 });
  }).toPass({ timeout: 100_000 });
  // A bird is a living thing: its name reads in yellow, and looking at it is all there is to do.
  // Caught over a wall or a tree, the menu names that after it.
  const lines = await menu.getByRole('menuitem').allTextContents();
  expect(lines.slice(0, 2)).toEqual(['Walk here', 'Examine Sparrow']);
  expect(lines.at(-1)).toBe('Cancel');
  for (const line of lines.slice(2, -1)) expect(line).toMatch(/^Examine /);
  await offer.click();
  await examined(page, SPARROW_EXAMINE.text);

  const after = await exported(page);
  expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
  expect(errors).toEqual([]);
});

/** The corner went on offering to pet an animal after it had walked out from under the mouse. */
test('an animal that wanders off takes its name out of the corner', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A finger has no resting place to read');
  await ready(page, { ...newGame(), position: { x: -8, z: -14 } });
  await dismiss(page);
  await settled(page);
  const canvas = page.locator('#game-canvas');
  const hint = page.locator('.world-action-hint');
  await expect(async () => {
    const [name, x, y] = (await canvas.getAttribute('data-nearest-animal'))!.split(' ');
    expect(name).toBe('sheep');
    await page.mouse.move(Number(x) + 3, Number(y) + 3);
    await page.mouse.move(Number(x), Number(y));
    await expect(hint).toHaveText('Pet Sheep', { timeout: 1_000 });
  }).toPass();
  // The mouse stays where it is. Whatever comes next, it is not the sheep that left.
  await expect(page.locator('.world-walk-hint')).toBeVisible();
  await expect(hint).toBeHidden();
});
