import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const rack = modelVertices('supply_rack');
// The first rack's slats were .055 thick with their middle at .64: what is set on it sits at .69.
const TOP = 0.6675;

/**
 * The supply rack at the spring and at the farm was seven planks on four square legs, which
 * read as a garden table. It is rough poles: four legs splayed a little at the foot, rails
 * lashed along them, a brace on each long side, and split poles laid across for its top.
 */
describe('The supply rack is lashed from rough poles', () => {
  it('keeps the first rack’s footprint and the height of its top', () => {
    for (const v of rack) {
      expect(Math.abs(v.x)).toBeLessThan(0.76);
      expect(Math.abs(v.z)).toBeLessThan(0.42);
      expect(v.y).toBeGreaterThan(-0.01);
      expect(v.y).toBeLessThanOrEqual(TOP);
    }
    expect(Math.max(...rack.map((v) => v.y))).toBeGreaterThan(TOP - 0.01);
  });

  it('lays its top of many poles side by side', () => {
    // Each pole of the top is drawn between its two ends, which reach past the rails.
    const top = rack.filter((v) => v.y > 0.6 && Math.abs(v.z) > 0.34);
    const xs = [...new Set(top.map((v) => Math.round(v.x * 100)))].sort((a, b) => a - b);
    const poles = xs.filter((x, i) => i === 0 || x - xs[i - 1]! > 4).length;
    expect(poles).toBeGreaterThanOrEqual(9);
  });

  it('stands on four splayed legs, braced along both long sides', () => {
    const feet = rack.filter((v) => v.y < 0.02);
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const)
      expect(feet.some((v) => v.x * sx > 0.62 && v.z * sz > 0.29)).toBe(true);
    // A brace runs from low on one leg to high on the other: its foot is all that stands at
    // this height, on both long sides.
    const braces = rack.filter((v) => v.y > 0.08 && v.y < 0.16);
    expect(braces.some((v) => v.z > 0.25)).toBe(true);
    expect(braces.some((v) => v.z < -0.25)).toBe(true);
  });

  it('stays within the farm’s allowance, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/supply_rack.glb').length).toBeLessThan(18000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'supply_rack'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def supply_rack\(\):/m);
  });
});
