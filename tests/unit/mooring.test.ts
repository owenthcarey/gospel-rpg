import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const mooring = modelVertices('mooring');
// Hemp, paler and yellower than the post it is tied to.
const rope = mooring.filter((v) => v.color[0] > 0.4 && v.color[2] < v.color[0] * 0.75);
const quadrants = (points: typeof rope) =>
  new Set(points.map((v) => `${Math.sign(v.x)},${Math.sign(v.z)}`)).size;

/**
 * The mooring was a bare post standing in three flat rings of rope, forty-eight short beams
 * that touched nothing. The rope is now one length, hitched round the post and coiled at its foot.
 */
describe('The mooring rope is hitched round its post and coiled at its foot', () => {
  it('keeps the first coil’s reach round the post', () => {
    for (const v of mooring) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.36);
      expect(v.y).toBeLessThan(0.75);
    }
  });

  it('is hitched round the post under its top, and coiled flat round its foot', () => {
    const hitch = rope.filter((v) => v.y > 0.45);
    expect(quadrants(hitch)).toBe(4);
    for (const v of hitch) expect(Math.hypot(v.x, v.z)).toBeLessThan(0.15);
    const coil = rope.filter((v) => v.y < 0.08 && Math.hypot(v.x, v.z) > 0.18);
    expect(quadrants(coil)).toBe(4);
  });

  it('costs less than the first, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/mooring.glb').length).toBeLessThan(54700);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'mooring'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def mooring\(\):/m);
  });
});
