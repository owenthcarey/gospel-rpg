import { describe, expect, it } from 'vitest';
import { galileeText } from '../../src/content/galilee/conversations';
import { roadStart } from '../helpers/road';

function arranging(placed: ('mat' | 'water' | 'screen')[], carrying: string | null = null) {
  const s = roadStart();
  s.galilee.shelter = {
    ...s.galilee.shelter,
    stage: 'arranging',
    inspected: ['shade', 'breeze'],
    site: 'shade',
    placed,
  };
  s.campaign.carrying = carrying as typeof s.campaign.carrying;
  return s;
}

describe('Leah follows the resting place as it takes shape', () => {
  it('briefs on both places before one is chosen', () => {
    expect(galileeText('leah', roadStart())).toContain('Look at both before choosing');
  });
  it('names what still waits on the rack once a place is chosen', () => {
    const text = galileeText('leah', arranging(['mat']));
    expect(text).toContain('toward the olive shade');
    expect(text).toContain(
      'The rack still holds the resting water jar and the folding reed screen.',
    );
    expect(text).toContain('one at a time');
    expect(text).not.toContain('Look at both');
  });
  it('leaves a carried supply off the rack', () => {
    const one = galileeText('leah', arranging(['mat', 'water'], 'rest-screen'));
    expect(one).toContain('Set down what you carry');
    const two = galileeText('leah', arranging(['mat'], 'rest-water'));
    expect(two).toContain('The rack still holds the folding reed screen. Carry it over');
  });
  it('points to the check once everything is placed', () => {
    expect(galileeText('leah', arranging(['mat', 'water', 'screen']))).toContain(
      'Everything is there now',
    );
  });
});

describe('the supply rack names what it still holds', () => {
  it('lists all three before any is taken', () => {
    expect(galileeText('rest-supplies', roadStart())).toContain('one woven mat, one jar of water');
  });
  it('leaves out what is placed or carried', () => {
    expect(galileeText('rest-supplies', arranging(['mat'], 'rest-water'))).toContain(
      'The rack still holds the folding reed screen.',
    );
    expect(galileeText('rest-supplies', arranging(['mat', 'water'], 'rest-screen'))).toContain(
      'The rack is empty',
    );
  });
});
