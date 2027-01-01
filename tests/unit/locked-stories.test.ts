import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { chapters, storyStatus } from '../../src/content/campaign/chapters';
import type { StoryTrack } from '../../src/game/campaign/types';
import { newGame } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { lockedStory, OPENS_AFTER } from '../../src/ui/views/story-parts';

const ids = Object.keys(chapters) as StoryTrack[];
const folder = 'tests/fixtures/saves/';
const journeys = [
  newGame(),
  ...readdirSync(folder).map(
    (name) => parseSave(JSON.parse(readFileSync(folder + name, 'utf8'))).state,
  ),
];
it('names the story each locked one truly waits for', () => {
  const met = new Set<StoryTrack>();
  for (const state of journeys)
    for (const id of ids) {
      const after = OPENS_AFTER[id];
      const waits = !!after && storyStatus(state, after) !== 'complete';
      expect(storyStatus(state, id) === 'unavailable', id).toBe(waits);
      if (waits) met.add(id);
    }
  // Every story but the first chapter, Ezra's morning and the landing is locked in some journey.
  expect(met.size).toBe(ids.length - 3);
});
it('gives every locked story the same card, and an account its transcript', () => {
  for (const [id, after] of Object.entries(OPENS_AFTER) as [StoryTrack, StoryTrack][]) {
    const card = lockedStory(id);
    expect(card).toContain(`<h3>${chapters[id].title}</h3>`);
    expect(card).toContain('data-status="unavailable"');
    expect(card).toContain(`Available after your reflection in ${chapters[after].title}.`);
    expect(card.includes('data-action="transcript"'), id).toBe(
      chapters[id].label.startsWith('Chapter'),
    );
  }
});
