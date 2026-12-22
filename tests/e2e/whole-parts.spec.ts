import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../../src/persistence/schema';
import { ready } from '../helpers/connection-browser';

/**
 * At 320px an autosave's line broke inside its scene, "A way" above "through the roof". Its place,
 * progress and time now each move to the next line whole.
 */
test('a save slot’s place, progress and time each keep whole', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v5-interrupted-roof.json', 'utf8')),
  ).state;
  await ready(page, state);
  await page.getByRole('button', { name: 'Settings and saves' }).click();
  const line = page.locator('.save-slot small').first();
  await expect(line).toContainText('A way through the roof');
  const parts = await line.evaluate((node) =>
    [...node.querySelectorAll('.whole-part')].map((part) => {
      const range = document.createRange();
      range.selectNodeContents(part);
      return {
        text: part.textContent,
        lines: new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size,
      };
    }),
  );
  expect(parts.map((part) => part.text)).toEqual([
    'Through the roof ·',
    'A way through the roof ·',
    expect.any(String),
  ]);
  for (const part of parts) expect(part.lines, part.text!).toBe(1);
});

/** A map destination's "Tamar’s resting place · Company for the road" left "road" on its own. */
test('a map destination’s line keeps each part whole', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v8-channel-prepared.json', 'utf8')),
  ).state;
  await ready(page, state);
  await page.locator('.toolbar [data-action="map"]').click();
  const line = page.locator('.map-destinations small', { hasText: 'Company for the road' });
  await expect(line).toBeVisible();
  const parts = await line.evaluate((node) =>
    [...node.querySelectorAll('.whole-part')].map((part) => {
      const range = document.createRange();
      range.selectNodeContents(part);
      return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    }),
  );
  expect(parts).toEqual([1, 1]);
});

/** On a phone "Inspect ·" stood alone above "Water and a" and "carved branch". */
test('a long phrase in the destination list runs on from the part before it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v7-companion-waiting.json', 'utf8')),
  ).state;
  await ready(page, state);
  await page.locator('.toolbar [data-action="map"]').click();
  const line = page.locator('.map-destinations small', { hasText: 'Water and a carved branch' });
  await expect(line).toBeVisible();
  const middles = await line.evaluate((node) => {
    const phrase = [...node.childNodes].find((child) => child.textContent!.includes('Water'))!;
    const text = phrase.firstChild ?? phrase;
    const range = document.createRange();
    const start = text.textContent!.indexOf('Water');
    range.setStart(text, start);
    range.setEnd(text, start + 'Water'.length);
    return [node.querySelector('.whole-part')!, range].map((part) => {
      const box = part.getBoundingClientRect();
      return (box.top + box.bottom) / 2;
    });
  });
  expect(Math.abs(middles[0]! - middles[1]!)).toBeLessThan(4);
});

/** A Gospel scene's eyebrow broke "SCENE 3" above "OF 8" at 320px. */
test('a Gospel scene’s eyebrow keeps its scene count whole', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const state = parseSave(
    JSON.parse(await readFile('tests/fixtures/saves/v5-interrupted-roof.json', 'utf8')),
  ).state;
  await ready(page, state);
  const eyebrow = page.locator('.scene-heading .eyebrow');
  await expect(eyebrow).toHaveText('THROUGH THE ROOF · SCENE 3 OF 8');
  const lines = await eyebrow.evaluate((node) =>
    [...node.querySelectorAll('.whole-part')].map((part) => {
      const range = document.createRange();
      range.selectNodeContents(part);
      return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    }),
  );
  expect(lines).toEqual([1, 1]);
});
