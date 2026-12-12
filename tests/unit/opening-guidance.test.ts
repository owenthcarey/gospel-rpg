import { describe, expect, it } from 'vitest';
import { openingGuidance } from '../../src/content/presence';
import { newGame } from '../../src/game/types';

describe('the opening status line', () => {
  it('points to names while labels show, and to the people themselves while they are quieter', () => {
    const s = newGame();
    expect(openingGuidance(s)).toBe('Click a name to walk over and speak.');
    expect(openingGuidance(s, true)).toBe('Tap a name to speak.');
    expect(openingGuidance(s, false, false)).toBe('Click a person to walk over and speak.');
    expect(openingGuidance(s, true, false)).toBe('Tap a person to speak.');
    const delivered = { ...s, quest: 'delivered' as const };
    expect(openingGuidance(delivered)).toBe('Click Simon’s name to speak with him.');
    expect(openingGuidance(delivered, true, false)).toBe('Tap Simon to speak with him.');
  });
});
