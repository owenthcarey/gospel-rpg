import { describe, expect, it } from 'vitest';
import { galileeActions, galileeBlocker } from '../../src/content/galilee/actions';
import { chosenShelter, galileeAction } from '../helpers/galilee';

describe('a second resting supply while one is held', () => {
  it('names the supply in hand and where it can go', () => {
    const s = galileeAction(chosenShelter(), 'shelter-take-water');
    expect(s.campaign.carrying).toBe('rest-water');
    const screen = galileeActions.find((a) => a.id === 'shelter-take-screen')!;
    expect(galileeBlocker(s, screen)).toBe(
      'You are carrying the water. Set it at your resting place or return it to the rack first.',
    );
  });
});
