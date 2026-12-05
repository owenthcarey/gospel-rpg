import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const palm = modelVertices('palm');
const leaf = palm.filter((v) => v.color[1] > v.color[0] * 1.3);
const dead = palm.filter((v) => v.color[0] > 0.5 && v.color[1] > 0.4 && v.color[2] < v.color[1]);
const dates = palm.filter((v) => v.color[0] > v.color[1] * 1.8);

/**
 * The palm by the Capernaum shore and the landing had a crown of nine broad flat blades, which
 * read as a paper umbrella. A date palm's fronds are feathers: a rib with leaflets down each side.
 */
describe('The palm is a date palm with feathered fronds', () => {
  it('stands where the first did, leaning as far toward the water', () => {
    const foot = palm.filter((v) => v.y < 0.3);
    for (const v of foot) expect(Math.hypot(v.x, v.z)).toBeLessThan(0.3);
    const crown = palm.filter((v) => v.y > 3.5 && v.y < 3.8 && !leaf.includes(v));
    const middle = crown.reduce((sum, v) => sum + v.x, 0) / crown.length;
    expect(middle).toBeLessThan(-0.2);
    expect(middle).toBeGreaterThan(-0.6);
    expect(Math.max(...palm.map((v) => v.y))).toBeLessThan(4.8);
    for (const v of palm) expect(Math.hypot(v.x + 0.4, v.z)).toBeLessThan(2.6);
  });

  it('has fronds of many narrow leaflets, not a few broad blades', () => {
    // Every leaflet is its own small triangle; the first palm's nine blades were 108 in all.
    expect(leaf.length / 3).toBeGreaterThan(200);
    for (let i = 0; i < leaf.length; i += 3) {
      const [a, b, c] = [leaf[i]!, leaf[i + 1]!, leaf[i + 2]!];
      const ab = [b.x - a.x, b.y - a.y, b.z - a.z];
      const ac = [c.x - a.x, c.y - a.y, c.z - a.z];
      const cross = [
        ab[1]! * ac[2]! - ab[2]! * ac[1]!,
        ab[2]! * ac[0]! - ab[0]! * ac[2]!,
        ab[0]! * ac[1]! - ab[1]! * ac[0]!,
      ];
      expect(Math.hypot(...cross) / 2).toBeLessThan(0.1);
    }
    expect(new Set(leaf.map((v) => v.color[1].toFixed(2))).size).toBeGreaterThan(2);
  });

  it('hangs its dead fronds below the green, and has dates in the crown', () => {
    expect(dead.length).toBeGreaterThan(0);
    expect(Math.min(...dead.map((v) => v.y))).toBeLessThan(Math.min(...leaf.map((v) => v.y)));
    expect(dates.length).toBeGreaterThan(0);
    for (const v of dates) expect(v.y).toBeGreaterThan(3);
  });

  it('fits what Capernaum has left, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/palm.glb').length).toBeLessThanOrEqual(47000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'palm'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def palm\(\):/m);
  });
});
