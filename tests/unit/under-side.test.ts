import { describe, expect, it } from 'vitest';
import { liesOver } from '../../src/ui/under-side';

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('what an open side panel lies over', () => {
  const panel = box(404, 74, 228, 347);
  it('finds a piece it covers in part', () => {
    // A 640×480 window: the minimap and the camera's frame under the panel's foot.
    expect(liesOver(panel, box(484, 246, 144, 216))).toBe(true);
    // A 600px window: the quest card under a sheet shorter than it.
    expect(liesOver(box(12, 74, 576, 160), box(12, 74, 390, 184))).toBe(true);
  });
  it('leaves a piece beside or below it alone', () => {
    expect(liesOver(panel, box(12, 74, 390, 184))).toBe(false);
    expect(liesOver(panel, box(404, 421, 228, 40))).toBe(false);
    // A shared edge, or a pixel of rounding, is no overlap.
    expect(liesOver(panel, box(403.5, 74, 1, 100))).toBe(false);
  });
  it('lies over nothing while closed, and nothing that is not drawn is under it', () => {
    expect(liesOver(undefined, box(484, 246, 144, 216))).toBe(false);
    expect(liesOver(box(0, 0, 0, 0), box(484, 246, 144, 216))).toBe(false);
    expect(liesOver(panel, box(0, 0, 0, 0))).toBe(false);
  });
});
