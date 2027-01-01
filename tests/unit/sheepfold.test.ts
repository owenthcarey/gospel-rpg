import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  campaignLayout,
  decorFootprints,
  layoutObstacles,
} from '../../src/content/campaign/layouts';
import { examinations } from '../../src/content/examine';
import { namedScenery, sceneryExaminations } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { examinable } from '../../src/scene/interaction';

const road = campaignLayout('galilean-road')!;
const walls = road.decor.filter((d) => d.examine === 'sheepfold');
const flock = regionWildlife('galilean-road').filter((c) => c.asset === 'sheep');
const { state } = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8')),
);
const grid = (shut: Point[] = []) =>
  new WalkGrid(
    [...layoutObstacles(state), ...shut.map((p) => ({ ...p, width: 0.1, depth: 0.1 }))],
    road.terrain,
    road.bounds.min,
    road.bounds.max,
  );
/** The two ends of a wall on the ground: the model is 3.08 m long before it is stretched. */
const ends = (wall: (typeof walls)[number]): [Point, Point] => {
  const half = (3.08 * (wall.scaleX ?? 1)) / 2;
  const along =
    Math.abs(Math.sin(wall.rotation ?? 0)) > 0.5 ? { x: 0, z: half } : { x: half, z: 0 };
  return [
    { x: wall.x - along.x, z: wall.z - along.z },
    { x: wall.x + along.x, z: wall.z + along.z },
  ];
};
// The inside faces of the four sides.
const inside = {
  west: Math.min(...walls.map((w) => w.x)) + 0.23,
  east: Math.max(...walls.map((w) => w.x)) - 0.23,
  south: Math.min(...walls.map((w) => w.z)) + 0.23,
  north: Math.max(...walls.map((w) => w.z)) - 0.23,
};
const within = (p: Point, margin = 0) =>
  p.x > inside.west + margin &&
  p.x < inside.east - margin &&
  p.z > inside.south + margin &&
  p.z < inside.north - margin;
const GAP: Point = { x: -9, z: -9 };

