import { describe, expect, it } from 'vitest';
import { roofBeats } from '../../src/content/campaign/scenes';
import { sceneBeats } from '../../src/content/episode/scenes';
import { stormBeats } from '../../src/content/lake/scenes';
import { nainBeats } from '../../src/content/road/scenes';

/**
 * Mark 4 closed by sending the traveler to the sheltered cove, whichever place a replay, or the
 * transcript in the journal, was opened from.
 */
describe('the close of each account', () => {
  const closes = {
    lake: sceneBeats
      .at(-1)!
      .captions.map((caption) => caption.text)
      .join(' '),
    roof: roofBeats.at(-1)!.narration,
    nain: nainBeats.at(-1)!.narration,
    storm: stormBeats.at(-1)!.narration,
  };
  it.each(Object.entries(closes))('%s says that what follows is original', (_, text) => {
    expect(text).toContain('the imagined traveler');
    expect(text).toMatch(/original/);
    expect(text).not.toMatch(/Return to your traveler/);
  });
});
