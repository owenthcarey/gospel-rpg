import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const rack = modelVertices('nets');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
// Flax cord is a warm straw colour; the newly mended cord is the palest thing on the rack.
const mended = rack.filter((v) => Math.min(...tone(v)) > 0.62);
const cord = rack.filter((v) => {
  const [r, g, b] = tone(v);
  return r > 0.4 && g > r * 0.75 && b < g * 0.8 && Math.min(r, g, b) <= 0.62;
});
const floats = rack.filter((v) => {
  const [r, g, b] = tone(v);
  return r > g * 1.4 && b < r * 0.35;
});

/**
 * The drying rack by the shore was a square grid of sticks between two posts, which read as a
 * fence. It is the mended flax net hung over a pole laid in the forks of two posts, as Simon's
 * net is described when the player looks closely at it.
 */
describe('The drying rack hangs Simon’s mended net over its pole', () => {
  it('keeps the first rack’s span and height, standing on the ground', () => {
    for (const v of rack) {
      expect(Math.abs(v.x)).toBeLessThan(1.21);
      expect(Math.abs(v.z)).toBeLessThan(0.2);
      expect(v.y).toBeGreaterThan(-0.01);
      expect(v.y).toBeLessThan(1.8);
    }
  });

  it('falls in a diamond mesh either side of the pole, longer in front', () => {
    const front = cord.filter((v) => v.z > 0.02);
    const back = cord.filter((v) => v.z < -0.02);
    expect(front.length).toBeGreaterThan(200);
    expect(back.length).toBeGreaterThan(100);
    // Game z is Blender's -y, so the long face hangs toward +z.
    expect(Math.min(...front.map((v) => v.y))).toBeLessThan(0.6);
    expect(Math.min(...back.map((v) => v.y))).toBeGreaterThan(0.7);
    // Cords cross on the diagonal: across one band of height they stand at many places.
    const band = front.filter((v) => v.y > 0.9 && v.y < 1.3);
    expect(new Set(band.map((v) => Math.round(v.x * 10))).size).toBeGreaterThan(14);
  });

  it('shows a patch of it newly mended and paler, its floats along the pole', () => {
    expect(mended.length).toBeGreaterThan(20);
    for (const v of mended) {
      expect(v.z).toBeGreaterThan(0);
      expect(v.y).toBeGreaterThan(0.6);
    }
    const xs = floats.map((v) => v.x).sort((a, b) => a - b);
    expect(xs.filter((x, i) => i === 0 || x - xs[i - 1]! > 0.1).length).toBe(6);
    for (const v of floats) expect(v.y).toBeGreaterThan(1.65);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'nets'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def nets\(\):/m);
  });
});
