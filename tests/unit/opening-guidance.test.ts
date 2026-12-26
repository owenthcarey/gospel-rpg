import { describe, expect, it } from 'vitest';
import { openingGuidance } from '../../src/content/presence';
import { newGame, type ItemId } from '../../src/game/types';

describe('the opening status line', () => {
  it('points to names while labels show, and to the people themselves while they are quieter', () => {
    const s = newGame();
    expect(openingGuidance(s)).toBe('Click a name to walk over and speak.');
    expect(openingGuidance(s, true)).toBe('Tap a name to speak.');
    expect(openingGuidance(s, false, false)).toBe('Click a person to walk over and speak.');
    expect(openingGuidance(s, true, false)).toBe('Tap a person to speak.');
    const delivered = { ...s, quest: 'delivered' as const };
    expect(openingGuidance(delivered)).toBe('Click Simon’s name to speak with him.');
    expect(openingGuidance(delivered, true, false)).toBe('Tap Simon to speak.');
  });
  it('keeps a touch screen to short lines that wrap twice at most beside the camera pad', () => {
    const s = newGame();
    const lines: string[] = [];
    for (const quest of ['not-started', 'gathering', 'delivered'] as const)
      for (const inventory of [[], ['net'], ['net', 'bread']] as ItemId[][])
        for (const names of [true, false]) {
          const line = openingGuidance({ ...s, quest, inventory }, true, names);
          if (line) lines.push(line);
        }
    expect(lines).toContain('Find the rest on the map.');
    expect(lines).toContain('Simon is by the boats.');
    expect(lines).toContain('Tap Simon’s name to speak.');
    for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(26);
  });
});
