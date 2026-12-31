import { describe, expect, it } from 'vitest';
import { journeyPlaces, knownRegions } from '../../src/content/journey';
import { newGame } from '../../src/game/types';

describe('the journey map’s places', () => {
  it('describes each place in one sentence', () => {
    for (const [region, place] of Object.entries(journeyPlaces))
      expect(place.description, region).toMatch(/^[A-Z].{20,90}\.$/);
  });

  it('describes the first morning’s only place without what later stories leave there', () => {
    // Capernaum is the one place known before anything has happened, so its line is read then.
    expect(knownRegions(newGame())).toEqual(['capernaum']);
    expect(journeyPlaces.capernaum.description).not.toMatch(/memor|place beside|again|return/i);
  });

  it('leaves what Tamar and Joel ask the traveler to find for them to find', () => {
    expect(journeyPlaces['roadside-farm'].description).not.toMatch(/split|shelter|dry|Tamar/i);
    expect(journeyPlaces['sheltered-cove'].description).not.toMatch(/inward|headland|Joel/i);
  });
});
