import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROP_ASSETS } from '../../src/content/assets';
import { CHATTER } from '../../src/content/chatter';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { WALK_ROUTES, gateways, neighborhoodPlaces } from '../../src/content/campaign/places';
import { explorationAssets } from '../../src/content/inventories';
import { BENCH_FOOTPRINT, lifePlaces } from '../../src/content/life/places';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { modelVertices, placedVertex } from '../helpers/glb';

const lanes = campaignLayout('capernaum-lanes')!;
const looms = lanes.decor.filter((d) => d.asset === 'loom');
const loom = looms[0]!;
const { state } = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v6-living-capernaum.json', 'utf8')),
);
const grid = new WalkGrid(
  layoutObstacles(state),
  lanes.terrain,
  lanes.bounds.min,
  lanes.bounds.max,
);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const off = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return far(p, { x: a.x + dx * t, z: a.z + dz * t });
};
const model = modelVertices('loom');
const placed = model.map((v) => ({ ...placedVertex(loom, v), y: v.y, color: v.color }));
/**
 * The house the loom leans on, whose door is the gathering house's: its walls as drawn,
 * below the cornice and away from the porch round the door. It is set large, so they stand
 * well out from its obstacle's edge.
 */
const house = lanes.decor.find((d) => d.asset === 'house_large' && d.x === 5 && d.z === 13)!;
const walls = modelVertices('house_large')
  .filter((v) => v.y < 3 && Math.abs(v.x) > 1.2)
  .map((v) => placedVertex(house, v));
const front = Math.min(...walls.map((v) => v.z));
const corner = Math.min(...walls.map((v) => v.x));
/** The post by the door that marks the way in. */
const marker = (() => {
  const door = gateways.find((g) => g.id === 'to-house')!;
  return { x: door.x - 1.3, z: door.z };
})();
/** The band woven into the cloth: blue, where all else is wood, wool and clay. */
const blue = placed.filter((v) => v.color[2] > v.color[0] + 0.15);

