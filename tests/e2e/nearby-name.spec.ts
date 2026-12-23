import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';
import { completedJourney } from '../helpers/connection';

/**
 * The nearby button read "Explore The terrace marker" in one gold, the place's name and its
 * capital article lost in the sentence; the classic menus mark a name by its colour instead.
 */
test('the nearby button names a place in the menus’ cyan', async ({ page }) => {
  const save = readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  const button = page.locator('#nearby-action');
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleName('Inspect Terrace marker');
  const name = button.locator('.nearby-name');
  await expect(name).toHaveText('Terrace marker');
  await expect(name).toHaveClass(/is-object/);
  await expect(name).toHaveCSS('color', 'rgb(0, 255, 255)');
});

// A key cap printed on a button was read as part of its name: "Journal J", "E Inspect Terrace
// marker". The key is named as the button's shortcut instead.
test('the tabs and the nearby action are named without their key, given as a shortcut', async ({
  page,
  isMobile,
}) => {
  const save = readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8');
  await ready(page, parseSave(JSON.parse(save)).state);
  await dismiss(page);
  await settled(page);
  for (const [name, key] of [
    ['Journal', 'J'],
    ['Satchel', 'I'],
    ['Map', 'M'],
  ] as const) {
    const tab = page.getByRole('button', { name, exact: true });
    await expect(tab).toHaveCount(1);
    await expect(tab).toHaveAttribute('aria-keyshortcuts', key);
  }
  const nearby = page.locator('#nearby-action');
  await expect(nearby).toHaveAccessibleName('Inspect Terrace marker');
  await expect(nearby).toHaveAttribute('aria-keyshortcuts', 'E');
  // A window's way back was "Return to your journey Esc".
  await page.getByRole('button', { name: 'Journal', exact: true }).click();
  const back = page.locator('.panel-footer [data-action="close"]');
  await expect(back).toHaveAccessibleName('Return to your journey');
  await expect(back).toHaveAttribute('aria-keyshortcuts', 'Escape');
  await back.click();
  // The local map's north mark, drawn as "N" and an arrow, was read as a lone "N".
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(page.locator('.large-map-north')).toBeVisible();
  expect(await page.getByRole('dialog').ariaSnapshot()).not.toMatch(/text: "?N"?$/m);
  await page.keyboard.press('Escape');
  // The playing track's note is drawn for the eye; the track's name already says "playing".
  if (!isMobile) {
    await page.getByRole('button', { name: 'Music', exact: true }).click();
    const list = page.getByRole('list', { name: 'Music unlocked on your journey' });
    const note = await list
      .locator('.current > button')
      .evaluate((track) => getComputedStyle(track, '::after').content);
    expect(note).toContain('♪');
    expect(await list.ariaSnapshot()).not.toContain('♪');
    // So is the chat line's "Traveler:" prompt, which was read after the save notice.
    await expect(page.locator('.chat-say-name')).toHaveText('Traveler:');
    expect(await page.locator('.traveler-card').ariaSnapshot()).not.toContain('Traveler:');
  }
});

/**
 * At 320px the verb and the name were separate pieces of the button's row, each wrapping on its
 * own: "Approach" stood beside a column of "View / over / the lake".
 */
test('a narrow nearby button wraps its verb and name as one phrase', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await ready(page, completedJourney());
  await dismiss(page);
  const button = page.locator('#nearby-action');
  await expect(button).toContainText('Approach View over the lake');
  const lines = await button.evaluate((node) => {
    const name = node.querySelector('.nearby-name')!;
    const tops = new Set(
      [...node.querySelectorAll('.nearby-name, .nearby-text')].flatMap((part) =>
        [...part.getClientRects()].map((rect) => Math.round(rect.top)),
      ),
    );
    return { lines: tops.size, nameLines: name.getClientRects().length };
  });
  // Two lines in all, the name beginning on the verb's line and running on to the next.
  expect(lines.lines).toBe(2);
  expect(lines.nameLines).toBe(2);
});
