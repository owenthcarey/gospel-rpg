import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const shrub = modelVertices('shrub');
const green = (v: (typeof shrub)[number]) => v.color[1] > v.color[0] && v.color[1] > v.color[2];

describe('The shrub is a bush in leaf, not a heap of green stones', () => {
  it('keeps the first shrub’s footprint and stands no taller', () => {
    for (const v of shrub) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.48);
      expect(v.y).toBeGreaterThan(-0.05);
      expect(v.y).toBeLessThan(0.6);
    }
  });

  it('is leaves all through, in a dark green and a paler one', () => {
    expect(shrub.every(green)).toBe(true);
    const shades = shrub.map((v) => v.color[1]);
    expect(Math.max(...shades) - Math.min(...shades)).toBeGreaterThan(0.12);
  });

  it('has sprigs of leaves standing out round its edge and up through its top', () => {
    // The lumps of leaf reach about .36 from the middle; only leaves go further.
    const out = shrub.filter((v) => Math.hypot(v.x, v.z) > 0.38);
    expect(new Set(out.map((v) => Math.round(Math.atan2(v.z, v.x) * 2))).size).toBeGreaterThan(5);
    expect(shrub.some((v) => v.y > 0.5)).toBe(true);
  });

  it('spends nothing under the bush, so the meadows can scatter it by the hundred', () => {
    // Capernaum and the roadside farm load it, and have little allowance left.
    expect(readFileSync('public/assets/models/shrub.glb').length).toBeLessThanOrEqual(9000);
    const build = readFileSync('tools/build_assets.py', 'utf8');
    expect(build).toMatch(/'--crops': \[[^\]]*'shrub'\]/);
    const order = build.match(/for recipe in \[([^\]]*)\]/)![1]!;
    // The crops kit runs after the vegetation kit, so its shrub is the one that ships.
    expect(order.indexOf("'crops.py'")).toBeGreaterThan(order.indexOf("'vegetation.py'"));
  });
});
