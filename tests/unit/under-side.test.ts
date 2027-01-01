import { describe, expect, it } from 'vitest';
import { liesOver, sideGive, sideTabStop } from '../../src/ui/under-side';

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

describe('where Tab goes while a side panel is open', () => {
  // The page's own order: three tabs, the quest, two names in the world, the panel, the map.
  const order = ['emotes', 'music', 'settings', 'quest', 'neri', 'leah', 'wave', 'bow', 'map'];
  const inPanel = (stop: string) => stop === 'wave' || stop === 'bow';
  const next = (active: string, back = false) =>
    sideTabStop(order, 'emotes', inPanel, active, back);
  it('enters the panel from its tab and comes back to the tab', () => {
    expect(next('emotes')).toBe('wave');
    expect(next('wave', true)).toBe('emotes');
  });
  it('leaves the panel for what follows the tab, and returns from there to its last control', () => {
    expect(next('bow')).toBe('music');
    expect(next('music', true)).toBe('bow');
  });
  it('passes over the panel where the page wrote it', () => {
    expect(next('leah')).toBe('map');
    expect(next('map', true)).toBe('leah');
  });
  it('leaves the browser to move wherever the page’s order already agrees', () => {
    expect(next('wave')).toBeUndefined();
    expect(next('bow', true)).toBeUndefined();
    expect(next('music')).toBeUndefined();
    expect(next('quest', true)).toBeUndefined();
    expect(next('map')).toBeUndefined();
    expect(next('emotes', true)).toBeUndefined();
  });
  it('goes round rather than into the panel twice when the page ends on it', () => {
    const ending = ['canvas', 'emotes', 'quest', 'wave', 'bow'];
    expect(sideTabStop(ending, 'emotes', inPanel, 'quest', false)).toBe('canvas');
    expect(sideTabStop(['wave', 'bow', 'emotes', 'quest'], 'emotes', inPanel, 'emotes', true)).toBe(
      'quest',
    );
  });
  it('does nothing for an empty panel, a missing tab, or focus outside the order', () => {
    expect(sideTabStop(order, 'emotes', () => false, 'emotes', false)).toBeUndefined();
    expect(sideTabStop(order, 'rest', inPanel, 'emotes', false)).toBeUndefined();
    expect(next('heading')).toBeUndefined();
  });
});

describe('the height an open side panel gives up for what rises above it', () => {
  // A 1100×680 window: the minimap's cluster ends at 207 and the panel stands 346 tall.
  it('gives nothing for the one-line nearby action the frame allows for', () => {
    expect(sideGive(680, 207, 44)).toBe(0);
    expect(sideGive(680, 207, 65)).toBe(0);
  });
  it('gives what a taller list of what is within reach overruns by', () => {
    // One thing within reach, under its heading: 94px, 29 more than there is room for.
    expect(sideGive(680, 207, 94)).toBe(29);
    expect(sideGive(680, 207, 144)).toBe(79);
    // In large text the panel would be 392 tall, but this window holds it to 360.
    expect(sideGive(680, 207, 94, 392)).toBe(43);
  });
  it('keeps the panel a least height however much is asked', () => {
    expect(sideGive(680, 207, 400)).toBe(346 - 170);
    // A 560px window's panel is 240 tall to begin with.
    expect(sideGive(560, 207, 300)).toBe(240 - 170);
  });
  it('makes no room for a list too tall to stand, only for what is left under it', () => {
    // Four things within reach and a nearby action: 341px, and the least panel leaves 241.
    expect(sideGive(680, 207, 341, 346, 170, 42)).toBe(0);
    // Two rows left standing under it still ask for their own height.
    expect(sideGive(680, 207, 341, 346, 170, 94)).toBe(29);
    // One that stands over the least panel is still given its room, to the last pixel of it.
    expect(sideGive(680, 207, 241, 346, 170, 42)).toBe(176);
    expect(sideGive(680, 207, 249, 346, 170, 42)).toBe(176);
    expect(sideGive(680, 207, 250, 346, 170, 42)).toBe(0);
  });
  it('gives nothing on a tall window, where there is room already', () => {
    expect(sideGive(900, 207, 194)).toBe(0);
  });
});