describe('A sheepfold stands round the flock on the Galilean road', () => {
  it('is built of dry-stone wall on all four sides, and of nothing the road did not have room for', () => {
    expect(walls.length).toBeGreaterThanOrEqual(6);
    for (const wall of walls) expect(wall.asset).toBe('low_wall');
    for (const side of ['x', 'z'] as const)
      for (const edge of [Math.min, Math.max])
        expect(
          walls.filter((w) => w[side] === edge(...walls.map((v) => v[side]))).length,
          side,
        ).toBeGreaterThanOrEqual(1);
    // About six meters by five: room for four sheep, and small beside the pasture.
    expect(inside.east - inside.west).toBeGreaterThan(4.5);
    expect(inside.east - inside.west).toBeLessThan(7);
    expect(inside.north - inside.south).toBeGreaterThan(4);
    expect(inside.north - inside.south).toBeLessThan(6);
  });

  it('stands on level ground, so no wall floats at one end or is buried at the other', () => {
    for (const wall of walls) {
      const [a, b] = ends(wall);
      const middle = road.height!(wall);
      for (const end of [a, b]) expect(Math.abs(road.height!(end) - middle)).toBeLessThan(0.04);
    }
  });

  it('leaves no way between two walls but the one gap', () => {
    // Along the north side the pieces meet, corner to corner, except at the gap.
    const north = walls
      .filter((w) => w.z === Math.max(...walls.map((v) => v.z)))
      .map(ends)
      .sort((p, q) => p[0].x - q[0].x);
    const openings = north.slice(1).map((piece, i) => piece[0].x - north[i]![1].x);
    expect(openings.filter((open) => open > 0.3)).toHaveLength(1);
    const open = Math.max(...openings);
    // Wide enough to drive sheep through, and for the traveler.
    expect(open).toBeGreaterThan(1.2);
    expect(open).toBeLessThan(2);
    // The east side runs up to the old olive, which is the last post of the north side.
    const olive = road.decor.find((d) => d.asset === 'olive' && d.x === -7 && d.z === -10)!;
    expect(olive).toBeDefined();
    const east = walls.find((w) => w.x === olive.x && w.z < olive.z)!;
    expect(olive.z - ends(east)[1].z).toBeLessThan(0.6);
    expect(north.at(-1)![1].x).toBeGreaterThan(olive.x - 0.3);
    // It runs down to the south side, 0.25 m to each face of its middle, and meets it.
    const south = Math.min(...walls.map((w) => w.z));
    expect(ends(east)[0].z).toBeLessThanOrEqual(south + 0.25);
  });

  it('keeps every sheep inside, with room to wander and none against a wall', () => {
    expect(flock).toHaveLength(4);
    for (const sheep of flock) {
      expect(within(sheep, 0.6), sheep.id).toBe(true);
      expect(grid().walkable({ x: Math.round(sheep.x), z: Math.round(sheep.z) }), sheep.id).toBe(
        true,
      );
    }
    const open = [];
    for (let x = -13; x <= -7; x++)
      for (let z = -13; z <= -9; z++)
        if (within({ x, z }) && grid().walkable({ x, z })) open.push({ x, z });
    // Five cells by four, every one of them open ground.
    expect(open).toHaveLength(20);
  });

  it('is walked into through the gap and no other way', () => {
    const from = { x: 0, z: -4 };
    for (const sheep of flock) {
      const cell = { x: Math.round(sheep.x), z: Math.round(sheep.z) };
      const way = findPath(grid(), from, cell);
      expect(way.at(-1), sheep.id).toEqual(cell);
      expect(
        way.some((p) => p.x === GAP.x && p.z === GAP.z),
        sheep.id,
      ).toBe(true);
      // With the gap stopped up there is no way in at all.
      expect(findPath(grid([GAP]), from, cell).at(-1), sheep.id).not.toEqual(cell);
    }
    expect(grid().walkable(GAP)).toBe(true);
  });

  it('closes no ground outside itself, and leaves the road and its places as they were', () => {
    const own = decorFootprints(walls);
    // The two along the south are past the edge of the ground, and close none of it.
    expect(own).toHaveLength(6);
    const without = layoutObstacles(state).filter(
      (o) => !own.some((f) => f.x === o.x && f.z === o.z && f.width === o.width),
    );
    expect(layoutObstacles(state).length - without.length).toBe(own.length);
    const before = new WalkGrid(without, road.terrain, road.bounds.min, road.bounds.max);
    const closed = [];
    for (let x = road.bounds.min; x <= road.bounds.max; x++)
      for (let z = road.bounds.min; z <= road.bounds.max; z++)
        if (before.walkable({ x, z }) && !grid().walkable({ x, z })) closed.push({ x, z });
    // Two cells each side of the gap, four down the west side and three down the east.
    expect(closed).toHaveLength(11);
    for (const p of closed) {
      expect(within(p), `${p.x},${p.z}`).toBe(false);
      expect(p.x >= -13 && p.x <= -7 && p.z >= -13 && p.z <= -9, `${p.x},${p.z}`).toBe(true);
    }
  });

  it('has its ground trodden bare inside and through the gap, and nowhere else', () => {
    const trodden = (road.paths ?? []).filter(([a, b]) => [a, b].some((p) => within(p)));
    expect(trodden).toHaveLength(2);
    for (const [a, b, width] of trodden) {
      // Drawn 1.26 times as wide as asked: no edge of it runs under a wall.
      const half = width * 0.63;
      const flat = a.z === b.z;
      for (const p of [a, b]) {
        expect(p.x).toBeGreaterThan(inside.west + (flat ? 0.3 : half));
        expect(p.x).toBeLessThan(inside.east - (flat ? 0.3 : half));
        expect(p.z).toBeGreaterThan(inside.south + (flat ? half : 0.3));
        if (flat) expect(p.z).toBeLessThan(inside.north - half);
      }
    }
    // One of them leads out through the gap and stops short of the pasture beyond.
    const out = trodden.find(([a, b]) => Math.max(a.z, b.z) > inside.north)!;
    expect(out).toBeDefined();
    expect(Math.abs(out[0].x - GAP.x)).toBeLessThan(0.5);
    expect(Math.max(out[0].z, out[1].z)).toBeLessThan(inside.north + 1.5);
  });

  it('answers Examine as a sheepfold, while other walls stay walls', () => {
    const mesh = (metadata: Record<string, string>) => ({
      metadata,
      isVisible: true,
      isEnabled: () => true,
    });
    expect(examinable(mesh({ assetId: 'low_wall', examine: 'sheepfold' }))).toEqual(
      namedScenery.sheepfold,
    );
    expect(examinable(mesh({ assetId: 'low_wall' }))).toEqual(sceneryExaminations.low_wall);
    // A name no layout owns falls back to the model's own line.
    expect(examinable(mesh({ assetId: 'low_wall', examine: 'pigsty' }))).toEqual(
      sceneryExaminations.low_wall,
    );
    for (const [id, line] of Object.entries(namedScenery)) {
      expect(line.name.length, id).toBeLessThanOrEqual(16);
      expect(line.text, id).toMatch(/^[A-Z].{8,70}[.!]$/);
      expect(Object.values(examinations), id).not.toContain(line.text);
      expect(Object.values(sceneryExaminations).map((s) => s!.text)).not.toContain(line.text);
    }
  });
});
