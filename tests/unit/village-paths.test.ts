import { describe, expect, it } from 'vitest';
import { buildings, isLand, obstacles, trees } from '../../src/content/region';
import { VILLAGE_PATHS, pathDistance } from '../../src/content/terrain';
import { footingAt } from '../../src/content/audio/footing';
import { regionWays, villageWays } from '../../src/content/ways';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { districtLayout } from '../../src/content/campaign/layouts';
import { gateways } from '../../src/content/campaign/places';
import type { Point } from '../../src/game/types';

// A house's door is in the middle of its front, which faces its local −z.
const door = (b: (typeof buildings)[number]): Point => {
  const reach = b.asset === 'house_large' ? 2.8 : 2.25,
    r = b.rotation ?? 0;
  return { x: b.x - reach * Math.sin(r), z: b.z - reach * Math.cos(r) };
};

describe('Capernaum’s footpaths', () => {
  it('lead to every house door', () => {
    for (const b of buildings)
      expect(pathDistance(door(b), VILLAGE_PATHS), JSON.stringify(b)).toBeLessThan(0.7);
  });

  it('leave every door clear', () => {
    // The market stall stood on a doorstep, its corner post up through the awning there.
    const others = obstacles.filter((o) => !buildings.some((b) => b.x === o.x && b.z === o.z));
    for (const b of buildings) {
      const at = door(b);
      for (const o of others)
        expect(
          Math.abs(at.x - o.x) < o.width / 2 && Math.abs(at.z - o.z) < o.depth / 2,
          `${b.x},${b.z} behind ${o.x},${o.z}`,
        ).toBe(false);
    }
  });

  // The big house to the north and the one to the south each stood on half the main road, and
  // the west house on the lane before it.
  it('pass every house by', () => {
    for (const house of buildings) {
      const [w, d] = house.asset === 'house_large' ? [2.35, 2] : [1.85, 1.6],
        turn = house.rotation ?? 0;
      const at = (across: number, out: number): Point => ({
        x: house.x + across * Math.cos(turn) + out * Math.sin(turn),
        z: house.z + out * Math.cos(turn) - across * Math.sin(turn),
      });
      for (let t = -1; t <= 1.001; t += 0.2)
        for (const p of [at(w! * t, d!), at(w! * t, -d!), at(w!, d! * t), at(-w!, d! * t)])
          expect(
            pathDistance(p, villageWays()),
            `${house.x},${house.z} ${JSON.stringify(p)}`,
          ).toBeGreaterThan(0);
    }
  });

  it('pass every tree by, the ones beyond the village too', () => {
    // The main road is drawn on past its last corner and out of sight over the hills: an olive
    // stood in the middle of it there, and then, where it runs on to the north, a cypress.
    for (const tree of trees)
      expect(
        pathDistance(tree, villageWays()),
        `${tree.asset} ${tree.x},${tree.z}`,
      ).toBeGreaterThan(0.2);
  });

  it('come to the way up into the lanes, and take up from it again', () => {
    const up = gateways.find((g) => g.id === 'to-lanes')!,
      down = gateways.find((g) => g.id === 'to-shore')!;
    expect(pathDistance(up, VILLAGE_PATHS)).toBeLessThan(-1);
    expect(pathDistance(down.arrival, VILLAGE_PATHS)).toBeLessThan(-1);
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

  // A large house stood on half the street at either end of it, and the whole outer row had
  // its backs to the village.
  it('pass every house by, and come up to each outer one’s door', () => {
    // As the ways are drawn: those that leave the lanes run on into the country.
    const ways = regionWays('capernaum-lanes');
    const houses = districtLayout.decor.filter((d) => /^house/.test(d.asset));
    const outer = houses.filter((d) => Math.abs(d.x) > 18);
    expect(outer).toHaveLength(8);
    const half = (asset: string) => (asset === 'house_large' ? [2.35, 2] : [1.85, 1.6]);
    for (const house of houses) {
      const [w, d] = half(house.asset),
        turn = house.rotation ?? 0,
        size = house.scale ?? 1;
      const at = (across: number, out: number): Point => ({
        x: house.x + (across * Math.cos(turn) + out * Math.sin(turn)) * size,
        z: house.z + (out * Math.cos(turn) - across * Math.sin(turn)) * size,
      });
      // Round the walls at every half metre: no way's worn earth runs under them.
      for (let t = -1; t <= 1.001; t += 0.2)
        for (const p of [at(w! * t, d!), at(w! * t, -d!), at(w!, d! * t), at(-w!, d! * t)])
          expect(
            pathDistance(p, ways),
            `${house.x},${house.z} ${JSON.stringify(p)}`,
          ).toBeGreaterThan(0);
      if (!outer.includes(house)) continue;
      expect(pathDistance(at(0, d! + 0.6), ways), `${house.x},${house.z}`).toBeLessThan(0.7);
      // The door is on the village's side, or on the street.
      expect(Math.abs(at(0, d!).x) < Math.abs(house.x) - 1 || house.rotation === Math.PI).toBe(
        true,
      );
    }
  });
});
