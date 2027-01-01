import { describe, expect, it } from 'vitest';
import { lifeText } from '../../src/content/life/conversations';
import { contextView } from '../../src/ui/views/campaign';
import { district } from '../helpers/campaign';
import type { ThreadClue } from '../../src/game/life/types';

function searching(clues: ThreadClue[]) {
  const s = district();
  s.life.thread = { stage: 'searching', clues, ending: null };
  return s;
}

describe('Ruth remembers which clues you have already seen', () => {
  it('says where to look before either is found, and names no clue', () => {
    const body = contextView('ruth', { ...searching([]), region: 'capernaum-lanes' })!.body;
    expect(body).toContain('Look by the water point and in Hannah’s bakehouse, in either order.');
    expect(body).not.toContain('Both clues');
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

describe('the clues before Ruth has asked', () => {
  it('do not name Ruth until her story has begun', () => {
    const s = district();
    expect(lifeText('thread-clue', s)).not.toContain('Ruth');
    expect(lifeText('sewing-rest', s)).toContain('Someone in the village may be missing it.');
    const asked = searching([]);
    expect(lifeText('thread-clue', asked)).toContain('Ruth’s description');
    expect(lifeText('sewing-rest', asked)).toContain('the pouch Ruth misplaced');
  });
});