describe('A loom by the gathering house door', () => {
  it('is an upright loom taller than a person, its cloth banded with blue', () => {
    expect(state.region).toBe('capernaum-lanes');
    expect(looms).toHaveLength(1);
    expect(lanes.terrain(loom)).toBe(true);
    const top = Math.max(...model.map((v) => v.y));
    expect(top).toBeGreaterThan(1.75);
    expect(top).toBeLessThan(2.1);
    // A stride across between its uprights, and less than a forearm deep with the wool.
    const xs = placed.map((v) => v.x);
    const zs = placed.map((v) => v.z);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1.2);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1.5);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(0.75);
    // The blue is high on it, in the cloth already woven, not in the warp below.
    expect(blue.length).toBeGreaterThan(8);
    for (const v of blue) expect(v.y).toBeGreaterThan(1.3);
  });

  it('leans back against the house front, its weights hanging out toward the lane', () => {
    expect(house).toBeDefined();
    expect(front).toBeGreaterThan(10.2);
    expect(front).toBeLessThan(10.4);
    // Its back is against the wall and never into it, and all of it is in front of the
    // wall, between the corner of the house and the post by the door.
    const back = Math.max(...placed.map((v) => v.z));
    expect(back).toBeLessThan(front);
    expect(back).toBeGreaterThan(front - 0.1);
    for (const v of placed) {
      expect(v.x).toBeGreaterThan(corner + 0.05);
      expect(far(v, marker)).toBeGreaterThan(0.35);
    }
    // The top is nearer the wall than the foot, as a loom leans.
    const high = placed.filter((v) => v.y > 1.6);
    const low = placed.filter((v) => v.y < 0.4);
    const mean = (vs: typeof placed) => vs.reduce((s, v) => s + v.z, 0) / vs.length;
    expect(mean(high)).toBeGreaterThan(mean(low) + 0.12);
  });

  it('closes the two cells it stands on, and the way past it and to the door stays open', () => {
    const without = new WalkGrid(
      layoutObstacles(state).filter((o) => !(o.x === loom.x && o.z === loom.z)),
      lanes.terrain,
      lanes.bounds.min,
      lanes.bounds.max,
    );
    const closed: string[] = [];
    for (let x = -14; x <= 14; x++)
      for (let z = -14; z <= 14; z++)
        if (without.walkable({ x, z }) && !grid.walkable({ x, z })) closed.push(`${x},${z}`);
    expect(closed.sort()).toEqual(['2,10', '3,10']);
    for (const v of placed)
      expect(grid.walkable({ x: Math.round(v.x), z: Math.round(v.z) }), JSON.stringify(v)).toBe(
        false,
      );
    // From where the gathering house lets out, to either side of it and to the door.
    const arrival = gateways.find((g) => g.id === 'house-exit')!.arrival;
    const door = gateways.find((g) => g.id === 'to-house')!;
    for (const goal of [{ x: 1, z: 10 }, { x: 4, z: 10 }, { x: 2, z: 9 }, door]) {
      expect(grid.walkable(goal), JSON.stringify(goal)).toBe(true);
      expect(findPath(grid, arrival, goal).length, JSON.stringify(goal)).toBeGreaterThan(0);
    }
    // And every cell reached before it stood there is reached still.
    let reached = 0;
    for (let x = -14; x <= 14; x++)
      for (let z = -14; z <= 14; z++)
        if (grid.walkable({ x, z }) && findPath(without, arrival, { x, z }).length) {
          expect(findPath(grid, arrival, { x, z }).length, `${x},${z}`).toBeGreaterThan(0);
          reached++;
        }
    expect(reached).toBeGreaterThan(400);
  });

  it('keeps clear of the lanes, the door, the bench, the places and the walks', () => {
    for (const [a, b, width] of lanes.paths ?? [])
      for (const v of placed)
        expect(off(v, a, b), JSON.stringify([a, b])).toBeGreaterThan(width / 2 + 0.8);
    const marks: Point[] = [
      ...neighborhoodPlaces['capernaum-lanes'].flatMap((p) => ('x' in p ? [p] : [])),
      ...(lifePlaces['capernaum-lanes'] ?? []).flatMap((p) => ('x' in p ? [p] : [])),
      ...gateways.filter((g) => g.to === 'capernaum-lanes').map((g) => g.arrival),
      ...gateways.filter((g) => g.from === 'capernaum-lanes'),
    ];
    expect(marks.length).toBeGreaterThan(6);
    for (const mark of marks)
      for (const v of placed) expect(far(mark, v), JSON.stringify(mark)).toBeGreaterThan(1.5);
    // The landing bench, when it is set out, stands well in front of it.
    for (const v of placed)
      expect(v.z - (BENCH_FOOTPRINT.z + BENCH_FOOTPRINT.depth / 2)).toBeGreaterThan(2);
    for (const route of Object.values(WALK_ROUTES))
      for (const [a, b] of route.slice(1).map((p, i) => [route[i]!, p] as const))
        expect(off(loom, a, b)).toBeGreaterThan(2);
    for (const animal of regionWildlife('capernaum-lanes'))
      expect(far(animal, loom) - (animal.roam ?? 0), animal.id).toBeGreaterThan(2);
  });

  it('is in the catalog and the lanes load it, answers Examine, and Ruth speaks of it', () => {
    expect(PROP_ASSETS).toContain('loom');
    expect(explorationAssets('capernaum-lanes')).toContain('loom');
    expect(explorationAssets('capernaum')).not.toContain('loom');
    expect(sceneryExamine('loom')).toEqual({
      name: 'Loom',
      text: 'A loom leaned on the wall. Clay weights hold the threads taut.',
    });
    expect(CHATTER.ruth).toContain('Two spans more and the cloth is done.');
  });
});
