import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';
import { obstacles } from '../../src/content/region';

const stall = modelVertices('market');
const cloth = stall.filter((v) => v.y > 1.9);
const goods = stall.filter((v) => v.y > 0.95 && v.y < 1.6);
const red = (v: (typeof stall)[number]) => v.color[0] > v.color[1] * 3 && v.color[0] > 0.3;
const blue = (v: (typeof stall)[number]) => v.color[2] > v.color[0] * 1.5;

/**
 * The market stall was a striped board over a slab table with seven identical loaves in a row,
 * and it stood with its front to the house behind it.
 */
describe('The market stall is cloth on poles over a counter of mixed goods', () => {
  it('stands inside the footprint the walking grid keeps clear round it', () => {
    const footprint = obstacles.find((o) => o.x === -7 && o.z === 2)!;
    for (const v of stall) {
      expect(Math.abs(v.x)).toBeLessThan(footprint.width / 2);
      expect(Math.abs(v.z)).toBeLessThan(footprint.depth / 2);
    }
  });

  it('keeps its awning above a grown head, where the wind moves it, sagging between the poles', () => {
    expect(cloth.length).toBeGreaterThan(0);
    for (const v of cloth) expect(v.y).toBeLessThan(2.6);
    // Nothing hangs into the way between the counter and the awning's points.
    expect(stall.filter((v) => v.y > 1.6 && v.y < 2.15)).toEqual([]);
    const middle = cloth.filter((v) => Math.abs(v.z) < 0.1);
    const atPole = middle.filter((v) => Math.abs(v.x) > 1.6);
    const between = middle.filter((v) => Math.abs(v.x) < 0.1);
    expect(Math.min(...between.map((v) => v.y))).toBeLessThan(
      Math.min(...atPole.map((v) => v.y)) - 0.05,
    );
  });

  it('is turned to the street, high over the buyer with its points hung toward them', () => {
    const points = cloth.filter((v) => v.y < 2.235);
    expect(points.length).toBeGreaterThan(0);
    for (const v of points) expect(v.z).toBeLessThan(-0.9);
    const front = cloth.filter((v) => v.z < -0.9 && v.y > 2.4);
    const back = cloth.filter((v) => v.z > 0.9);
    expect(Math.max(...front.map((v) => v.y))).toBeGreaterThan(Math.max(...back.map((v) => v.y)));
  });

  it('sets out pomegranates, loaves, figs, a jar and a cloth, not a row of one thing', () => {
    expect(goods.some(red)).toBe(true);
    expect(goods.some(blue)).toBe(true);
    const shades = new Set(
      goods.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(1))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThan(5);
  });

  it('costs no more than the first, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/market.glb').length).toBeLessThanOrEqual(33544);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'market'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def market\(\):/m);
  });
});
