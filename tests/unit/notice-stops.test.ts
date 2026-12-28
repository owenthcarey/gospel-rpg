import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { chapters } from '../../src/content/campaign/chapters';
import { noticeFor } from '../../src/content/notices';
import { transition } from '../../src/game/quest';
import { newGame, type GameEvent } from '../../src/game/types';

describe('the first morning’s notices', () => {
  it('each end as a sentence does, as every other notice in the game ends', () => {
    // "Chapter begun · A place by the water" stood alone without its stop.
    const events: GameEvent[] = [
      { type: 'accept-quest' },
      { type: 'collect', item: 'net' },
      { type: 'collect', item: 'bread' },
      { type: 'deliver' },
      { type: 'listen' },
    ];
    let state = newGame();
    const said: string[] = [];
    for (const event of events) {
      const next = transition(state, event);
      const notice = noticeFor(event, state, next);
      if (notice) said.push(notice);
      state = next;
    }
    expect(said).toContain('Chapter begun · A place by the water.');
    for (const notice of said) expect(notice).toMatch(/[.?!]$/);
  });
});

// Opening Through the roof or At the gate raised a notice of its title and reference beside
// the title card that already shows them; the lake's two accounts open with the card alone.
it('lets each Gospel account open with its title card alone', () => {
  const s = newGame();
  const opening: GameEvent[] = [
    { type: 'enter-scene' },
    { type: 'campaign-action', id: 'roof-enter' },
    { type: 'road-action', id: 'nain-enter' },
    { type: 'lake-action', id: 'enter' },
  ];
  for (const event of opening) expect(noticeFor(event, s, s), event.type).toBeUndefined();
});

it('names the story a completion notice speaks of, as the congratulations scroll does', () => {
  // Ezra's said “Village story complete” over a scroll that called it “An ordinary morning”.
  const files = [
    'notices',
    'campaign/actions',
    'galilee/actions',
    'harbor/actions',
    'life/actions',
  ];
  const titles = new Set([
    // The first errand comes before the stories the journal lists.
    'A place by the water',
    ...Object.values(chapters).map((chapter) => chapter.title),
  ]);
  const named = files.flatMap((file) =>
    [
      ...readFileSync(`src/content/${file}.ts`, 'utf8').matchAll(
        /['`]“?([A-Z][^'`]*?)”? complete ·/g,
      ),
    ].map((match) => match[1]!),
  );
  expect(named.length).toBeGreaterThan(12);
  for (const title of named) expect(titles).toContain(title);
});
