import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const mat = modelVertices('resting_mat');
const landing = modelVertices('landing_mat');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
// The resting place's teal: green and blue well above red.
const isTeal = (v: Vertex) => {
  const [r, g, b] = tone(v);
  return g > r * 1.5 && b > r * 1.5;
};

/**
 * The mat the traveller carries out to a resting place was a grey slab striped across with
 * cloth and teal. It is split reed woven as the landing's mats are, strips its length in two
 * shades, bound round its edge with the reed ends left long, its two bands dyed the teal of
 * the resting place's screen. It keeps the first one's footprint, which the hands that carry
 * it are fitted to.
 */
describe('The resting mat is split reed banded teal', () => {
  it('keeps the first mat’s footprint and lies flat', () => {
    for (const v of mat) {
      expect(Math.abs(v.x)).toBeLessThan(0.82);
      expect(Math.abs(v.z)).toBeLessThan(0.68);
      expect(v.y).toBeGreaterThanOrEqual(-0.001);
      expect(v.y).toBeLessThan(0.06);
    }
    expect(Math.max(...mat.map((v) => Math.abs(v.x)))).toBeGreaterThan(0.75);
    expect(Math.max(...mat.map((v) => Math.abs(v.z)))).toBeGreaterThan(0.67);
  });

  it('weaves a teal band across near each end, and none of the landing’s red', () => {
    const teal = mat.filter(isTeal);
    expect(teal.some((v) => v.x > 0.4)).toBe(true);
    expect(teal.some((v) => v.x < -0.4)).toBe(true);
    expect(landing.some(isTeal)).toBe(false);
  });

  it('is woven by the same recipe as the landing’s mats, in the crops kit', () => {
    const kit = readFileSync('tools/blender/crops.py', 'utf8');
    expect(kit).toMatch(/^def resting_mat\(\):\n(?:.*\n){0,3}\s+reed_mat\(/m);
    expect(kit).toMatch(/^def landing_mat\(\):\n(?:.*\n){0,2}\s+reed_mat\(/m);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'resting_mat'/,
    );
    expect(readFileSync('public/assets/models/resting_mat.glb').length).toBeLessThan(14000);
  });
});
