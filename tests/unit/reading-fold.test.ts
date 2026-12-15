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
    expect(foldCut(130, [...lines, { top: 118, bottom: 150 }])).toBe(12);
  });
});
