import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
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
