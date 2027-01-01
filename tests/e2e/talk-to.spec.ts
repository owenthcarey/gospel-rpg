import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { BYSTANDER_GREETINGS, ownGreeting } from '../../src/content/chatter';
import { ready, settled, exported, dismiss, examined } from '../helpers/connection-browser';

test('an unnamed neighbor answers Talk-to over their head and in the chatbox', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Choose Option by right-click needs a mouse');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // In the lanes beside the courtyard table, where two neighbors with no names sit at bread.
  const save = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v6-living-capernaum.json', 'utf8')),
  ).state;
  await ready(page, save);
  await dismiss(page);
  await settled(page);
  const before = await exported(page);
  await dismiss(page);
  const canvas = page.locator('#game-canvas');
  await expect(canvas).toHaveAttribute('data-bystander', /^life-table-neighbor-\d \S+ \S+$/);
  const at = async () =>
    (await canvas.getAttribute('data-bystander'))!.split(' ').slice(1).map(Number) as [
      number,
      number,
    ];
  // Everyone here with no marker of their own is one of the radar's yellow dots, as the
  // animals are: the two at the table and the neighbors out in the lanes at the least.
  const people = page.locator('.minimap .minimap-people circle');
  await expect(people).not.toHaveCount(0);
  expect(await people.count()).toBeGreaterThanOrEqual(4);
  const dot = (group: string) =>
    page
      .locator(`.minimap .${group} circle`)
      .first()
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.fill, style.stroke, style.r].join(' ');
      });
  expect(await dot('minimap-people')).toBe(await dot('minimap-creatures'));
  expect(await dot('minimap-people')).toMatch(/^rgb\(255, 228, 53\) /);
  // One of them is out walking, so its dot moves.
  const spots = () =>
    people.evaluateAll((dots) =>
      dots.map((node) => node.getAttribute('cx') + ',' + node.getAttribute('cy')).join(' '),
    );
  const stood = await spots();
  await expect.poll(spots, { timeout: 30_000 }).not.toBe(stood);
  const menu = page.getByRole('menu', { name: 'Choose Option' });
  // Whoever is greeted says their own word first, once, and then the common greetings in turn.
  const met = new Set<string>();
  let turn = 0;
  const expected = async () => {
    const who = (await canvas.getAttribute('data-bystander'))!.split(' ')[0]!;
    const own = met.has(who) ? undefined : ownGreeting(who);
    met.add(who);
    return own ?? BYSTANDER_GREETINGS.villager[turn++]!;
  };
  const overhead = page.locator('.overhead-line.animal-call');

  // Choose Option leads with the greeting, as it does with a named person's own action.
  const [x, y] = await at();
  const first = await expected();
  // At the courtyard table that is a word about the table.
  expect(['There is room on the bench.', 'Good bread, this.']).toContain(first);
  await page.mouse.click(x, y, { button: 'right' });
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Talk-to Villager',
    'Walk here',
    'Examine Villager',
    'Cancel',
  ]);
  const waved = page.waitForFunction(
    () => document.querySelector('#game-canvas')?.getAttribute('data-actor-pose') === 'Greet',
    null,
    { timeout: 30_000 },
  );
  await menu.getByRole('menuitem', { name: 'Talk-to Villager', exact: true }).click();
  await waved;
  // Their word stands over them in yellow and is read in the chatbox as speech.
  await expect(overhead.filter({ hasText: first })).toBeVisible();
  await examined(page, 'Villager: ' + first);
  const said = page.locator('.chat-log li').last();
  await expect(said.locator('.chat-name')).toHaveText('Villager:');
  await expect(said.locator('.chat-said')).toHaveText(first);
  // It is written across none of the names on screen, read in one frame as they are placed.
  expect(
    await page.evaluate((text) => {
      const word = [...document.querySelectorAll('.animal-call')]
        .find((node) => node.textContent === text)!
        .getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('.world-label')]
        .filter((name) => !name.hidden && name.offsetWidth > 0)
        .filter((name) => {
          const box = name.getBoundingClientRect();
          return (
            box.left < word.right &&
            box.right > word.left &&
            box.top < word.bottom &&
            box.bottom > word.top
          );
        })
        .map((name) => name.textContent);
    }, first),
  ).toEqual([]);
  // Said and done: the word fades as an animal's does.
  await expect(overhead.filter({ hasText: first })).toHaveCount(0, { timeout: 15_000 });

  // Hovering names the plain click, and the plain click does it: they answer with something new.
  const [hx, hy] = await at();
  const second = await expected();
  expect(second).not.toBe(first);
  await page.mouse.move(hx + 3, hy + 3);
  await page.mouse.move(hx, hy);
  await expect(page.locator('.world-action-hint')).toHaveText('Talk-to Villager');
  await page.mouse.click(hx, hy);
  await expect(overhead.filter({ hasText: second })).toBeVisible();
  await examined(page, 'Villager: ' + second);
  // Their words stay under Public and out of Game, with what the traveler says aloud.
  await page.locator('[data-chat-filter="game"]').click();
  await expect(page.locator('.chat-log')).not.toContainText(second);
  await page.locator('[data-chat-filter="public"]').click();
  await expect(page.locator('.chat-log')).toContainText(second);

  // A greeting is company on the way and nothing more: the journey is as it was.
  const after = await exported(page);
  expect(after).toEqual({ ...before, playTime: after.playTime, position: after.position });
  expect(errors).toEqual([]);
});
