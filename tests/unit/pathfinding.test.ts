import { describe, expect, it } from 'vitest';
import { buildings, interactables, isLand, obstacles } from '../../src/content/region';
import { distance, findPath, WalkGrid } from '../../src/game/pathfinding';

describe('walkability and A*', () => {
  it('takes a shortest diagonal path across open terrain', () => {
    const grid = new WalkGrid();
    const path = findPath(grid, { x: 0, z: 0 }, { x: 4, z: 4 });
    expect(path).toHaveLength(5);
    expect(path.reduce((sum, p, i) => sum + (i ? distance(path[i - 1]!, p) : 0), 0)).toBeCloseTo(
      4 * Math.SQRT2,
    );
  });
  it('routes around a building without corner cutting', () => {
    const grid = new WalkGrid([{ x: 0, z: 0, width: 3, depth: 5 }]);
    const path = findPath(grid, { x: -4, z: 0 }, { x: 4, z: 0 });
    expect(path.length).toBeGreaterThan(8);
    for (let i = 0; i < path.length; i++) {
      expect(grid.walkable(path[i]!)).toBe(true);
      if (i) {
        const a = path[i - 1]!,
          b = path[i]!;
        expect(grid.walkable({ x: a.x, z: b.z })).toBe(true);
        expect(grid.walkable({ x: b.x, z: a.z })).toBe(true);
      }
    }
  });
  it('cannot escape the bounds or cross an impassable barrier', () => {
    const grid = new WalkGrid([{ x: 0, z: 0, width: 1, depth: 100 }]);
    expect(findPath(grid, { x: -3, z: 0 }, { x: 3, z: 0 })).toEqual([]);
    expect(findPath(grid, { x: 0, z: 0 }, { x: 1000, z: 0 })).toEqual([]);
    expect(grid.walkable({ x: -25, z: 0 })).toBe(false);
  });
  it('finds a nearby walkable cell for a blocked destination', () => {
    const grid = new WalkGrid([{ x: 0, z: 0, width: 2, depth: 2 }]);
    const path = findPath(grid, { x: -5, z: 0 }, { x: 0, z: 0 });
    expect(path.length).toBeGreaterThan(0);
    expect(grid.walkable(path.at(-1)!)).toBe(true);
  });
  it('still comes as close as it can to the middle of a wide rock or roof', () => {
    const grid = new WalkGrid([{ x: 0, z: 0, width: 11, depth: 11 }]);
    const path = findPath(grid, { x: -12, z: 0 }, { x: 0, z: 0 });
    expect(path.at(-1)).toEqual({ x: -6, z: 0 });
    // Ground further than the widened search from any open cell is still refused.
    expect(
      findPath(
        new WalkGrid([{ x: 0, z: 0, width: 40, depth: 40 }]),
        { x: -23, z: 0 },
        { x: 0, z: 0 },
      ),
    ).toEqual([]);
  });
  it('walks to the edge of the ground toward scenery just past it, as far as ten cells out', () => {
    const grid = new WalkGrid([], (p) => Math.abs(p.x) < 15 && Math.abs(p.z) < 15, -16, 16);
    expect(findPath(grid, { x: 0, z: 0 }, { x: 24, z: 12 }).at(-1)).toEqual({ x: 14, z: 12 });
    expect(findPath(grid, { x: 0, z: 0 }, { x: 26, z: 12 })).toEqual([]);
  });
  it('chooses the shortest approach among equally near sides of a blocked destination', () => {
    const grid = new WalkGrid([{ x: 0, z: 0, width: 2, depth: 2 }]);
    const from = { x: 5, z: 0 };
    const path = findPath(grid, from, { x: 0, z: 0 });
    expect(path.at(-1)).toEqual({ x: 2, z: 0 });
    expect(path).toHaveLength(4);
    expect(findPath(grid, { x: -5, z: 0 }, { x: 0, z: 0 }).at(-1)).toEqual({ x: -2, z: 0 });
  });
  it('uses the nearest reachable side when the closest cell is behind an impassable wall', () => {
    const grid = new WalkGrid([{ x: 0, z: 0, width: 1, depth: 100 }]);
    const path = findPath(grid, { x: 4, z: 0 }, { x: -0.4, z: 0 });
    expect(path.at(-1)).toEqual({ x: 1, z: 0 });
    expect(path.every((point) => point.x > 0 && grid.walkable(point))).toBe(true);
    // An explicitly walkable destination across the wall must still be rejected.
    expect(findPath(grid, { x: 4, z: 0 }, { x: -1, z: 0 })).toEqual([]);
  });
  it('keeps every authored interaction reachable from the arrival point', () => {
    const grid = new WalkGrid(obstacles, isLand);
    for (const target of interactables) {
      const approaches = [];
      for (let x = -2; x <= 2; x++)
        for (let z = -2; z <= 2; z++) {
          const p = { x: target.x + x, z: target.z + z };
          if (grid.walkable(p) && distance(p, target) < 2.25) approaches.push(p);
        }
      expect(
        approaches.some((p) => findPath(grid, { x: -1, z: -3 }, p).length > 0),
        target.id,
      ).toBe(true);
    }
    for (const building of buildings) expect(grid.walkable(building)).toBe(false);
    expect(grid.walkable({ x: 14, z: 0 })).toBe(false);
  });
});
