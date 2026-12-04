import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const mat = modelVertices('mat_flat');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
const isDye = (v: Vertex) => {
  const [r, g, b] = tone(v);
  return r > g * 1.6 && r > b * 1.6;
};

/**
 * The mat the paralysed man is let down on through the roof was a pale slab striped with cords
 * between two poles. It is split reed in strips of two shades, a red band woven across near each
 * end, its ends bound darker, lashed to its poles with cord and knotted round them at the four
 * corners, where `src/scene/regions/roof.ts` ties the ropes it is let down by.
 */
describe('The lowered mat is reed lashed between two poles', () => {
  it('keeps the first mat’s poles and the height he lies at', () => {
    for (const v of mat) {
      expect(Math.abs(v.x)).toBeLessThan(0.56);
      expect(Math.abs(v.z)).toBeLessThan(1.13);
      expect(v.y).toBeGreaterThan(0.005);
      expect(v.y).toBeLessThan(0.115);
    }
    // The strips are drawn between the bands, which lie .84 either way.
    const bed = mat.filter((v) => Math.abs(v.x) < 0.4 && Math.abs(v.z) < 0.9);
    expect(bed.length).toBeGreaterThan(20);
    for (const v of bed) expect(v.y).toBeCloseTo(0.078, 2);
  });

  it('weaves a red band across near each end', () => {
    const dye = mat.filter(isDye);
    expect(dye.some((v) => v.z > 0.8)).toBe(true);
    expect(dye.some((v) => v.z < -0.8)).toBe(true);
  });

  it('is knotted round its poles where the ropes are tied', () => {
    // The scene ties its ropes at (+-.5, +-1).
    for (const [x, z] of [
      [-0.5, -1],
      [-0.5, 1],
      [0.5, -1],
      [0.5, 1],
    ] as const) {
      const knot = mat.filter(
        (v) => Math.hypot(v.x - x, v.z - z) < 0.08 && Math.abs(v.x - x) > 0.045,
      );
      expect(knot.length).toBeGreaterThan(3);
    }
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/mat_flat.glb').length).toBeLessThan(21000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'mat_flat'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def mat_flat\(\):/m);
  });
});
