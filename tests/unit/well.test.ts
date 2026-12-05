import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';
import { obstacles } from '../../src/content/region';

const well = modelVertices('well');
const water = (v: (typeof well)[number]) => v.color[2] > v.color[0] * 1.6 && v.color[2] < 0.2;

/**
 * The well was a ring of ten tall pale blocks under a bare beam with a rope hanging from it to
 * nothing. It is a curb of coursed field stones under coping, with a windlass, a bucket and a jar.
 */
describe('The well is a stone curb with a windlass and a bucket', () => {
  it('stands inside the square the walking grid keeps clear round it', () => {
    const footprint = obstacles.find((o) => o.x === -1 && o.z === 5)!;
    // The crank's grip, above the curb, reaches a hand's breadth past the posts as the first
    // well's crossbar did.
    for (const v of well.filter((v) => v.y < 1.2)) {
      expect(Math.abs(v.x)).toBeLessThan(footprint.width / 2);
      expect(Math.abs(v.z)).toBeLessThan(footprint.depth / 2);
    }
    for (const v of well) expect(Math.hypot(v.x, v.z)).toBeLessThan(1.15);
  });

  it('is coursed stone round the curb, in more than one shade, under a coping', () => {
    const face = well.filter((v) => v.y > 0 && v.y < 0.8 && Math.hypot(v.x, v.z) > 0.78);
    const shades = new Set(
      face.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThan(2);
    // Three courses: stone edges at more than three heights up the curb.
    const heights = new Set(face.map((v) => (Math.round(v.y * 20) / 20).toFixed(2)));
    expect(heights.size).toBeGreaterThan(4);
    const top = Math.max(
      ...well.filter((v) => Math.hypot(v.x, v.z) > 0.83 && v.y < 1).map((v) => v.y),
    );
    expect(top).toBeGreaterThan(0.84);
    expect(top).toBeLessThan(0.92);
  });

  it('has water far down the shaft and in the bucket hung over it', () => {
    const wet = well.filter(water);
    expect(wet.some((v) => v.y < 0)).toBe(true);
    expect(wet.some((v) => v.y > 1)).toBe(true);
    // The windlass is above head height, so the bucket hangs where it can be reached.
    expect(Math.max(...well.map((v) => v.y))).toBeGreaterThan(1.85);
  });

  it('costs less than the first, and is built by the walls kit', () => {
    expect(readFileSync('public/assets/models/well.glb').length).toBeLessThan(36312);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--walls': \[[^\]]*'well'/);
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def well\(\):/m);
  });
});
