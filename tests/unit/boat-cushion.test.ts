import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const cushion = modelVertices('boat_cushion');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
// Leather: warm, red above green above blue.
const isLeather = (v: Vertex) => {
  const [r, g, b] = tone(v);
  return r > g && g > b && r > b * 1.8;
};

/**
 * The cushion in the stern of the boat in the storm was a pale bevelled box with a cord laid
 * along one side. It is two faces of leather sewn round a piped seam and stuffed full, rounding
 * over to the seam, with a pinched ear at each corner and its top worn paler where a head has
 * lain. It keeps the first one's height, so Jesus's head still rests on it.
 */
describe('The stern cushion is stuffed leather sewn round a seam', () => {
  it('keeps the first cushion’s reach and height', () => {
    for (const v of cushion) {
      expect(v.y).toBeGreaterThan(-0.005);
      expect(v.y).toBeLessThanOrEqual(0.18 + 1e-4);
      expect(Math.abs(v.x)).toBeLessThan(0.39);
      expect(Math.abs(v.z)).toBeLessThan(0.31);
    }
    expect(Math.max(...cushion.map((v) => v.y))).toBeCloseTo(0.18, 3);
  });

  it('is leather, rounded over to a dark seam, and worn paler on top', () => {
    expect(cushion.every(isLeather)).toBe(true);
    const seam = cushion.filter(
      (v) => Math.abs(v.y - 0.0864) < 0.015 && Math.max(...tone(v)) < 0.3,
    );
    expect(seam.length).toBeGreaterThan(20);
    const crown = cushion.filter((v) => v.y > 0.17);
    const side = cushion.filter((v) => v.y > 0.1 && v.y < 0.14);
    const light = (vs: Vertex[]) => Math.max(...vs.map((v) => tone(v)[0]));
    expect(light(crown)).toBeGreaterThan(light(side));
    // Rounded: the top is narrower than the seam.
    expect(Math.max(...crown.map((v) => Math.abs(v.x)))).toBeLessThan(0.3);
  });

  it('pinches an ear at each corner', () => {
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const)
      expect(cushion.some((v) => v.x * sx > 0.3 && v.z * sz > 0.22)).toBe(true);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/boat_cushion.glb').length).toBeLessThan(14000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'boat_cushion'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def boat_cushion\(\):/m);
  });
});
