import { describe, expect, it } from 'vitest';
import { sidestep } from '../../src/ui/labels';

describe('an overhead remark beside a panel', () => {
  const card = { left: 16, top: 70, right: 290, bottom: 260 };
  const line = { width: 160, height: 14 };
  it('keeps its place when nothing is in the way', () => {
    expect(sidestep(500, 120, line, [card], 844)).toBe(500);
  });
  it('steps out from under the panel to be read whole', () => {
    const x = sidestep(340, 130, line, [card], 844);
    expect(x - line.width / 2).toBeGreaterThan(card.right + 5);
    expect(x).toBeLessThan(400);
  });
  it('stays on screen at the edge', () => {
    expect(sidestep(830, 300, line, [], 844)).toBe(844 - 80 - 6);
  });
  it('keeps its place below or above a panel', () => {
    expect(sidestep(200, 320, line, [card], 844)).toBe(200);
  });
});
