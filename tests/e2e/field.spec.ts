import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { THRESHING_FLOOR_EXAMINE, sceneryExamine } from '../../src/content/scenery-examine';
import { parseSave } from '../../src/persistence/schema';
import { ready, settled, exported, dismiss } from '../helpers/connection-browser';

test('the farm keeps a wheat field that is drawn, mapped, examined and walked through', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const { state } = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8')),
  );
  // At the south edge of the field, with the standing wheat in plain view beyond.
  await ready(page, { ...state, position: { x: -6.2, z: -13.4 } });
  await dismiss(page);
  await settled(page);
  const before = await exported(page);
  await dismiss(page);

  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-field', /^wheat /);
  // The minimap shows the field as one patch under the paths.
  await expect(page.locator('.minimap .map-field')).toHaveCount(1);

  // Wheat and sheaves are really drawn, at both qualities, within the frame's budget.
  for (const quality of ['high', 'low']) {
    await page.getByRole('button', { name: 'Settings and saves' }).click();
    await page.locator('[data-setting="quality"]').selectOption(quality);
    await dismiss(page);
    await settled(page);
    await canvas.press('F3');
    const drawn = (asset: string) =>
      page.locator(`.asset-diagnostics [data-asset="${asset}"] td`).nth(2);
    for (const asset of ['wheat', 'sheaf'])
      await expect
        .poll(async () => Number(await drawn(asset).textContent()), { message: asset })
        .toBeGreaterThan(0);
    const calls = page.locator('.diagnostics-table tr', { hasText: 'drawCalls' }).locator('td');
    expect(Number(await calls.textContent())).toBeLessThanOrEqual(quality === 'high' ? 300 : 130);
    await dismiss(page);
  }

  if (!isMobile) {
    const [, x, y] = (await canvas.getAttribute('data-field'))!.split(' ').map(Number);
    const menu = page.getByRole('menu', { name: 'Choose Option' });
    // It is open ground, so walking is the plain click; Examine is offered beside it.
    await page.mouse.click(x!, y!, { button: 'right' });
    await expect(menu.getByRole('menuitem').first()).toHaveText('Walk here');
    await menu.getByRole('menuitem', { name: 'Examine Wheat', exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(page.locator('#toast')).toContainText(sceneryExamine('wheat')!.text);

    // And the traveler wades in among the stalks.
    const player = page.locator('#minimap-player');
    const position = await player.getAttribute('transform');
    await page.mouse.click(x!, y!);
    await expect(player).not.toHaveAttribute('transform', position!, { timeout: 15_000 });
  }

  const after = await exported(page);
  // Only the clock and where the traveler stands may differ: a field changes no journey data.
  expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
  expect(errors).toEqual([]);
});

test('the road keeps a vineyard that is drawn, mapped, examined and walked between', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const { state } = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8')),
  );
  // West of the rows, looking along the alleys.
  await ready(page, { ...state, position: { x: 7, z: 0 } });
  await dismiss(page);
  await settled(page);
  const before = await exported(page);
  await dismiss(page);

  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-field', /^vine /);
  // The minimap shows each row, and no patch of grain.
  await expect(page.locator('.minimap .map-row')).toHaveCount(3);
  await expect(page.locator('.minimap .map-field')).toHaveCount(0);

  for (const quality of ['high', 'low']) {
    await page.getByRole('button', { name: 'Settings and saves' }).click();
    await page.locator('[data-setting="quality"]').selectOption(quality);
    await dismiss(page);
    await settled(page);
    await canvas.press('F3');
    const drawn = page.locator('.asset-diagnostics [data-asset="vine"] td').nth(2);
    await expect.poll(async () => Number(await drawn.textContent())).toBeGreaterThan(0);
    const calls = page.locator('.diagnostics-table tr', { hasText: 'drawCalls' }).locator('td');
    expect(Number(await calls.textContent())).toBeLessThanOrEqual(quality === 'high' ? 300 : 130);
    await dismiss(page);
  }

  if (!isMobile) {
    const [, x, y] = (await canvas.getAttribute('data-field'))!.split(' ').map(Number);
    const menu = page.getByRole('menu', { name: 'Choose Option' });
    await page.mouse.click(x!, y!, { button: 'right' });
    await expect(menu.getByRole('menuitem').first()).toHaveText('Walk here');
    await menu.getByRole('menuitem', { name: 'Examine Vines', exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(page.locator('#toast')).toContainText(sceneryExamine('vine')!.text);

    // A click on the middle row brings the traveler into an alley beside it, not onto it.
    const player = page.locator('#minimap-player');
    const position = await player.getAttribute('transform');
    await page.mouse.click(x!, y!);
    await expect(player).not.toHaveAttribute('transform', position!, { timeout: 15_000 });
    // The map is six units to the meter with north at the top: z = 2 or z = 0, never 1.
    await expect(player).toHaveAttribute('transform', /^translate\([\d.]+,(84|96)\)$/, {
      timeout: 20_000,
    });
  }

  const after = await exported(page);
  expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
  expect(errors).toEqual([]);
});

