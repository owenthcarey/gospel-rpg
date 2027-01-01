import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { chapters } from '../../src/content/campaign/chapters';
import { allInteractables } from '../../src/content/region';
import { parseSave } from '../../src/persistence/schema';
import { contextView } from '../../src/ui/views/campaign';

const folder = 'tests/fixtures/saves/';
it('captions every neighbor’s and place’s page alike, in whichever region it opens', () => {
  const stories = Object.values(chapters).map((chapter) => chapter.title.toUpperCase());
  const seen = new Set<string>();
  for (const name of readdirSync(folder)) {
    const { state } = parseSave(JSON.parse(readFileSync(folder + name, 'utf8')));
    for (const place of allInteractables) {
      const body = contextView(place.id, state)?.body ?? '';
      const caption = /class="eyebrow">(ORIGINAL [^<]*)</.exec(body)?.[1];
      if (!caption) continue;
      seen.add(place.id);
      // What the page is, and for a piece of work that has one, the name of its story.
      const [kind, story, ...rest] = caption.split(' · ');
      expect(kind, place.id).toBe(
        `ORIGINAL ${place.kind === 'person' ? 'CONVERSATION' : 'NARRATION'}`,
      );
      if (story) expect(stories, place.id).toContain(story);
      expect(rest, place.id).toEqual([]);
    }
  }
  for (const id of ['tamar', 'neri', 'adina', 'road-spring', 'ruth', 'joel', 'leah'])
    expect(seen).toContain(id);
});
