import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const bier = modelVertices('procession_frame');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
// Madder wool: red well above green and blue, and dark.
const isPall = (v: Vertex) => {
  const [r, g, b] = tone(v);
  return r > g * 1.8 && r > b * 2 && r < 0.45;
};
const isBand = (v: Vertex) => Math.min(...tone(v)) > 0.45;
// The first bier's linen was this high: the son reclines on it.
const TOP = 0.0425;

/**
 * The bier carried out of Nain was two poles and a pale sheet, the son's pale clothes lost on
 * it. It is a pall of madder wool laced between two long poles with a cord, pale bands woven
 * across it near each end and its ends falling over the last cross-poles, on five cross-poles
 * lashed under the poles, the poles' ends worn paler where the bearers take them up. The poles
 * lie where the first ones did, so the bearers' hands still close on them, and the pall's top
 * where the linen's was, so the son lies on it as before.
 */
describe('The bier is a dark pall laced between two poles', () => {
  it('keeps the first bier’s poles where the bearers hold them', () => {
    // Game x is Blender's -x; the poles run along z.
    for (const side of [-1, 1]) {
      const rail = bier.filter((v) => Math.abs(v.x - side * 0.6) < 0.06 && Math.abs(v.z) > 1.25);
      expect(Math.max(...rail.map((v) => Math.abs(v.z)))).toBeGreaterThan(1.6);
      for (const v of rail) expect(Math.abs(v.y)).toBeLessThan(0.06);
    }
    for (const v of bier) {
      expect(Math.abs(v.x)).toBeLessThan(0.7);
      expect(Math.abs(v.z)).toBeLessThan(1.7);
      expect(v.y).toBeGreaterThan(-0.24);
      expect(v.y).toBeLessThan(0.06);
    }
  });

  it('lays the dead on dark wool where the linen was, banded pale near its ends', () => {
    // The bed is drawn between its corners, at the pall's edges.
    const bed = bier.filter((v) => isPall(v) && Math.abs(v.x) < 0.56 && Math.abs(v.z) < 1.18);
    expect(bed.length).toBeGreaterThan(3);
    for (const v of bed.filter((v) => v.y > 0)) expect(v.y).toBeCloseTo(TOP, 3);
    // Nothing stands on the bed between the bands, where the son lies.
    for (const v of bier.filter((v) => Math.abs(v.x) < 0.45 && Math.abs(v.z) < 0.85))
      expect(v.y).toBeLessThanOrEqual(TOP + 0.001);
    const bands = bier.filter((v) => isBand(v) && v.y > TOP);
    expect(bands.some((v) => v.z > 0.85)).toBe(true);
    expect(bands.some((v) => v.z < -0.85)).toBe(true);
  });

  it('lets the pall fall over both ends', () => {
    for (const side of [-1, 1]) {
      const fall = bier.filter((v) => v.z * side > 1.2 && Math.abs(v.x) < 0.55 && v.y < -0.1);
      expect(fall.length).toBeGreaterThan(3);
    }
  });

  it('stays within Nain’s allowance, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/procession_frame.glb').length).toBeLessThan(36000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'procession_frame'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def procession_frame\(\):/m);
  });
});
