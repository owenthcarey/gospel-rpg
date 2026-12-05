import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const mending = modelVertices('mending_cloth');
const blue = mending.filter((v) => v.color[2] > v.color[0] * 3 && v.color[2] > 0.2);
const thread = (v: (typeof mending)[number]) => Math.min(...v.color) > 0.55;

/**
 * Ruth's mending cloth was a pale board on a bigger board with a blue band along one edge and
 * white ticks across it, which read as a spiral notebook. Hannah says she kept it on a low
 * tray, blue thread bordering the folded fabric, two short stitches and a space along the seam.
 */
describe('Ruth’s mending is folded cloth on a low tray, bordered in blue', () => {
  it('keeps the first tray’s footprint, low on the floor', () => {
    for (const v of mending) {
      expect(Math.abs(v.x)).toBeLessThan(0.4);
      expect(Math.abs(v.z)).toBeLessThan(0.31);
      expect(v.y).toBeLessThan(0.16);
    }
  });

  it('is bordered in blue on every side', () => {
    expect(blue.some((v) => v.x > 0.25)).toBe(true);
    expect(blue.some((v) => v.x < -0.25)).toBe(true);
    expect(blue.some((v) => v.z > 0.17)).toBe(true);
    expect(blue.some((v) => v.z < -0.17)).toBe(true);
  });

  it('shows two short stitches together, then a space, along the near hem', () => {
    // The game sets it down unturned, its near hem toward the camera (+Z).
    const xs = mending
      .filter((v) => thread(v) && v.z > 0.15)
      .map((v) => v.x)
      .sort((a, b) => a - b);
    const stitches: number[][] = [];
    for (const x of xs) {
      const last = stitches.at(-1);
      if (last && x - last.at(-1)! < 0.015) last.push(x);
      else stitches.push([x]);
    }
    const centres = stitches.map((s) => (Math.min(...s) + Math.max(...s)) / 2);
    expect(centres.length).toBe(6);
    const gaps = centres.slice(1).map((c, i) => c - centres[i]!);
    for (const [i, gap] of gaps.entries()) {
      if (i % 2 === 0) expect(gap).toBeLessThan(0.05);
      else expect(gap).toBeGreaterThan(0.08);
    }
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'mending_cloth'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def mending_cloth\(\):/m);
  });
});
