import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { lakePlaces } from '../../src/content/lake/places';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { modelVertices, placedVertex } from '../helpers/glb';

const cove = campaignLayout('sheltered-cove')!;
const rack = cove.decor.filter((d) => d.asset === 'fish_rack');
const jar = cove.decor.find((d) => d.asset === 'amphora' && d.z < 0)!;
const { state } = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v9-cove-berthed.json', 'utf8')),
);
const obstacles = layoutObstacles(state);
const grid = new WalkGrid(obstacles, cove.terrain, cove.bounds.min, cove.bounds.max);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const off = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return far(p, { x: a.x + dx * t, z: a.z + dz * t });
};
/** The model that ships: its four feet are the lowest of it, and its rails the longest. */
const model = modelVertices('fish_rack');
const feet = model.filter((v) => v.y < 0.03);
const LENGTH = Math.max(...model.map((v) => v.x)) - Math.min(...model.map((v) => v.x));

describe('The cove dries its catch', () => {
  it('on one rack above the landing, between the pier and the camp', () => {
    expect(state.region).toBe('sheltered-cove');
    expect(rack).toHaveLength(1);
    const pier = cove.decor.find((d) => d.asset === 'landing_pier')!;
    const fire = cove.decor.find((d) => d.asset === 'campfire')!;
    const [at] = rack;
    expect(cove.terrain(at!)).toBe(true);
    // Nearer the boats than the fire is, and well up from the water's edge.
    expect(far(at!, pier)).toBeLessThan(far(fire, pier));
    expect(at!.z - pier.z).toBeGreaterThan(3);
    // It stands across the wind off the lake, a little askew as things put up by hand are.
    expect(Math.abs(at!.rotation ?? 0)).toBeGreaterThan(0.03);
    expect(Math.abs(at!.rotation ?? 0)).toBeLessThan(0.3);
  });

  it('closes the ground under it from end to end, and under the salt jar beside it', () => {
    const without = new WalkGrid(
      obstacles.filter(
        (o) => !(o.x === rack[0]!.x && o.z === rack[0]!.z) && !(o.x === jar.x && o.z === jar.z),
      ),
      cove.terrain,
      cove.bounds.min,
      cove.bounds.max,
    );
    const closed: string[] = [];
    for (let x = -14; x <= 14; x++)
      for (let z = -8; z <= 14; z++)
        if (without.walkable({ x, z }) && !grid.walkable({ x, z })) closed.push(`${x},${z}`);
    expect(closed).toEqual(['-6,-2', '-5,-2', '-4,-2', '-3,-3']);
    // All four feet of the rack, where the model has them and turned as it is placed, are
    // on closed ground; and the jar is within a step of its end.
    const corners = new Set(feet.map((v) => `${Math.sign(v.x)} ${Math.sign(v.z)}`));
    expect([...corners].sort()).toEqual(['-1 -1', '-1 1', '1 -1', '1 1']);
    expect(Math.min(...feet.map((v) => Math.abs(v.x)))).toBeGreaterThan(0.9);
    expect(Math.min(...feet.map((v) => Math.abs(v.z)))).toBeGreaterThan(0.35);
    for (const foot of feet) {
      const at = placedVertex(rack[0]!, foot);
      expect(grid.walkable({ x: Math.round(at.x), z: Math.round(at.z) }), JSON.stringify(at)).toBe(
        false,
      );
    }
    expect(LENGTH).toBeGreaterThan(2.1);
    expect(LENGTH).toBeLessThan(2.3);
    expect(far(jar, placedVertex(rack[0]!, { x: LENGTH / 2, z: 0 }))).toBeLessThan(1.6);
    // Judged without them, as a save is, every one of those cells is open ground.
    const own = new WalkGrid(cove.obstacles, cove.terrain, cove.bounds.min, cove.bounds.max);
    for (const cell of closed) {
      const [x, z] = cell.split(',').map(Number);
      expect(own.walkable({ x: x!, z: z! }), cell).toBe(true);
    }
  });

  it('leaves every path, place and animal clear, and can be walked right round', () => {
    const pieces = [rack[0]!, jar];
    for (const piece of pieces) {
      for (const [a, b, width] of cove.paths ?? [])
        expect(off(piece, a, b), piece.asset).toBeGreaterThan(width / 2 + 1);
      for (const place of lakePlaces['sheltered-cove'])
        if ('x' in place) expect(far(place, piece), place.id).toBeGreaterThan(2.5);
      for (const animal of regionWildlife('sheltered-cove'))
        expect(far(animal, piece), animal.id).toBeGreaterThan(3);
    }
    // From the path, round the west end and back by the north side.
    const start = { x: 0, z: -3 };
    for (const goal of [
      { x: -7, z: -2 },
      { x: -5, z: -1 },
      { x: -5, z: -3 },
      { x: -3, z: -2 },
    ]) {
      expect(grid.walkable(goal), JSON.stringify(goal)).toBe(true);
      expect(findPath(grid, start, goal).length, JSON.stringify(goal)).toBeGreaterThan(0);
    }
  });

  it('answers Examine with a line of its own', () => {
    expect(sceneryExamine('fish_rack')).toEqual({
      name: 'Drying fish',
      text: 'The catch, split and salted, drying in the wind off the lake.',
    });
    expect(sceneryExamine('nets')!.text).not.toBe(sceneryExamine('fish_rack')!.text);
  });
});
