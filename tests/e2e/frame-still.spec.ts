import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { importSave } from '../../src/persistence/schema';
import { dismiss, ready, settled } from '../helpers/connection-browser';

/** How far the document has scrolled, and how far it could. */
const frame = () => ({
  scrolled: [window.scrollX, window.scrollY],
  room: document.documentElement.scrollHeight - window.innerHeight,
  top: Math.round(document.querySelector('#ui')!.getBoundingClientRect().top),
});

test('a reading brought into view moves its window’s page, never the frame', async ({ page }) => {
  const state = importSave(
    await readFile('tests/fixtures/saves/v7-road-investigation.json', 'utf8'),
  ).state;
  // A phone held wide: the journal's page is far longer than the window that holds it.
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page, state);
  await dismiss(page);
  await settled(page);
  expect(await page.evaluate(frame)).toEqual({ scrolled: [0, 0], room: 0, top: 0 });

  await page.getByRole('button', { name: 'Review the clues', exact: true }).click();
  const journal = page.getByRole('dialog');
  await expect(journal).toBeVisible();
  const clues = journal.locator('.road-evidence h3');
  await expect(clues).toBeFocused();
  // The clues are brought to the top of the journal's own page, which has scrolled to them...
  const body = journal.locator('.panel-body');
  await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(100);
  const [page_, heading] = [(await body.boundingBox())!, (await clues.boundingBox())!];
  expect(heading.y).toBeGreaterThanOrEqual(page_.y);
  expect(heading.y + heading.height).toBeLessThanOrEqual(page_.y + page_.height);
  // ...and the frame has not moved, nor been given anywhere to move to.
  expect(await page.evaluate(frame)).toEqual({ scrolled: [0, 0], room: 0, top: 0 });
  expect((await journal.boundingBox())!.y).toBeGreaterThanOrEqual(0);

  // Words kept for a screen reader stay within the screen, whichever line of the page they
  // belong to: one left below the window is what gave the frame its room to scroll.
  const hidden = await journal
    .locator('.sr-only')
    .evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().bottom)));
  expect(hidden.length).toBeGreaterThan(0);
  expect(Math.max(...hidden)).toBeLessThanOrEqual(390);
  // That holds without the clip at the screen's edge, for a browser that has no such clip.
  await page.addStyleTag({ content: '#app { overflow: visible !important; }' });
  expect(await page.evaluate(frame)).toEqual({ scrolled: [0, 0], room: 0, top: 0 });

  // Scrolled to its end and back by hand, the page is still the only thing that moves.
  await body.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  expect(await page.evaluate(frame)).toEqual({ scrolled: [0, 0], room: 0, top: 0 });
});
