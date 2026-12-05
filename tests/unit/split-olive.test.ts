import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const tree = modelVertices('split_olive');
const leaf = (v: (typeof tree)[number]) => v.color[1] > v.color[0] * 1.1;
const bark = tree.filter((v) => !leaf(v));

/**
 * The split olive at the roadside farm was a fork carrying two great twenty-faced spheres, which
 * read as green gems. It is an old olive split by age into two halves, each with its own crown.
 */
describe('The split olive is an old olive parted in two', () => {
  it('keeps within the first one’s reach and height', () => {
    for (const v of tree) {
      expect(Math.abs(v.x)).toBeLessThan(1.76);
      expect(v.z).toBeGreaterThan(-1.01);
      expect(v.z).toBeLessThan(0.9);
      expect(v.y).toBeGreaterThanOrEqual(0);
      expect(v.y).toBeLessThan(3.54);
    }
  });

  it('parts from one root into two halves with open sky between them', () => {
    const between = (low: number, high: number) => bark.filter((v) => v.y > low && v.y < high);
    // One root at the foot...
    expect(Math.max(...between(0.1, 0.5).map((v) => Math.abs(v.x)))).toBeLessThan(0.45);
    // ...and two halves apart above it, nothing of either in the middle.
    const halves = between(1.3, 1.9);
    expect(halves.some((v) => v.x < -0.3)).toBe(true);
    expect(halves.some((v) => v.x > 0.3)).toBe(true);
    expect(halves.filter((v) => Math.abs(v.x) < 0.15)).toEqual([]);
  });

  it('carries a crown of many clumps over each half, in more than one green', () => {
    const leaves = tree.filter(leaf);
    expect(leaves.filter((v) => v.x < -0.4).length).toBeGreaterThan(30);
    expect(leaves.filter((v) => v.x > 0.4).length).toBeGreaterThan(30);
    const greens = new Set(
      leaves.map((v) => {
        const [r, g, b] = v.color as [number, number, number];
        return `${(r / g).toFixed(1)},${(b / g).toFixed(1)}`;
      }),
    );
    expect(greens.size).toBeGreaterThanOrEqual(3);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'split_olive'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def split_olive\(\):/m);
  });
});