test('Nain keeps a threshing floor that is drawn, mapped, examined and walked on', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const { state } = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v7-road-complete.json', 'utf8')),
  );
  // Between the road and the gap in the kerb.
  await ready(page, { ...state, position: { x: 4, z: -9 } });
  await dismiss(page);
  await settled(page);
  const before = await exported(page);
  await dismiss(page);

  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-floor', /^threshing /);
  await expect(page.locator('.minimap .map-floor')).toHaveCount(1);

  // The furniture and the kerb's stones are really drawn, at both qualities, within budget.
  for (const quality of ['high', 'low']) {
    await page.getByRole('button', { name: 'Settings and saves' }).click();
    await page.locator('[data-setting="quality"]').selectOption(quality);
    await dismiss(page);
    await settled(page);
    await canvas.press('F3');
    const drawn = (asset: string) =>
      page.locator(`.asset-diagnostics [data-asset="${asset}"] td`).nth(2);
    for (const asset of ['threshing_sledge', 'grain_heap', 'straw_heap', 'rock'])
      await expect
        .poll(async () => Number(await drawn(asset).textContent()), { message: asset })
        .toBeGreaterThan(0);
    const calls = page.locator('.diagnostics-table tr', { hasText: 'drawCalls' }).locator('td');
    expect(Number(await calls.textContent())).toBeLessThanOrEqual(quality === 'high' ? 300 : 130);
    await dismiss(page);
  }

  if (!isMobile) {
    const [, x, y] = (await canvas.getAttribute('data-floor'))!.split(' ').map(Number);
    const menu = page.getByRole('menu', { name: 'Choose Option' });
    // The floor is ground: walking is the plain click, and Examine is offered beside it.
    await page.mouse.click(x!, y!, { button: 'right' });
    await expect(menu.getByRole('menuitem').first()).toHaveText('Walk here');
    await menu.getByRole('menuitem', { name: 'Examine Threshing floor', exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(page.locator('#toast')).toContainText(THRESHING_FLOOR_EXAMINE.text);

    // A plain click walks the traveler onto it.
    const player = page.locator('#minimap-player');
    const position = await player.getAttribute('transform');
    await page.mouse.click(x!, y!);
    await expect(player).not.toHaveAttribute('transform', position!, { timeout: 15_000 });
  }

  const after = await exported(page);
  expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
  expect(errors).toEqual([]);
});

