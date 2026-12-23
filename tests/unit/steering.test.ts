import { describe, expect, it } from 'vitest';
import { comeAbout, headway } from '../../src/game/lake/steering';
import { angleDelta } from '../../src/game/presence';

describe('the traveler’s boat coming about', () => {
  it('swings the shorter way round, never past its bearing, and lies on it exactly', () => {
    for (const [from, to] of [
      [0, Math.PI - 0.01],
      [-3, 3],
      [2.9, -2.9],
      [0.4, 0.1],
    ] as const) {
      let heading: number = from;
      let left = Math.abs(angleDelta(from, to));
      let seconds = 0;
      while (heading !== to && seconds < 10) {
        heading = comeAbout(heading, to, 1 / 60);
        const now = Math.abs(angleDelta(heading, to));
        expect(now).toBeLessThanOrEqual(left);
        // No faster than a hull may turn: about nine degrees in a sixtieth of a second.
        expect(left - now).toBeLessThan(0.16);
        left = now;
        seconds += 1 / 60;
      }
      expect(heading).toBe(to);
      expect(seconds).toBeLessThan(2.5);
    }
  });
  it('makes little way until the bow points where the boat is going', () => {
    expect(headway(1, 1)).toBe(1);
    expect(headway(0, Math.PI)).toBeCloseTo(0.15);
    expect(headway(0, Math.PI / 2)).toBeCloseTo(0.15);
    expect(headway(0, 0.3)).toBeGreaterThan(0.95);
    expect(headway(-3.1, 3.1)).toBeGreaterThan(0.95);
  });
});
