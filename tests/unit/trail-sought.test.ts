import { describe, expect, it } from 'vitest';
import { suggestStory } from '../../src/content/exploration/suggestions';
import { noticeFor } from '../../src/content/notices';
import { markedTarget, transition } from '../../src/game/quest';
import type { GameEvent, GameState } from '../../src/game/types';
import { campaignQuest, neighborhoodMap } from '../../src/ui/views/campaign';
import { journeyOverview } from '../../src/ui/views/exploration';
import { journeyMap } from '../../src/ui/views/journey';
import { roadAction, roadAt, roadStart } from '../helpers/road';

const hinted = (state: GameState, times: number): GameState =>
  Array.from({ length: times }).reduce<GameState>(
    (s) => transition(s, { type: 'road-hint' }),
    state,
  );
const noted = (state: GameState, id: 'spring' | 'terrace') =>
  transition(roadAt(state, 'road-' + id), { type: 'road-evidence', id });
/** Both markers noted and read aright, with the shelter still to find. */
const interpreted = () =>
  transition(roadAt(noted(noted(searching(), 'spring'), 'terrace'), 'tamar'), {
    type: 'road-interpret',
    id: 'shelter',
  });
const searching = () => roadAction(roadStart(), 'trail-accept');

/**
 * Tamar's story is a search: the card gives a clue, and three hints each say a little more, the
 * last that "the path now leads to the marker". The arrow, both maps and the journal had pointed
 * at it from the start, so there was nothing to look for and nothing left for a hint to tell.
 */
describe('What Tamar remembers is the traveler’s to find', () => {
  it('has no mark over it until the last hint gives it one', () => {
    for (const hints of [0, 1, 2]) {
      const s = hinted(searching(), hints);
      expect(s.road.trail.hint).toBe(hints);
      expect(markedTarget(s)).toBeUndefined();
      expect(neighborhoodMap(s, true)).not.toContain('map-target');
    }
    const told = hinted(searching(), 3);
    expect(markedTarget(told)).toBe('road-spring');
    expect(neighborhoodMap(told, true)).toContain('map-target');
  });

  it('is marked again as soon as there is someone to go back to', () => {
    const one = noted(searching(), 'terrace');
    expect(markedTarget(one)).toBeUndefined();
    const both = noted(one, 'spring');
    expect(markedTarget(both)).toBe('tamar');
    // Asked to tell Tamar, the card went on offering the clues instead of the walk to her.
    expect(campaignQuest(one)).toContain('Review the clues');
    expect(campaignQuest(both)).toContain('Tell Tamar');
    expect(campaignQuest(both)).toContain('Follow the path');
  });

  it('keeps the way back to that road marked from elsewhere', () => {
    const s = searching();
    expect(markedTarget({ ...s, region: 'capernaum-lanes' })).toBe('to-road');
    expect(markedTarget({ ...s, region: 'roadside-farm' })).toBe('farm-exit');
  });

  it('leaves the fork to the traveler once the marks are read', () => {
    const s = interpreted();
    expect(s.road.trail.stage).toBe('interpreted');
    expect(markedTarget(s)).toBeUndefined();
    expect(markedTarget({ ...s, region: 'roadside-farm' })).toBeUndefined();
    expect(markedTarget({ ...s, region: 'nain-gate' })).toBe('nain-exit');
    expect(journeyMap(s)).not.toContain('Next passage for your tracked story');
    expect(journeyMap(s)).not.toContain('within this region');
    expect(journeyMap(s)).toContain('Your tracked story is a search.');
    const told = hinted(s, 3);
    expect(markedTarget(told)).toBe('to-farm');
    expect(journeyMap(told)).toContain('Next passage for your tracked story');
  });

  it('is not named by the journal under the clue that asks for it', () => {
    const card = (s: GameState) =>
      journeyOverview(s).match(
        /<article class="opportunity [^>]*data-story="trail".*?<\/article>/s,
      )![0];
    for (const s of [searching(), interpreted()]) {
      expect(suggestStory(s, 'trail')).toMatchObject({
        destination: undefined,
        region: 'galilean-road',
      });
      expect(card(s)).toContain('The Galilean road</p>');
      expect(card(s)).toContain('Review the clues');
      expect(card(s)).not.toContain('Follow the path');
    }
    expect(card(hinted(searching(), 3))).toContain('Follow the path');
  });

  it('is told by the notice for the first marker only as far as the hints have gone', () => {
    const notice = (s: GameState) => {
      const event: GameEvent = { type: 'road-evidence', id: 'spring' };
      const before = roadAt(s, 'road-spring');
      return noticeFor(event, before, transition(before, event));
    };
    expect(notice(searching())).toBe('You note the marker. One more remains along the road.');
    expect(notice(hinted(searching(), 2))).toContain('the paired stones on the eastern rise');
  });

  it('changes nothing for a traveler who follows another story', () => {
    const s = transition(searching(), { type: 'track-story', story: 'nain' });
    expect(markedTarget(s)).toBe('to-nain');
  });
});
