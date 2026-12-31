import { describe, expect, it } from 'vitest';
import {
  approachPath,
  clearLine,
  metOnTheWay,
  smoothPath,
  stepPath,
  slideStep,
  stepOut,
  walkEnd,
} from '../../src/game/navigation';
import { WalkGrid, distance, findPath } from '../../src/game/pathfinding';
it('consumes remaining travel time across cells without frame-dependent slowdown', () => {
  const path = [
    { x: 0, z: 0 },
    { x: 1, z: 0 },
    { x: 2, z: 0 },
  ];
  const oneFrame = stepPath({ x: 0, z: 0 }, path, 0.5);
  let manyFrames = { position: { x: 0, z: 0 }, path };
  for (let i = 0; i < 10; i++) manyFrames = stepPath(manyFrames.position, manyFrames.path, 0.05);
  expect(distance(oneFrame.position, manyFrames.position)).toBeLessThan(0.00001);
  expect(oneFrame.position.x).toBeCloseTo(1.625);
  expect(oneFrame.path).toEqual([{ x: 2, z: 0 }]);
  expect(path).toHaveLength(3);
});
it('stops at the final point without extending movement beyond the destination', () => {
  const result = stepPath({ x: 0, z: 0 }, [{ x: 0, z: 1 }], 4);
  expect(result.position).toEqual({ x: 0, z: 1 });
  expect(result.arrived).toBe(true);
  expect(result.path).toEqual([]);
  expect(stepPath(result.position, result.path, 1).moving).toBe(false);
});
it('approaches an obstacle from a reachable side', () => {
  const grid = new WalkGrid([{ x: 0, z: 0, width: 2, depth: 2 }]);
  const path = approachPath(grid, { x: -5, z: 0 }, { x: 0, z: 0 });
  expect(path.length).toBeGreaterThan(0);
  expect(distance(path.at(-1)!, { x: 0, z: 0 })).toBeLessThan(2.25);
  expect(path.at(-1)!.x).toBeLessThan(0);
  expect(approachPath(grid, { x: -5, z: 0 }, { x: 100, z: 100 })).toEqual([]);
});
it('stands beside low stonework rather than in it, unless there is nowhere else', () => {
  const grid = new WalkGrid();
  const from = { x: -5, z: 0 },
    target = { x: 0, z: 0 };
  // Everything west of the target is a walkable channel: the nearest place is in it.
  const channel = (p: { x: number; z: number }) => p.x < 1;
  expect(channel(approachPath(grid, from, target).at(-1)!)).toBe(true);
  const beside = approachPath(grid, from, target, undefined, channel).at(-1)!;
  expect(channel(beside)).toBe(false);
  expect(distance(beside, target)).toBeLessThan(2.25);
  // With nothing else in reach, the channel is still a place to stand.
  expect(approachPath(grid, from, target, undefined, () => true).length).toBeGreaterThan(0);
});

it('steps out of someone walked into, to a place a pace off, and only then', () => {
  const grid = new WalkGrid();
  const who = { x: 0, z: 0 };
  for (const from of [who, { x: 0.3, z: -0.2 }, { x: 0, z: 0.7 }]) {
    const end = stepOut(grid, from, who).at(-1)!;
    expect(distance(end, who)).toBeGreaterThanOrEqual(1);
    expect(distance(end, who)).toBeLessThan(1.5);
  }
  // Beside them already, nobody moves; nor where there is no place to step to.
  expect(stepOut(grid, { x: 1, z: 0 }, who)).toEqual([]);
  expect(stepOut(grid, { x: 9, z: 0 }, who)).toEqual([]);
  const shut = new WalkGrid([], (p) => p.x === 0 && p.z === 0);
  expect(stepOut(shut, who, who)).toEqual([]);
});

describe('RFC-011 smoothed routes', () => {
  it('pulls open routes straight, keeps the destination and never crosses blocked cells', () => {
    const grid = new WalkGrid([{ x: 0, z: 0, width: 3, depth: 3 }], () => true, -10, 10);
    const from = { x: -6, z: -1 };
    const raw = findPath(grid, from, { x: 6, z: 1 });
    const smooth = smoothPath(grid, from, raw);
    expect(smooth.length).toBeLessThan(raw.length);
    expect(smooth.at(-1)).toEqual(raw.at(-1));
    let at = from;
    for (const p of smooth) {
      expect(clearLine(grid, at, p)).toBe(true);
      at = p;
    }
    // Every sampled point of the smoothed walk stays on walkable ground.
    at = from;
    for (const p of smooth) {
      for (let t = 0; t <= 1; t += 0.05)
        expect(grid.walkable({ x: at.x + (p.x - at.x) * t, z: at.z + (p.z - at.z) * t })).toBe(
          true,
        );
      at = p;
    }
  });
  it('refuses diagonal lines that would slip between two blocked corners', () => {
    const grid = new WalkGrid(
      [
        { x: 1, z: 0, width: 0.1, depth: 0.1 },
        { x: 0, z: 1, width: 0.1, depth: 0.1 },
      ],
      () => true,
      -5,
      5,
    );
    expect(clearLine(grid, { x: 0, z: 0 }, { x: 1, z: 1 })).toBe(false);
  });
  it('leaves single-step and empty routes unchanged', () => {
    const grid = new WalkGrid([], () => true, -5, 5);
    expect(smoothPath(grid, { x: 0, z: 0 }, [])).toEqual([]);
    expect(smoothPath(grid, { x: 0, z: 0 }, [{ x: 1, z: 0 }])).toEqual([{ x: 1, z: 0 }]);
  });
});

