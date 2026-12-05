import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const first = { basket_empty: 68944, basket_fish: 100264, bread_basket: 77644 } as const;
const baskets = Object.keys(first) as (keyof typeof first)[];
const shade = (v: { color: readonly number[] }) =>
  v.color
    .slice(0, 3)
    .map((c) => c.toFixed(2))
    .join();

/**
 * The baskets were twelve staves and forty-eight short beams each, a cage that showed the ground
 * through it and cost more than a boat; the catch in them was green.
 */
describe('The baskets are woven close, and the catch in them is fish', () => {
  it.each(baskets)('%s keeps the first one’s shape, for less', (asset) => {
    const basket = modelVertices(asset);
    for (const v of basket) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.42);
      expect(v.y).toBeLessThan(0.66);
    }
    // The weave: the wall in rows of two shades, over and under.
    const wall = basket.filter((v) => v.y > 0.05 && v.y < 0.5 && Math.hypot(v.x, v.z) > 0.25);
    expect(new Set(wall.map(shade)).size).toBeGreaterThan(3);
    expect(readFileSync(`public/assets/models/${asset}.glb`).length).toBeLessThan(first[asset]);
  });

  it('heaps silver fish in the fish basket, not green ones', () => {
    const catch_ = modelVertices('basket_fish').filter(
      (v) => v.y > 0.45 && Math.hypot(v.x, v.z) < 0.33,
    );
    expect(catch_.length).toBeGreaterThan(0);
    for (const v of catch_) expect(v.color[1]).toBeLessThan(Math.max(v.color[0], v.color[2]) * 1.1);
    expect(catch_.some((v) => Math.min(...v.color) > 0.45)).toBe(true);
  });

  it('lines the bread basket with linen under round loaves', () => {
    const top = modelVertices('bread_basket').filter((v) => v.y > 0.45);
    const crust = top.filter((v) => v.color[0] > v.color[2] * 2.5);
    const linen = top.filter((v) => v.color[2] > v.color[0] * 0.65 && Math.min(...v.color) > 0.4);
    expect(crust.length).toBeGreaterThan(0);
    expect(linen.length).toBeGreaterThan(0);
  });

  it('are built by the crops kit', () => {
    const recipe = readFileSync('tools/blender/crops.py', 'utf8');
    for (const asset of baskets) {
      expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
        new RegExp(`'--crops': \\[[^\\]]*'${asset}'`),
      );
      expect(recipe).toMatch(new RegExp(`^def ${asset}\\(\\):`, 'm'));
    }
  });
});
