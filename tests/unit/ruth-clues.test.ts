import { describe, expect, it } from 'vitest';
import { lifeText } from '../../src/content/life/conversations';
import { district } from '../helpers/campaign';
import type { ThreadClue } from '../../src/game/life/types';

function searching(clues: ThreadClue[]) {
  const s = district();
  s.life.thread = { stage: 'searching', clues, ending: null };
  return s;
}

describe('Ruth remembers which clues you have already seen', () => {
  it('points to both clues before either is found', () => {
    expect(lifeText('ruth', searching([]))).toContain('Both clues can be remembered');
  });
  it('names the found clue and the place still to look', () => {
    const water = lifeText('ruth', searching(['water']))!;
    expect(water).toContain('already seen the blue thread by the water point');
    expect(water).toContain('Her mending in the bakehouse may tell you the rest.');
    const cloth = lifeText('ruth', searching(['cloth']))!;
    expect(cloth).toContain('already seen the paired stitches on her cloth');
    expect(cloth).toContain('The water point may tell you the rest.');
  });
  it('sends you to the shore once both are found', () => {
    expect(lifeText('ruth', searching(['water', 'cloth']))).toContain(
      'The shore is the place left to look.',
    );
  });
});
