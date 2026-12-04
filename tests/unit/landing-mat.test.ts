import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const mat = modelVertices('landing_mat');
const red = (v: (typeof mat)[number]) => v.color[0] > v.color[1] * 2.5;

describe('The mat is split reed, not a slatted board', () => {
  it('keeps the first mat’s size and lies flat', () => {
    for (const v of mat) {
      // The reed ends left past the binding reach a little beyond the first mat's .725.
      expect(Math.abs(v.x)).toBeLessThan(0.79);
      expect(Math.abs(v.z)).toBeLessThan(0.53);
      expect(v.y).toBeGreaterThan(-0.01);
      expect(v.y).toBeLessThan(0.05);
    }
  });

  it('is strips of reed in more than one shade with a red-dyed band at each end', () => {
    const reed = mat.filter((v) => !red(v) && v.color[0] > 0.45);
    expect(new Set(reed.map((v) => v.color[0].toFixed(2))).size).toBeGreaterThan(1);
    const bands = mat.filter(red);
    expect(bands.some((v) => v.x < -0.3)).toBe(true);
    expect(bands.some((v) => v.x > 0.3)).toBe(true);
    // Strips run the mat's length: nine creases along it, each at its own height.
    const crests = new Set(mat.filter((v) => v.y > 0.032 && !red(v)).map((v) => v.z.toFixed(2)));
    expect(crests.size).toBeGreaterThanOrEqual(9);
  });

  it('has the reed ends left long past the binding at both ends', () => {
    expect(mat.some((v) => v.x > 0.75)).toBe(true);
    expect(mat.some((v) => v.x < -0.75)).toBe(true);
  });

  it('costs no more than the first, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/landing_mat.glb').length).toBeLessThanOrEqual(11756);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'landing_mat'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def landing_mat\(\):/m);
  });
});
