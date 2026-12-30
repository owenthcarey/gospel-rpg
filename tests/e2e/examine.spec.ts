import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { newGame } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { examineText } from '../../src/content/examine';
import { interactables } from '../../src/content/region';
import { ready, settled, exported, dismiss, examined } from '../helpers/connection-browser';

test('Examine describes a distant person without moving or changing the journey and stays in messages', async ({
  page,
}) => {
  await ready(page);
  const before = await exported(page);
  await dismiss(page);
  await settled(page);
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  const simon = page.locator('.world-label[data-value="simon"]');
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const description = examineText(interactables.find((place) => place.id === 'simon')!);

  await simon.click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Talk-to Simon', exact: true })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Examine Simon', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(simon).toBeFocused();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('.world-click-feedback')).toBeHidden();
  await examined(page, description);
  await expect(player).toHaveAttribute('transform', position!);
  await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 });
  await expect(player).toHaveAttribute('transform', position!);

  await page.getByRole('button', { name: 'Recent game messages', exact: true }).click();
  await expect(page.locator('.message-list')).toContainText(description);
  await page.keyboard.press('Escape');
  await settled(page);
  const after = await exported(page);
  // The ordinary session clock advances while the toast fades; Examine changes no journey data.
  expect(after.playTime).toBeGreaterThanOrEqual(before.playTime);
  expect(after).toEqual({ ...before, playTime: after.playTime });
});

/**
 * The cove's fish rack is two posts, a pole and a row of hanging fish. A right-click among them
 * found nothing to examine, only Walk here, so a classic player's first look at it went
 * unanswered. Its frame now answers as a whole, and a plain click there still walks.
 */
test('a rack of open work answers Examine across its frame, and a click there still walks', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Examine by right-click needs a mouse');
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v9-cove-berthed.json', 'utf8')),
  ).state;
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-open-work', /^fish_rack /);
  const [, left, top, right, bottom] = (await canvas.getAttribute('data-open-work'))!
    .split(' ')
    .map(Number);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const line = sceneryExamine('fish_rack')!;
  // Nine points across the middle of its frame, posts, fish and the gaps between them alike.
  // Before, two of the nine found it.
  const points = [0.3, 0.5, 0.7].flatMap((fx) =>
    [0.3, 0.5, 0.7].map((fy) => [left! + fx * (right! - left!), top! + fy * (bottom! - top!)]),
  );
  const answered: boolean[] = [];
  for (const [x, y] of points) {
    await page.mouse.click(x!, y!, { button: 'right' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem').first()).toHaveText('Walk here');
    answered.push(
      (await menu.getByRole('menuitem', { name: `Examine ${line.name}`, exact: true }).count()) ===
        1,
    );
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  }
  expect(answered).toEqual(points.map(() => true));
  const [x, y] = points[0]!;
  await page.mouse.click(x!, y!, { button: 'right' });
  await menu.getByRole('menuitem', { name: `Examine ${line.name}`, exact: true }).click();
  await expect(menu).toBeHidden();
  await examined(page, line.text);
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  await page.mouse.click(x!, y!);
  await expect(player).not.toHaveAttribute('transform', position!, { timeout: 15_000 });
});

/**
 * Shrubs and wildflowers are scattered over open ground as one drawn mesh each, and nothing
 * answered for them: a right-click on a bush found only Walk here. Each plant now has an
 * undrawn box around it that answers Examine, and a plain click on one still walks there.
 */
test('a shrub and a clump of wildflowers answer Examine, and a click on one still walks', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Examine by right-click needs a mouse');
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v9-cove-berthed.json', 'utf8')),
  ).state;
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-plants', /^shrub \S+ \S+ flowers \S+ \S+$/);
  const [, sx, sy, , fx, fy] = (await canvas.getAttribute('data-plants'))!.split(' ').map(Number);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  for (const [id, x, y] of [
    ['shrub', sx!, sy!],
    ['flowers', fx!, fy!],
  ] as const) {
    const line = sceneryExamine(id)!;
    await page.mouse.click(x, y, { button: 'right' });
    await expect(menu.getByRole('menuitem')).toHaveText([
      'Walk here',
      `Examine ${line.name}`,
      'Cancel',
    ]);
    await menu.getByRole('menuitem', { name: `Examine ${line.name}`, exact: true }).click();
    await expect(menu).toBeHidden();
    await examined(page, line.text);
  }
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  await page.mouse.click(sx!, sy!);
  await expect(player).not.toHaveAttribute('transform', position!, { timeout: 15_000 });
});

