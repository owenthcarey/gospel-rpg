import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { chapters } from '../../src/content/campaign/chapters';
import { allInteractables } from '../../src/content/region';
import type { GameState } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { contextView } from '../../src/ui/views/campaign';
import { harborContext } from '../../src/ui/views/harbor';

/** A neighbor's or place's page, as the game's window opens it. */
const pageOf = (id: string, state: GameState) =>
  (harborContext(id, state) ?? contextView(id, state))?.body ?? '';

const folder = 'tests/fixtures/saves/';
const journeys = readdirSync(folder).map(
  (name) => parseSave(JSON.parse(readFileSync(folder + name, 'utf8'))).state,
);
it('captions every neighbor’s and place’s page alike, in whichever region it opens', () => {
  const abouts = [...Object.values(chapters).map(({ title }) => title), 'An imagined shore'];
  const seen = new Set<string>();
  for (const state of journeys)
    for (const place of allInteractables) {
      const body = pageOf(place.id, state);
      expect(body, place.id).not.toMatch(/ORIGINAL (CONVERSATION|DIALOGUE|NARRATION)/);
      const caption = /class="caption-source">(Original (?:dialogue|narration)[^<]*)</.exec(body);
      // The way home's visits name their neighbor and place in a line of their own.
      if (!caption || body.includes('home-encounter')) continue;
      seen.add(place.id);
      const [kind, about, ...rest] = caption[1]!.split(' · ');
      expect(kind, place.id).toBe(
        place.kind === 'person' ? 'Original dialogue' : 'Original narration',
      );
      if (about) expect(abouts, place.id).toContain(about);
      expect(rest, place.id).toEqual([]);
    }
  for (const id of ['tamar', 'neri', 'adina', 'road-spring', 'ruth', 'joel', 'leah', 'eliab'])
    expect(seen).toContain(id);
});
it('offers the account’s transcript at each place it is told from', () => {
  for (const [id, transcript, region] of [
    ['house-viewpoint', 'roof', 'gathering-house'],
    ['nain-viewpoint', 'nain', 'nain-gate'],
    ['storm-viewpoint', 'storm', 'sheltered-cove'],
  ] as const) {
    const pages = journeys
      .filter((state) => state.road.chapter.stage === 'complete')
      .map((state) => pageOf(id, { ...state, region }));
    expect(pages.length).toBeGreaterThan(5);
    for (const page of pages)
      expect(page, id).toContain(`data-action="transcript" data-value="${transcript}"`);
  }
});
