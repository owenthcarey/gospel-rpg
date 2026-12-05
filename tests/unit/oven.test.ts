import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const oven = modelVertices('oven');
const clay = oven.filter((v) => v.color[0] > v.color[2] * 2 && v.color[0] > 0.4 && v.y > 0.15);
// The black inside of the mouth; the soot over it and the shaded foot of the clay are lighter.
const opening = oven.filter((v) => Math.max(...v.color.slice(0, 3)) < 0.1);

/**
 * The oven was a smooth cone under a dome on a grey slab, with a square box for a mouth. It is
 * clay laid up in coils, drawn in to a smoke hole, with a rounded mouth where the fire is drawn.
 */
describe('The oven is clay laid up in coils, with a rounded mouth', () => {
  it('keeps its mouth where the fire is drawn across it, on the hearth', () => {
    // The game draws the fire 0.815 m in front of the oven's middle; the opening is just behind.
    const front = Math.max(...opening.map((v) => v.z));
    expect(front).toBeGreaterThan(0.8);
    expect(front).toBeLessThan(0.815);
    expect(Math.min(...opening.map((v) => v.y))).toBeCloseTo(0.15, 1);
    // A rounded mouth: narrower at its crown than at its sill.
    const width = (low: number, high: number) =>
      Math.max(...opening.filter((v) => v.y > low && v.y < high).map((v) => Math.abs(v.x)));
    expect(width(0.52, 0.65)).toBeLessThan(width(0.14, 0.3) * 0.8);
  });

  it('is built up in coils of more than one shade, drawn in to the top', () => {
    const shades = new Set(
      clay.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThanOrEqual(3);
    const reach = (low: number, high: number) =>
      Math.max(...clay.filter((v) => v.y > low && v.y < high).map((v) => Math.hypot(v.x, v.z)));
    expect(reach(1.45, 1.6)).toBeLessThan(reach(0.3, 0.6) * 0.45);
    expect(Math.max(...oven.map((v) => v.y))).toBeLessThan(1.65);
  });

  it('is built by the walls kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--walls': \[[^\]]*'oven'/);
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def oven\(\):/m);
  });
});
