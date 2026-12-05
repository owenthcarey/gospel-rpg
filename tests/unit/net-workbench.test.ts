import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const bench = modelVertices('net_workbench');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
const mended = bench.filter((v) => Math.min(...tone(v)) > 0.62);
const cord = bench.filter((v) => {
  const [r, g, b] = tone(v);
  return r > 0.4 && g > r * 0.75 && b < g * 0.8 && Math.min(r, g, b) <= 0.62;
});
// The bench's top is where the first one's was, so Eliab's hands still find it.
const TOP = 0.7525;

/**
 * Eliab's bench for mending nets was a planked top with a square grid of sticks on a frame
 * behind it, which read as a fence. Its net is now a diamond mesh hung from the frame's rail,
 * torn through and half mended in pale new cord, its foot gathered on the bench.
 */
describe('Eliab’s net bench holds a torn net half mended', () => {
  it('keeps the first bench’s footprint, height and top', () => {
    for (const v of bench) {
      expect(Math.abs(v.x)).toBeLessThan(0.72);
      expect(Math.abs(v.z)).toBeLessThan(0.36);
      expect(v.y).toBeGreaterThan(-0.01);
      expect(v.y).toBeLessThan(1.53);
    }
    // The planks' upper faces lie at the first top's height.
    const top = bench.filter((v) => Math.abs(v.y - TOP) < 0.002);
    expect(top.length).toBeGreaterThan(8);
  });

  it('hangs a diamond mesh from the rail with a hole torn through it', () => {
    const hanging = cord.filter((v) => v.y > 0.9 && v.y < 1.4);
    expect(hanging.length).toBeGreaterThan(150);
    expect(new Set(hanging.map((v) => Math.round(v.x * 10))).size).toBeGreaterThan(10);
    // The hole: a clear space in the mesh, ringed by new pale cord. Game x is Blender's -x.
    const centre = { x: -0.25 * 0.6, y: 1.46 - 0.45 * 0.66 };
    const near = (v: Vertex, r: number) => Math.hypot(v.x - centre.x, v.y - centre.y) < r;
    expect(cord.filter((v) => near(v, 0.04))).toEqual([]);
    expect(mended.filter((v) => near(v, 0.2)).length).toBeGreaterThan(10);
  });

  it('gathers the net’s foot on the bench, with the needle and twine in front', () => {
    const fold = cord.filter((v) => v.y > TOP && v.y < TOP + 0.08 && v.z < -0.05);
    expect(fold.length).toBeGreaterThan(40);
    const twine = mended.filter((v) => v.y < TOP + 0.1 && v.z > 0.1);
    expect(twine.length).toBeGreaterThan(5);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'net_workbench'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def net_workbench\(\):/m);
  });
});
