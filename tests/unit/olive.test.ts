import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const olive = modelVertices('olive');
const leaf = (v: (typeof olive)[number]) => v.color[1] > v.color[0] && v.color[1] > v.color[2];
const crown = olive.filter(leaf);
const wood = olive.filter((v) => !leaf(v));

describe('The olive is an old tree in many clumps of leaf, not a few great stones', () => {
  it('keeps the first olive’s spread and height, and its crown above a walker’s head', () => {
    for (const v of olive) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(2.1);
      expect(v.y).toBeLessThan(3.35);
    }
    expect(Math.min(...crown.map((v) => v.y))).toBeGreaterThan(1.6);
  });

  it('carries its leaves in three greens: dark above, silver, and deep where they crowd', () => {
    const shades = new Set(crown.map((v) => v.color[1].toFixed(2)));
    expect(shades.size).toBeGreaterThanOrEqual(3);
    const greens = crown.map((v) => v.color[1]);
    expect(Math.max(...greens) - Math.min(...greens)).toBeGreaterThan(0.12);
  });

  it('is ten clumps of leaf round the leader, each on its own', () => {
    // Twenty-faced clumps, flat-shaded: sixty corners each.
    expect(crown.length / 60).toBeGreaterThanOrEqual(10);
    // Grey-brown bark, not the dark brown of a beam.
    for (const v of wood) expect(v.color[0]).toBeGreaterThan(v.color[2]);
  });

  it('costs no more than the first, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/olive.glb').length).toBeLessThanOrEqual(30260);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'olive'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def olive\(\):/m);
  });
});
