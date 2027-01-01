import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { chapters, storyStatus, trackedChapter } from '../../src/content/campaign/chapters';
import { suggestStory } from '../../src/content/exploration/suggestions';
import type { StoryTrack } from '../../src/game/campaign/types';
import type { GameState } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { campaignSummary } from '../../src/ui/views/campaign';
import { episodeSummary, questView } from '../../src/ui/views/episode';
import { galileeSummary } from '../../src/ui/views/galilee';
import { harborSummary } from '../../src/ui/views/harbor';
import { lakeSummary } from '../../src/ui/views/lake';
import { roadSummary } from '../../src/ui/views/road';

const folder = 'tests/fixtures/saves/';
const journeys = readdirSync(folder).map(
  (name) => [name, parseSave(JSON.parse(readFileSync(folder + name, 'utf8'))).state] as const,
);
const lanes = ['roof', 'neighbors', 'table', 'belonging', 'rest'] as const;
const pages: Partial<Record<StoryTrack, (s: GameState) => string>> = {
  main: episodeSummary,
  ...Object.fromEntries(lanes.map((id) => [id, (s: GameState) => campaignSummary(s, id)])),
  nain: (s) => roadSummary(s, 'nain'),
  trail: (s) => roadSummary(s, 'trail'),
  company: (s) => roadSummary(s, 'company'),
  harbor: (s) => harborSummary(s, 'harbor'),
  spring: (s) => galileeSummary(s, 'spring'),
  shelter: (s) => galileeSummary(s, 'shelter'),
  storm: (s) => lakeSummary(s, 'storm'),
  crossing: (s) => lakeSummary(s, 'crossing'),
};
it('offers one way on from every unfinished story’s page, and none from a finished one', () => {
  const offered = new Set<StoryTrack>();
  for (const [name, state] of journeys)
    for (const [id, page] of Object.entries(pages) as [StoryTrack, (s: GameState) => string][]) {
      if (storyStatus(state, id) === 'unavailable') continue;
      const next = suggestStory(state, id);
      const html = page(state);
      const ways = html.split(`data-action="follow-story" data-value="${id}"`).length - 1;
      expect(ways, `${name} ${id}`).toBe(next?.available && next.destination ? 1 : 0);
      expect(html, `${name} ${id}`).not.toMatch(/(Find|Go to) the next stop/);
      if (ways) offered.add(id);
    }
  expect([...offered].sort()).toEqual(Object.keys(pages).sort());
});
it('heads each story’s page with the words its card in the list wears', () => {
  const [, state] = journeys.find(([name]) => name === 'v9-crossing-evidence.json')!;
  for (const id of ['harbor', 'spring', 'nain', 'crossing', 'roof'] as const)
    expect(pages[id]!(state), id).toContain(`class="eyebrow">${chapters[id].label}<`);
});
it('closes and heads every optional story’s quest card alike, Ezra’s morning too', () => {
  const cards = new Map<StoryTrack, string>();
  for (const [, state] of journeys)
    for (const id of Object.keys(chapters) as StoryTrack[]) {
      const tracking = { ...state, tracking: id };
      if (trackedChapter(tracking).id === id) cards.set(id, questView(tracking));
    }
  expect(cards.size).toBe(Object.keys(chapters).length);
  for (const [id, card] of cards) {
    const { optional, label, source } = chapters[id];
    expect(card, id).toContain(optional ? 'OPTIONAL STORY' : label.split(' · ')[0]!.toUpperCase());
    expect(card, id).toContain(
      source ? `${source.title} · World English Bible` : 'Optional · Original traveler story',
    );
  }
});
