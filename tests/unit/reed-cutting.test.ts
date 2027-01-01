import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  campaignLayout,
  decorFootprints,
  layoutObstacles,
} from '../../src/content/campaign/layouts';
import { EXPLORATION_REGIONS } from '../../src/game/campaign/types';
import { explorationAssets } from '../../src/content/inventories';
import { lakePlaces } from '../../src/content/lake/places';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';

const landing = campaignLayout('reed-landing')!;
const bundles = landing.decor.filter((d) => d.asset === 'reed_bundle');
const screen = landing.decor.filter((d) => d.asset === 'reed_screen');
const mat = landing.decor.filter((d) => d.asset === 'mat_rolled');
const corner = [...bundles, ...screen, ...mat];
const { state } = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v11-reed-rock-crossing-low.json', 'utf8')),
);
const grid = new WalkGrid(
  layoutObstacles(state),
  landing.terrain,
  landing.bounds.min,
  landing.bounds.max,
);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
/** The model is 1.91 m long, lying along its own x, and 0.52 m across. */
const LENGTH = 1.91;

describe('Reeds are cut and dried at the reed landing', () => {
  it('lays three bundles in a row, a stride apart and all much the same way round', () => {
    expect(state.region).toBe('reed-landing');
    expect(bundles).toHaveLength(3);
    const row = [...bundles].sort((a, b) => a.z - b.z);
    for (const [i, bundle] of row.entries()) {
      expect(bundle.x).toBe(row[0]!.x);
      if (i) {
        const gap = bundle.z - row[i - 1]!.z;
        // Clear of one another (each is half a meter across at this size) and still a row.
        expect(gap).toBeGreaterThan(0.52 * (bundle.scale ?? 1));
        expect(gap).toBeLessThan(1.5);
      }
      // Laid across the shore, a little askew, no two at the same angle.
      expect(Math.abs(bundle.rotation ?? 0)).toBeLessThan(0.3);
    }
    expect(new Set(row.map((b) => b.rotation)).size).toBe(3);
  });

  it('keeps them by the reeds of the west shore, on the ground and out of the water', () => {
    const banks = landing.decor.filter((d) => d.asset === 'reed_bank' && d.x < -12);
    expect(banks.length).toBeGreaterThanOrEqual(2);
    for (const piece of corner) {
      expect(landing.terrain(piece), piece.asset).toBe(true);
      expect(Math.min(...banks.map((bank) => far(bank, piece))), piece.asset).toBeLessThan(6.5);
      // Nothing reaches the edge of the ground, where the shore falls to the water.
      const reach = piece.asset === 'reed_bundle' ? (LENGTH * (piece.scale ?? 1)) / 2 + 0.2 : 1;
      expect(piece.x - reach, piece.asset).toBeGreaterThan(-13.5);
    }
    // The screen stands at the head of the row and the mat at its foot.
    expect(screen).toHaveLength(1);
    expect(mat).toHaveLength(1);
    expect(screen[0]!.z).toBeGreaterThan(Math.max(...bundles.map((b) => b.z)) + 1);
    expect(mat[0]!.z).toBeLessThan(Math.min(...bundles.map((b) => b.z)));
    // A rolled mat's own middle is its axis, so it is lifted to lie on the ground.
    expect(mat[0]!.y).toBeCloseTo(0.19);
  });

  it('is walked round: every piece closes the ground under it and no more than that', () => {
    const own = decorFootprints(corner);
    expect(own).toHaveLength(corner.length);
    const without = layoutObstacles(state).filter(
      (o) => !own.some((f) => f.x === o.x && f.z === o.z && f.width === o.width),
    );
    const before = new WalkGrid(without, landing.terrain, landing.bounds.min, landing.bounds.max);
    const closed: Point[] = [];
    for (let x = landing.bounds.min; x <= landing.bounds.max; x++)
      for (let z = landing.bounds.min; z <= landing.bounds.max; z++)
        if (before.walkable({ x, z }) && !grid.walkable({ x, z })) closed.push({ x, z });
    // Two cells under each bundle, three under the screen and one under the mat.
    expect(closed.map((p) => `${p.x},${p.z}`).sort()).toEqual(
      [
        '-12,0',
        '-11,0',
        '-12,1',
        '-11,1',
        '-12,2',
        '-11,2',
        '-11,4',
        '-10,4',
        '-9,4',
        '-10,-1',
      ].sort(),
    );
    for (const piece of corner)
      expect(grid.walkable({ x: Math.round(piece.x), z: Math.round(piece.z) }), piece.asset).toBe(
        false,
      );
    // One may walk between the row and the water, and between the row and the screen.
    for (const way of [
      { x: -13, z: 1 },
      { x: -11, z: 3 },
      { x: -10, z: 1 },
    ])
      expect(grid.walkable(way), `${way.x},${way.z}`).toBe(true);
  });

  it('leaves the path, the place to study and the goats their ground', () => {
    const place = lakePlaces['reed-landing'].find((p) => p.id === 'reed-shore')!;
    for (const piece of corner) {
      expect(far(piece, place), piece.asset).toBeGreaterThan(8);
      for (const [a, b, width] of landing.paths ?? []) {
        const length = far(a, b) || 1;
        const t = Math.max(
          0,
          Math.min(
            1,
            ((piece.x - a.x) * (b.x - a.x) + (piece.z - a.z) * (b.z - a.z)) / length ** 2,
          ),
        );
        const off = far(piece, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
        expect(off, piece.asset).toBeGreaterThan(width * 0.63 + 2);
      }
      for (const animal of regionWildlife('reed-landing').filter((c) => c.asset === 'goat'))
        expect(far(piece, animal), piece.asset).toBeGreaterThan(animal.roam + 2);
    }
    // And the traveler can still reach the place from the pier.
    const way = findPath(grid, { x: 0, z: -6 }, { x: Math.round(place.x), z: Math.round(place.z) });
    expect(way.length).toBeGreaterThan(0);
  });

  it('answers Examine, and is loaded nowhere else', () => {
    const line = sceneryExamine('reed_bundle')!;
    expect(line.name).toBe('Cut reeds');
    expect(line.text).toMatch(/^[A-Z].{8,70}[.]$/);
    expect(sceneryExamine('reed_bank')!.text).not.toBe(line.text);
    for (const region of EXPLORATION_REGIONS)
      expect(explorationAssets(region).includes('reed_bundle'), region).toBe(
        region === 'reed-landing',
      );
  });
});
