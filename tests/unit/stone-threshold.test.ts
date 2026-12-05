import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const threshold = modelVertices('stone_threshold');

/**
 * The threshold before a door was three alike square tiles with bevelled edges. It is three
 * limestone slabs of uneven size, set a hair out of line, their edges worn round and the middle
 * one hollowed where feet have trodden, as Examine says.
 */
describe('The threshold is three worn slabs of uneven size', () => {
  it('keeps the first threshold’s span, depth and height', () => {
    for (const v of threshold) {
      expect(Math.abs(v.x)).toBeLessThan(0.66);
      expect(Math.abs(v.z)).toBeLessThan(0.26);
      expect(v.y).toBeGreaterThan(-0.012);
      expect(v.y).toBeLessThan(0.113);
    }
  });

  it('lays three slabs of different lengths with joints between them', () => {
    const xs = [...new Set(threshold.map((v) => Math.round(v.x * 1000)))].sort((a, b) => a - b);
    const joints = xs.filter((x, i) => i > 0 && x - xs[i - 1]! > 15 && Math.abs(x) < 600);
    expect(joints.length).toBeGreaterThanOrEqual(2);
    const ends = [-650, ...joints, 650];
    const lengths = ends.slice(1).map((x, i) => x - ends[i]!);
    expect(new Set(lengths.map((l) => Math.round(l / 20))).size).toBeGreaterThan(1);
  });

  it('is hollowed darker on the middle slab, and is built by the walls kit', () => {
    const tops = threshold.filter((v) => v.y > 0.08);
    const shades = new Set(tops.map((v) => v.color.slice(0, 3).join(',')));
    expect(shades.size).toBeGreaterThanOrEqual(3);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--walls': \[[^\]]*'stone_threshold'/,
    );
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def stone_threshold\(\):/m);
  });
});
