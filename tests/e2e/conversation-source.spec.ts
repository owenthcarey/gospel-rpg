import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { importSave } from '../../src/persistence/schema';
import { ready, visit } from '../helpers/connection-browser';

/**
 * A neighbor met in the world headed their words with where those words come from, in a style of
 * each region's own (shouted capitals at Nain, a small caption at the cove), while the story's
 * own dialogue gives it on a quiet line underneath. Every conversation now does the latter.
 */
test('a neighbor’s words carry their source on the line beneath them, as Simon’s do', async ({
  page,
}) => {
  const state = importSave(
    readFileSync('tests/fixtures/saves/v7-road-complete.json', 'utf8'),
  ).state;
  await ready(page, state);
  await visit(page, 'adina');
  const words = page.locator('.conversation-context .panel-body');
  const source = words.locator('.dialogue-source');
  await expect(source).toHaveText('Original dialogue · Artistic interpretation');
  // On a phone too, where the panel is held to just over half the height.
  await expect(source).toBeInViewport({ ratio: 1 });
  await expect(words.locator('.eyebrow')).toHaveCount(0);
  // It closes the conversation's words, under the line that continues them.
  const placed = await words.evaluate((body) => {
    const go = body.querySelector('[data-action="close"]')!;
    const foot = body.querySelector('.dialogue-source')!;
    return {
      last: body.lastElementChild === foot,
      afterContinue: !!(go.compareDocumentPosition(foot) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  expect(placed).toEqual({ last: true, afterContinue: true });
});
