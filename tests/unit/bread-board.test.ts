import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const board = modelVertices('bread_board');
const loaf = board.filter((v) => {
  const [r, g, b] = v.color as [number, number, number];
  return r > g * 1.35 && b < r * 0.45;
});
// Flour and dough are the palest things on it.
const pale = board.filter((v) => Math.min(...v.color.slice(0, 3)) > 0.5);

/**
 * Hannah's bread board was a slab with three stretched octahedra on it, which read as gems. It
 * is a board of two planks dusted with flour, a lump of dough and two round loaves on it.
 */
describe('Hannah’s bread board has dough and loaves on it', () => {
  it('keeps the first board’s footprint, low on the table', () => {
    for (const v of board) {
      expect(Math.abs(v.x)).toBeLessThan(0.4001);
      expect(Math.abs(v.z)).toBeLessThan(0.35);
      expect(v.y).toBeGreaterThanOrEqual(0);
      expect(v.y).toBeLessThan(0.2);
    }
  });

  it('carries two round loaves apart from the dough, on flour', () => {
    const sorted = loaf.map((v) => v.z).sort((a, b) => a - b);
    const loaves = sorted.filter((z, i) => i === 0 || z - sorted[i - 1]! > 0.03).length;
    expect(loaves).toBe(2);
    // The dough is a pale mound standing clear of the loaves, over flour on the board.
    const dough = pale.filter((v) => v.y > 0.09);
    expect(dough.length).toBeGreaterThan(5);
    for (const d of dough)
      expect(Math.min(...loaf.map((v) => Math.hypot(v.x - d.x, v.z - d.z)))).toBeGreaterThan(0.1);
    expect(pale.filter((v) => v.y < 0.05).length).toBeGreaterThan(20);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'bread_board'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def bread_board\(\):/m);
  });
});
