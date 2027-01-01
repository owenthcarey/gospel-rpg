import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { activeInteractables } from '../../src/content/region';
import { dialogueFor, journalEntries } from '../../src/content/story';
import { EXPLORATION_REGIONS } from '../../src/game/campaign/types';
import { parseSave } from '../../src/persistence/schema';
import { homeContext } from '../../src/ui/views/connection';
import { contextView } from '../../src/ui/views/campaign';

const saves = 'tests/fixtures/saves/';

/** What is told, with whatever somebody says or has written left out. */
const told = (text: string) => text.replace(/<[^>]+>/g, ' ').replace(/“[^”]*”/g, '');

describe('The world speaks to the traveler', () => {
  it('says “you” of a place, where the journal says “I”', () => {
    const own: string[] = [];
    let read = 0;
    for (const file of readdirSync(saves)) {
      const { state } = parseSave(JSON.parse(readFileSync(saves + file, 'utf8')));
      for (const region of EXPLORATION_REGIONS) {
        const s = { ...structuredClone(state), region };
        for (const { id, kind, name } of activeInteractables(s)) {
          const view = homeContext(id, s) ?? contextView(id, s);
          const talk = view ? undefined : dialogueFor(id, s);
          if (talk?.provenance === 'Original dialogue') continue;
          read += 1;
          const text = view
            ? [...view.body.matchAll(/<p class="panel-lead">([\s\S]*?)<\/p>/g)].join(' ')
            : talk!.text;
          // A line that is all a neighbor's own words is theirs to say “I” in.
          const spoken = kind === 'person' || !!homeContext(id, s);
          if (spoken && !/“/.test(text) && !text.includes(name)) continue;
          if (/\b(I|my|me)\b/.test(told(text))) own.push(`${id}: ${told(text).trim()}`);
        }
      }
    }
    expect(read).toBeGreaterThan(500);
    expect([...new Set(own)]).toEqual([]);
  });
  it('speaks of Ezra as you left him, looking out from the shore', () => {
    const { state } = parseSave(
      JSON.parse(readFileSync(saves + 'v10-way-home-complete.json', 'utf8')),
    );
    const from = (villageStory: typeof state.villageStory) =>
      dialogueFor('viewpoint', { ...state, villageStory }).text;
    expect(from('not-started')).toMatch(/Ezra has an invitation for you\.$/);
    expect(from('exploring')).toMatch(/Ezra would like to hear what you remember of it\.$/);
    expect(from('complete')).not.toContain('invitation');
  });
  it('tells a study as it is seen, and the journal keeps it as it was lived', () => {
    const { state } = parseSave(
      JSON.parse(readFileSync(saves + 'v10-way-home-complete.json', 'utf8')),
    );
    for (const id of ['landing', 'net']) {
      expect(told(dialogueFor(id + '-study', state).text)).not.toMatch(/\bI\b/);
      expect(journalEntries['note-' + id]!.text).toMatch(/\bI\b/);
    }
  });
});