describe('manual movement beside scenery', () => {
  it('continues along either wall instead of stopping a diagonal input', () => {
    const eastWall = new WalkGrid([{ x: 1, z: 0, width: 0.1, depth: 5 }]);
    expect(slideStep(eastWall, { x: 0.4, z: 0 }, { x: 0.2, z: 0.2 })).toEqual({ x: 0.4, z: 0.2 });
    const northWall = new WalkGrid([{ x: 0, z: 1, width: 5, depth: 0.1 }]);
    expect(slideStep(northWall, { x: 0, z: 0.4 }, { x: 0.2, z: 0.2 })).toEqual({ x: 0.2, z: 0.4 });
  });
  it('cannot squeeze through a blocked corner or tunnel through a wall', () => {
    const corner = new WalkGrid([
      { x: 1, z: 0, width: 0.1, depth: 0.1 },
      { x: 0, z: 1, width: 0.1, depth: 0.1 },
    ]);
    const from = { x: 0.4, z: 0.4 };
    expect(slideStep(corner, from, { x: 0.2, z: 0.2 })).toEqual(from);
    expect(slideStep(corner, { x: 0, z: 0 }, { x: 2, z: 0 })).toEqual({ x: 0, z: 0 });
  });
});

describe('the end of a walk to someone', () => {
  const amos = (x: number) => ({ x, z: 0, kind: 'person' });
  const at = { x: 0, z: 0 };
  it('meets whoever is within reach, though they have moved', () => {
    expect(walkEnd(at, amos(2.2), { x: 2.2, z: 0 })).toBe('met');
    expect(walkEnd(at, amos(2.3), { x: 1.2, z: 0 })).toBe('met');
  });
  it('follows whoever stepped out of reach, by however little', () => {
    // A walk stops up to 2.25m short of them: 20 to 50cm on, they were neither met nor followed.
    for (const step of [0.2, 0.35, 0.5, 0.8, 3])
      expect(walkEnd(at, amos(2.24 + step), { x: 2.24, z: 0 }), `${step}m`).toBe('follow');
  });
  it('hears a greeting from further off, and follows whoever has paced beyond it', () => {
    expect(walkEnd(at, amos(3), { x: 1.6, z: 0 }, 3.1)).toBe('met');
    expect(walkEnd(at, amos(3.2), { x: 1.6, z: 0 }, 3.1)).toBe('follow');
  });
  it('is over beside someone out of reach who has not moved, and at a place', () => {
    expect(walkEnd(at, amos(2.6), { x: 2.6, z: 0 })).toBe('over');
    expect(walkEnd(at, amos(2.6))).toBe('over');
    expect(walkEnd(at, { x: 3, z: 0, kind: 'place' }, { x: 2.4, z: 0 })).toBe('over');
  });
});

describe('someone met on the way to them', () => {
  const open = new WalkGrid([]),
    at = { x: 0, z: 0 };
  it('is whoever has come up to the traveler, wherever the walk was aimed', () => {
    expect(metOnTheWay(open, at, { x: 1.5, z: 0 }, { x: 6, z: 0 })).toBe(true);
    expect(metOnTheWay(open, at, { x: 1.7, z: 0 }, { x: 6, z: 0 })).toBe(false);
  });
  it('is nobody who has stood where they were, nor anyone beyond a wall', () => {
    expect(metOnTheWay(open, at, { x: 1.5, z: 0 }, { x: 1.5, z: 0 })).toBe(false);
    expect(metOnTheWay(open, at, { x: 1.5, z: 0 })).toBe(false);
    const wall = new WalkGrid([{ x: 1, z: 0, width: 0.5, depth: 6 }]);
    expect(metOnTheWay(wall, at, { x: 2, z: 0 }, { x: 6, z: 0 })).toBe(false);
    expect(metOnTheWay(wall, at, { x: 1.55, z: 0 }, { x: 6, z: 0 })).toBe(false);
  });
});
