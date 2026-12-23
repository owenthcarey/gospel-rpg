import { describe, expect, it } from 'vitest';
import { foldCut } from '../../src/ui/reading-fold';

const lines = [
  { top: 100, bottom: 120 },
  { top: 124, bottom: 144 },
  { top: 148, bottom: 168 },
];

describe('a reading’s fold', () => {
  it('rises to the top of a line it would cut through', () => {
    expect(foldCut(130, lines)).toBe(6);
    expect(foldCut(166, lines)).toBe(18);
  });
  it('stays where it falls between lines or past them all', () => {
    expect(foldCut(146, lines)).toBe(0);
    expect(foldCut(200, lines)).toBe(0);
  });
  it('leaves a line that only grazes the fold', () => {
    expect(foldCut(120.5, lines)).toBe(0);
    expect(foldCut(124.5, lines)).toBe(0);
  });
  it('clears the tallest of lines side by side at the fold', () => {
    expect(foldCut(130, [...lines, { top: 120, bottom: 150 }])).toBe(10);
  });
  it('rises again where clearing one column crosses a line of the next', () => {
    // Past the top of the line at 124, a taller line beside it from 110 to 140 is still cut, and
    // past that the line at 100.
    expect(foldCut(130, [...lines, { top: 110, bottom: 140 }])).toBe(30);
    expect(foldCut(130, [{ top: 110, bottom: 140 }, ...lines])).toBe(30);
  });
});
