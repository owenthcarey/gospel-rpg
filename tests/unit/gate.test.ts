import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const gate = modelVertices('gate');
// The palings are the paler wood; the posts, rails and brace are darker.
const paling = gate.filter((v) => v.color[0] > 0.36 && v.color[0] > v.color[2] * 1.6);

/**
 * The lanes' gate was three flat rails across the passage between two posts. It is two leaves
 * of split palings cut to points, nailed to rails with a brace, hung on rough posts.
 */
describe('The lanes’ gate is two leaves of pointed palings', () => {
  it('keeps the first gate’s span, depth and height', () => {
    for (const v of gate) {
      expect(Math.abs(v.x)).toBeLessThan(1.48);
      expect(Math.abs(v.z)).toBeLessThan(0.08);
      expect(v.y).toBeGreaterThanOrEqual(0);
      expect(v.y).toBeLessThanOrEqual(1.25);
    }
  });

  it('stands its palings side by side across the passage, each cut to a point', () => {
    // Count the palings by the gaps between them along the top.
    const tops = paling.filter((v) => v.y > 0.95).map((v) => v.x);
    const sorted = [...tops].sort((a, b) => a - b);
    const boards = sorted.filter((x, i) => i === 0 || x - sorted[i - 1]! > 0.015).length;
    expect(boards).toBeGreaterThanOrEqual(12);
    // Each paling's point stands above its shoulders.
    expect(Math.max(...paling.map((v) => v.y))).toBeGreaterThan(1.1);
    // The two leaves meet in the middle with a gap between them.
    expect(tops.some((x) => Math.abs(x) < 0.025)).toBe(false);
  });

  it('is built by the walls kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--walls': \[[^\]]*'gate'/);
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def gate\(\):/m);
  });
});
