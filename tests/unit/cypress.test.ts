import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const cypress = modelVertices('cypress');
const leaf = (v: (typeof cypress)[number]) => v.color[1] > v.color[0] && v.color[1] > v.color[2];
const foliage = cypress.filter(leaf);

describe('The cypress is one column of foliage, not a stack of cones', () => {
  it('stands as tall and as narrow as the first, on a short bare trunk', () => {
    for (const v of cypress) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.72);
      expect(v.y).toBeLessThan(4.6);
    }
    expect(Math.max(...cypress.map((v) => v.y))).toBeGreaterThan(4.3);
    expect(Math.min(...foliage.map((v) => v.y))).toBeGreaterThan(0.4);
  });

  it('is widest low down and narrows without a step to its point', () => {
    // Widest reach in each half-metre band, from the trunk up.
    const widths: number[] = [];
    for (let low = 1; low < 4; low += 0.5) {
      const band = foliage.filter((v) => v.y >= low && v.y < low + 0.5);
      widths.push(Math.max(...band.map((v) => Math.hypot(v.x, v.z))));
    }
    const widest = widths.indexOf(Math.max(...widths));
    expect(widest).toBeLessThanOrEqual(2);
    // The stacked cones stepped out again at the foot of every tier; the column never does.
    for (let i = widest + 1; i < widths.length; i++)
      expect(widths[i]!).toBeLessThan(widths[i - 1]! + 0.05);
  });

  it('is mottled in two greens, as tufts catch the sun', () => {
    expect(new Set(foliage.map((v) => v.color[1].toFixed(2))).size).toBeGreaterThanOrEqual(2);
  });

  it('costs Capernaum less than it has left, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/cypress.glb').length).toBeLessThanOrEqual(10000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'cypress'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def cypress\(\):/m);
  });
});
