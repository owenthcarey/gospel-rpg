import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const pouch = modelVertices('sewing_pouch');
const cord = modelVertices('lashing_cord');
const blue = (v: (typeof pouch)[number]) => v.color[2] > v.color[0] * 3 && v.color[2] > 0.2;
const thread = (v: (typeof pouch)[number]) => Math.min(...v.color) > 0.55;

/**
 * Ruth's sewing pouch was a box with a blue lid, which read as a lunch box; the spare cord
 * was thirty-seven short beams in rings that cost more than the bench it mends.
 */
describe('Ruth’s pouch is a soft bag drawn shut under a blue cuff', () => {
  it('keeps the first pouch’s size, in the hand and where it is set down', () => {
    for (const v of pouch) {
      expect(Math.abs(v.x)).toBeLessThan(0.26);
      expect(Math.abs(v.z)).toBeLessThan(0.2);
      expect(v.y).toBeLessThan(0.4);
    }
  });

  it('is linen below and the blue edging above, as Ruth says', () => {
    const top = Math.max(...pouch.map((v) => v.y));
    expect(pouch.filter((v) => v.y > top - 0.01).every(blue)).toBe(true);
    expect(pouch.some((v) => v.y < 0.25 && !blue(v) && Math.min(...v.color) > 0.3)).toBe(true);
  });

  it('shows two short stitches together, then a space, round the front of the cuff', () => {
    // Across the front of the cuff (+Z); the linen ends below it, at the drawstring.
    const xs = pouch
      .filter((v) => thread(v) && v.y > 0.31 && v.z > 0)
      .map((v) => v.x)
      .sort((a, b) => a - b);
    const stitches: number[][] = [];
    for (const x of xs) {
      const last = stitches.at(-1);
      if (last && x - last.at(-1)! < 0.006) last.push(x);
      else stitches.push([x]);
    }
    const centres = stitches.map((s) => (Math.min(...s) + Math.max(...s)) / 2);
    expect(centres.length).toBe(6);
    const gaps = centres.slice(1).map((c, i) => c - centres[i]!);
    for (const [i, gap] of gaps.entries()) {
      if (i % 2 === 0) expect(gap).toBeLessThan(0.035);
      else expect(gap).toBeGreaterThan(0.05);
    }
  });
});

describe('The spare cord is one length coiled down', () => {
  it('lies as low and as wide as the first coil, for less', () => {
    for (const v of cord) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.42);
      expect(v.y).toBeLessThan(0.12);
    }
    expect(readFileSync('public/assets/models/lashing_cord.glb').length).toBeLessThan(41624);
  });

  it('are built by the crops kit', () => {
    const recipe = readFileSync('tools/blender/crops.py', 'utf8');
    for (const asset of ['sewing_pouch', 'lashing_cord']) {
      expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
        new RegExp(`'--crops': \\[[^\\]]*'${asset}'`),
      );
      expect(recipe).toMatch(new RegExp(`^def ${asset}\\(\\):`, 'm'));
    }
  });
});
