import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { importSave } from '../../src/persistence/schema';
import { ready, visit } from '../helpers/connection-browser';

/**
 * On the desktop frame a neighbor's speech leaves the world in sight, and a press on the world
 * beside it used to carry the keyboard off to the world: the speech was still open and still
 * the only thing a screen reader had been told it may read, with the focus standing outside it.
 */
test('a press on the world beside a neighbor’s speech leaves the keyboard with the speech', async ({
  page,
}) => {
  const state = importSave(
    readFileSync('tests/fixtures/saves/v7-road-complete.json', 'utf8'),
  ).state;
  await ready(page, state);
  await visit(page, 'adina');
  const speech = page.locator('.conversation-context');
  await expect(speech).toBeVisible();
  const held = () =>
    page.evaluate(() => {
      const active = document.activeElement;
      return {
        inSpeech: !!active?.closest('.conversation-context'),
        on: active?.id || active?.tagName,
      };
    });
  await expect.poll(held).toMatchObject({ inSpeech: true });
  // Somewhere the world itself takes the press. A phone's speech covers the world with its
  // shade, so there is no such place there and nothing to check.
  const worldPoint = () =>
    page.evaluate(() => {
      for (let y = 40; y < innerHeight - 40; y += 30)
        for (let x = 40; x < innerWidth - 40; x += 30)
          if (document.elementFromPoint(x, y)?.id === 'game-canvas') return { x, y };
      return null;
    });
  const point = await worldPoint();
  test.skip(!point, 'the speech covers the world here');
  await page.mouse.click(point!.x, point!.y);
  expect(await held()).toMatchObject({ inSpeech: true });
  // A drag to turn the camera is a press too.
  await page.mouse.move(point!.x, point!.y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(point!.x + 60, point!.y, { steps: 4 });
  await page.mouse.up({ button: 'middle' });
  expect(await held()).toMatchObject({ inSpeech: true });
  await expect(speech).toBeVisible();
  // Once the speech is closed the world takes the keyboard on a press, as it always has.
  await page.keyboard.press('Escape');
  await expect(speech).toBeHidden();
  const open = (await worldPoint())!;
  await page.mouse.click(open.x, open.y);
  await expect.poll(held).toMatchObject({ on: 'game-canvas' });
});
