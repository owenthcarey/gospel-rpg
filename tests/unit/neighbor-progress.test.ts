import { describe, expect, it } from 'vitest';
import { neighborhoodText } from '../../src/content/campaign/conversations';
import { district } from '../helpers/campaign';
import type { GameState } from '../../src/game/types';

function table(
  delivered: ('bread' | 'water')[],
  carrying: GameState['campaign']['carrying'] = null,
) {
  const s = district();
  s.campaign.table = { stage: 'preparing', location: 'courtyard', delivered };
  s.campaign.carrying = carrying;
  return s;
}

describe('Hannah follows the table once a place is chosen', () => {
  it('still offers the choice before a table is picked', () => {
    const s = district();
    s.campaign.table = { stage: 'preparing', location: null, delivered: [] };
    expect(neighborhoodText('hannah', s)).toContain('choose the place');
  });
  it('names what is still to bring', () => {
    expect(neighborhoodText('hannah', table([]))).toBe(
      '“The courtyard table it is,” Hannah says. “The bread waits on the shelf, and the jug still needs filling at the water point. Bring them in whichever order suits your walk.”',
    );
    expect(neighborhoodText('hannah', table(['bread']))).toContain(
      'The bread is already there. The jug still needs filling at the water point.',
    );
    expect(neighborhoodText('hannah', table(['water']))).toContain(
      'The water is already there. The bread waits on the shelf.',
    );
  });
  it('notices what is in your hands', () => {
    expect(neighborhoodText('hannah', table(['water'], 'bread-basket'))).toContain(
      'The bread is in your hands.',
    );
    expect(neighborhoodText('hannah', table(['bread'], 'empty-jug'))).toContain(
      'The jug in your hands still needs filling',
    );
    expect(neighborhoodText('hannah', table([], 'water-jug'))).toContain(
      'The bread waits on the shelf, and the filled jug is in your hands.',
    );
  });
  it('asks to finish once both are placed', () => {
    expect(neighborhoodText('hannah', table(['bread', 'water']))).toContain('both in place');
  });
});

describe('Amos moves on from his invitation once it is accepted', () => {
  it('asks only which way once you have agreed to walk', () => {
    const s = district();
    expect(neighborhoodText('amos', s)).toContain('Would you walk with me?');
    s.campaign.walk = { ...s.campaign.walk, stage: 'invited', route: null };
    const asked = neighborhoodText('amos', s);
    expect(asked).toContain('Which way shall we go?');
    expect(asked).not.toContain('Would you walk with me?');
  });
});
