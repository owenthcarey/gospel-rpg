import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSave } from '../../src/persistence/schema';
import { STORY_TRACKS, type StoryTrack } from '../../src/game/campaign/types';
import { chapters, trackedChapter, trackLabel } from '../../src/content/campaign/chapters';
import type { GameState } from '../../src/game/types';
import { campaignSummary } from '../../src/ui/views/campaign';
import { homeSummary, statusStories } from '../../src/ui/views/connection';
import { galileeSummary } from '../../src/ui/views/galilee';
import { harborSummary } from '../../src/ui/views/harbor';
import { lakeSummary } from '../../src/ui/views/lake';
import { roadSummary } from '../../src/ui/views/road';
import { trackButton } from '../../src/ui/views/track-button';

const load = (file: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;

describe('the story a list marks as tracked', () => {
  it('is the one the story card shows, after a finished chapter hands on to the next', () => {
    // Chapter III is finished and still the save's track; the card has moved on to Chapter IV.
    const s = load('v7-road-complete.json');
    expect(s.tracking).toBe('nain');
    expect(trackedChapter(s).id).toBe('storm');
    expect(trackLabel(s, 'storm')).toBe('Tracked');
    // Chapter III would only hand on to Chapter IV again, so it offers nothing of its own.
    expect(trackLabel(s, 'nain')).toBeUndefined();
    expect(trackLabel(s, 'main')).toBe('Main story tracked');
    expect(trackLabel(s, 'trail')).toBe('Track this story');
  });
  it('marks exactly one story Tracked in every save', () => {
    for (const file of [
      'v4-complete-episode.json',
      'v6-living-capernaum.json',
      'v7-road-complete.json',
      'v8-channel-prepared.json',
      'v9-afloat.json',
      'v10-way-home-complete.json',
    ]) {
      const s = load(file);
      const tracked = STORY_TRACKS.filter(
        (id) => chapters[id].available(s) && trackLabel(s, id) === 'Tracked',
      );
      const shown = trackedChapter(s).id;
      expect(tracked, file).toEqual(shown === 'main' ? [] : [shown]);
      expect(trackLabel(s, 'main'), file).toMatch(/^(Main story tracked|Track main story)$/);
    }
  });
  it('raises the journal’s tracked buttons as pressed', () => {
    const html = statusStories(load('v7-road-complete.json'), 'all', 'all');
    expect(html.match(/is-tracked/g)).toHaveLength(2);
    expect(html).toContain('>Main story tracked<');
    expect(html).not.toContain('data-value="nain">Track');
  });
  it('is offered the same way on each story’s own page, and pressed on the one followed', () => {
    const base = load('v10-return-visits.json');
    const pages: Partial<Record<StoryTrack, (s: GameState) => string>> = {
      trail: (s) => roadSummary(s, 'trail'),
      roof: (s) => campaignSummary(s, 'roof'),
      spring: (s) => galileeSummary(s, 'spring'),
      crossing: (s) => lakeSummary(s, 'crossing'),
      harbor: (s) => harborSummary(s, 'harbor'),
      home: homeSummary,
    };
    for (const [id, page] of Object.entries(pages) as [StoryTrack, (s: GameState) => string][])
      for (const tracking of ['main', id] as const) {
        const s = { ...base, tracking };
        const own = trackButton(s, id);
        expect(page(s), `${id} while ${tracking} is tracked`).toContain(own);
        expect(own.includes('is-tracked'), id).toBe(own.includes('>Tracked<'));
      }
  });
});

describe('the notice that names the story now tracked', () => {
  it('names a side story after its mark, as it names the main story', async () => {
    const { noticeFor } = await import('../../src/content/notices');
    const { transition } = await import('../../src/game/quest');
    const s = load('v6-living-capernaum.json');
    const say = (story: (typeof STORY_TRACKS)[number]) => {
      const event = { type: 'track-story', story } as const;
      return noticeFor(event, s, transition(s, event));
    };
    const side = STORY_TRACKS.find((id) => id !== 'main' && chapters[id].available(s))!;
    // A title that led a sentence of its own ("A way together is now tracked.") read as a phrase.
    expect(say(side)).toBe(`Story tracked · ${chapters[side].title}.`);
    expect(say('main')).toMatch(/^Main story tracked · .+\.$/);
  });
});