/**
 * The village shows the props of its later stories from the first morning: a rocking bench by
 * the landing, cargo and a plank at the working landing. Until its story began, each took every
 * click meant for it and did nothing: no walk, no hover and no Choose Option. A resting prop is
 * now scenery: the ground under it is walked to, and it answers Examine as the thing it is.
 */
test('a story prop standing by before its story is walked to and examined like scenery', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Examine by right-click needs a mouse');
  // A first morning, a few paces south of the bench that a later story mends.
  await ready(page, { ...newGame(), position: { x: 3, z: 5.4 } });
  await dismiss(page);
  await settled(page);
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-dormant', /^landing-bench /);
  const [, left, top, right, bottom] = (await canvas.getAttribute('data-dormant'))!
    .split(' ')
    .map(Number);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  const line = sceneryExamine('bench_loose')!;
  const points = [0.3, 0.5, 0.7].flatMap((fx) =>
    [0.3, 0.5, 0.7].map((fy) => [left! + fx * (right! - left!), top! + fy * (bottom! - top!)]),
  );
  // Every point across the bench opens Choose Option with Walk here first. Before, those on
  // the bench opened nothing at all.
  const answered: number[][] = [];
  for (const point of points) {
    await page.mouse.click(point[0]!, point[1]!, { button: 'right' });
    await expect(menu.getByRole('menuitem').first()).toHaveText('Walk here');
    if (await menu.getByRole('menuitem', { name: `Examine ${line.name}`, exact: true }).count())
      answered.push(point);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  }
  expect(answered.length).toBeGreaterThanOrEqual(3);
  const [x, y] = answered[0]!;
  // Resting there, the pointer says what a click will do, and that there is one thing more.
  await page.mouse.move(x! + 2, y! + 2);
  await page.mouse.move(x!, y!);
  await expect(page.locator('.world-walk-hint')).toHaveText('Walk here');
  await expect(page.locator('.world-walk-hint')).toHaveAttribute('data-more', '1');
  await page.mouse.click(x!, y!, { button: 'right' });
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Walk here',
    `Examine ${line.name}`,
    'Cancel',
  ]);
  await menu.getByRole('menuitem', { name: `Examine ${line.name}`, exact: true }).click();
  await examined(page, line.text);
  const player = page.locator('#minimap-player');
  const position = await player.getAttribute('transform');
  await page.mouse.click(x!, y!);
  await expect(player).not.toHaveAttribute('transform', position!, { timeout: 15_000 });
});

/** On a small laptop the window of a close look covered the middle of the view, where the
    traveler stands: they and the boat they were reading about were both behind it. */
test('a close look leaves the thing it describes in sight, and gives the view back', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 631 });
  const save = JSON.parse(await readFile('tests/fixtures/saves/v9-ready-to-cross.json', 'utf8'));
  await ready(page, parseSave(save).state);
  await dismiss(page);
  await settled(page);
  await page.locator('#hud [data-action="map"]:visible').first().click();
  await page.locator('.map-destinations [data-value="boat-study"]').click();
  const look = page.locator('#overlay > .dialogue-box');
  await expect(look).toBeVisible({ timeout: 30_000 });
  // How far the boat's name stands above the window's top.
  const above = () =>
    page.evaluate(() => {
      const name = document.querySelector('.world-label[data-value="boat-study"]')!;
      const top = document.querySelector('#overlay > .dialogue-box')!.getBoundingClientRect().top;
      return top - name.getBoundingClientRect().bottom;
    });
  await expect.poll(above).toBeGreaterThan(0);
  const name = page.locator('.world-label[data-value="boat-study"]');
  const raised = (await name.boundingBox())!.y;
  await page.keyboard.press('Escape');
  await expect(look).toHaveCount(0);
  await expect.poll(async () => (await name.boundingBox())!.y - raised).toBeGreaterThan(40);
});