for (const scene of [
  {
    name: 'the road keeps its flock in a sheepfold',
    save: 'v7-road-investigation',
    region: 'galilean-road',
    // Just outside the gap in the fold's north wall.
    position: { x: -9, z: -7 },
    assets: ['low_wall', 'sheep', 'olive'],
  },
  {
    name: 'the reed landing dries its cut reeds',
    save: 'v11-reed-rock-crossing-low',
    region: 'reed-landing',
    // Between the row of bundles and the path up from the pier.
    position: { x: -8, z: 2 },
    assets: ['reed_bundle', 'reed_screen', 'mat_rolled'],
  },
  {
    name: 'a fig tree shades the spring beside the road',
    save: 'v7-road-investigation',
    region: 'galilean-road',
    // On the road, with the spring to the west and the fig beyond it.
    position: { x: -2, z: 0 },
    assets: ['fig_tree', 'spring_marker', 'olive'],
  },
  {
    name: 'a fig tree stands by the road outside the gate of Nain',
    save: 'v7-road-complete',
    region: 'nain-gate',
    position: { x: -2, z: -9 },
    assets: ['fig_tree', 'sheep', 'threshing_sledge', 'town_gate'],
  },
  {
    name: 'the farm keeps bees in clay hives by the pasture wall',
    save: 'v8-living-galilee-complete',
    region: 'roadside-farm',
    // Among the goats, a few steps south of the hives.
    position: { x: 9, z: -10 },
    assets: ['beehive', 'low_wall', 'goat'],
    bees: 8,
  },
  {
    name: 'the cove dries its catch on a rack above the landing',
    save: 'v9-cove-berthed',
    region: 'sheltered-cove',
    // On the path up from the pier, with the rack to the west.
    position: { x: 0, z: -3 },
    assets: ['fish_rack', 'amphora', 'landing_pier'],
  },
  {
    name: 'a stone seat waits where the cove path runs out at the lookout',
    save: 'v9-cove-berthed',
    region: 'sheltered-cove',
    // At the end of the path east from the camp, with the seat just past it.
    position: { x: 6, z: 4 },
    assets: ['stone_seat', 'cove_headland', 'rock'],
  },
  {
    name: 'an olive mill stands by the road up into the lanes',
    save: 'v6-living-capernaum',
    region: 'capernaum-lanes',
    // On the road up from the shore, with the mill and its donkey to the east.
    position: { x: 2, z: -11 },
    assets: ['olive_mill', 'donkey', 'low_wall'],
  },
  {
    name: 'Nain keeps a well inside its gate',
    save: 'v7-road-complete',
    region: 'nain-gate',
    // On the street just inside the gate, with the well to the west.
    position: { x: 0, z: 3 },
    assets: ['well', 'town_gate', 'house'],
  },
  {
    name: 'the bakehouse grinds its grain on a hand mill by the door',
    save: 'v6-interrupted-repair',
    region: 'bakehouse',
    // Inside the door, with the mill in the corner to the west.
    position: { x: -2, z: -4 },
    assets: ['hand_mill', 'oven', 'flour_sack'],
  },
  {
    name: 'a loom leans on the gathering house front beside its door',
    save: 'v6-living-capernaum',
    region: 'capernaum-lanes',
    // Below the house front, with the loom just to the north.
    position: { x: 2, z: 8 },
    assets: ['loom', 'house_large', 'doorway'],
  },
] as const)
  test(`${scene.name}, drawn at both qualities within the draw budget`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const { state } = parseSave(
      JSON.parse(await readFile(`tests/fixtures/saves/${scene.save}.json`, 'utf8')),
    );
    expect(state.region).toBe(scene.region);
    await ready(page, { ...state, position: scene.position });
    await dismiss(page);
    await settled(page);
    const before = await exported(page);
    await dismiss(page);

    const canvas = page.locator('#game-canvas');
    for (const quality of ['high', 'low']) {
      await page.getByRole('button', { name: 'Settings and saves' }).click();
      await page.locator('[data-setting="quality"]').selectOption(quality);
      await dismiss(page);
      await settled(page);
      await canvas.press('F3');
      const drawn = (asset: string) =>
        page.locator(`.asset-diagnostics [data-asset="${asset}"] td`).nth(2);
      for (const asset of scene.assets)
        await expect
          .poll(async () => Number(await drawn(asset).textContent()), { message: asset })
          .toBeGreaterThan(0);
      const calls = page.locator('.diagnostics-table tr', { hasText: 'drawCalls' }).locator('td');
      expect(Number(await calls.textContent())).toBeLessThanOrEqual(quality === 'high' ? 300 : 130);
      await dismiss(page);
    }

    if ('bees' in scene) {
      // The bees are about, and moving; Reduce motion sits them down on the lids.
      const bees = async () => (await canvas.getAttribute('data-bees'))!.split(' ');
      expect(Number((await bees())[0])).toBe(scene.bees);
      const first = (await bees()).join(' ');
      await expect.poll(async () => (await bees()).join(' ')).not.toBe(first);
      await page.getByRole('button', { name: 'Settings and saves' }).click();
      await page.locator('[data-setting="reducedMotion"]').check();
      await dismiss(page);
      await settled(page);
      const held = (await bees()).join(' ');
      await page.waitForTimeout(600);
      expect((await bees()).join(' ')).toBe(held);
      await page.getByRole('button', { name: 'Settings and saves' }).click();
      await page.locator('[data-setting="reducedMotion"]').uncheck();
      await dismiss(page);
    }

    const after = await exported(page);
    // Scenery changes no journey data: only the clock may differ.
    expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
    expect(errors).toEqual([]);
  });
