import { describe, expect, it } from 'vitest';
import { buildings, isLand, obstacles, trees } from '../../src/content/region';
import { VILLAGE_PATHS, pathDistance } from '../../src/content/terrain';
import { footingAt } from '../../src/content/audio/footing';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { districtLayout } from '../../src/content/campaign/layouts';
import type { Point } from '../../src/game/types';

// A house's door is in the middle of its front, which faces its local −z.
const door = (b: (typeof buildings)[number]): Point => {
  const reach = b.asset === 'house_large' ? 2.8 : 2.25,
    r = b.rotation ?? 0;
  return { x: b.x - reach * Math.sin(r), z: b.z - reach * Math.cos(r) };
};

describe('Capernaum’s footpaths', () => {
  it('lead to every house door but the one the market stall stands before', () => {
    for (const b of buildings) {
      const at = door(b);
      // Miriam’s stall is set up in the street before her own door, on its dry patch.
      if (b.x === -8 && b.z === 5) continue;
      expect(pathDistance(at, VILLAGE_PATHS), JSON.stringify(b)).toBeLessThan(0.7);
    }
  });

  it('bend round the palm to the house behind it, and run on to the corner house', () => {
    const palm = trees.find((t) => t.asset === 'palm' && t.z > 0)!;
    // The trunk stands off the worn earth, which passes it by.
    expect(pathDistance(palm, VILLAGE_PATHS)).toBeGreaterThan(0.4);
    expect(pathDistance(palm, VILLAGE_PATHS)).toBeLessThan(1.5);
    const corner = buildings.find((b) => b.x === -16 && b.z === -13)!;
    expect(footingAt('capernaum', door(corner))).toBe('earth');
  });

  it('stay on the land and off the trees and buildings they pass', () => {
    for (const [a, b, width] of VILLAGE_PATHS)
      for (let t = 0; t <= 1; t += 0.1) {
        const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        if (Math.abs(p.z) < 20 && p.x > -21) expect(isLand(p), JSON.stringify(p)).toBe(true);
        for (const tree of trees)
          expect(Math.hypot(p.x - tree.x, p.z - tree.z), tree.asset).toBeGreaterThan(width / 2);
      }
    // The spurs added to the doors run up to the walls, never across a house.
    for (const [a, b] of VILLAGE_PATHS.slice(5)) {
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      for (const o of obstacles)
        if (o.width > 3)
          expect(
            Math.abs(mid.x - o.x) > o.width / 2 || Math.abs(mid.z - o.z) > o.depth / 2,
            JSON.stringify(mid),
          ).toBe(true);
    }
  });
});

describe('The lanes’ footpaths', () => {
  it('lead to both house doors, the street turning in to the big house below its loom', () => {
    const steps = capernaumScenery['capernaum-lanes']!.filter((d) => d.asset === 'stone_threshold');
    expect(steps).toHaveLength(2);
    for (const step of steps)
      expect(pathDistance(step, districtLayout.paths), JSON.stringify(step)).toBeLessThan(0.7);
    expect(footingAt('capernaum-lanes', { x: 4.5, z: 8.6 })).toBe('earth');
  });

  it('run the street on to a lane past the far houses’ doors, as at Nain, clear of the trees', () => {
    const far = districtLayout.decor.filter((d) => d.asset === 'house' && d.z > 20);
    expect(far).toHaveLength(4);
    // Each faces the village: its door is on the side toward the lanes.
    for (const house of far) {
      expect(house.rotation).toBe(Math.PI);
      const door = { x: house.x, z: house.z - 2.05 };
      expect(pathDistance(door, districtLayout.paths), JSON.stringify(door)).toBeLessThan(0.3);
    }
    for (const tree of districtLayout.decor.filter(
      (d) => d.asset === 'olive' || d.asset === 'cypress',
    ))
      expect(pathDistance(tree, districtLayout.paths), JSON.stringify(tree)).toBeGreaterThan(0.5);
  });
});
