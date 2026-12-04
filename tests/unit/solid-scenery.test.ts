import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import {
  campaignLayout,
  decorFootprints,
  layoutObstacles,
} from '../../src/content/campaign/layouts';
import { WalkGrid, type Obstacle } from '../../src/game/pathfinding';
import type { GameState, Point } from '../../src/game/types';
import { makeSave, parseSave } from '../../src/persistence/schema';

/** One journey saved in each region that has a layout, as the fixtures hold them. */
const journeys = new Map<string, GameState>();
for (const file of readdirSync('tests/fixtures/saves').sort()) {
  let state: GameState;
  try {
    state = parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;
  } catch {
    continue;
  }
  if (campaignLayout(state.region) && !journeys.has(state.region))
    journeys.set(state.region, state);
}
const gridFor = (state: GameState) => {
  const layout = campaignLayout(state.region)!;
  return new WalkGrid(layoutObstacles(state), layout.terrain, layout.bounds.min, layout.bounds.max);
};
/** Scenery that is ground, a way through or overhead, and so is walked on or under. */
const WALKED = [
  'landing_pier',
  'landing_mat',
  'farm_shelter',
  'doorway',
  'town_gate',
  'roof_opening',
  'roof_panel',
  'door_awning',
];

describe('Scenery is solid', () => {
  it('has a journey to judge every region by', () => {
    expect([...journeys.keys()].sort()).toEqual([
      'bakehouse',
      'capernaum-lanes',
      'galilean-road',
      'galilee-water',
      'gathering-house',
      'nain-gate',
      'reed-landing',
      'roadside-farm',
      'sheltered-cove',
    ]);
  });

  it('lets the traveler stand inside no tree, rock, jar, sack, seat or stair', () => {
    for (const [region, state] of journeys) {
      const layout = campaignLayout(region)!;
      const grid = gridFor(state);
      for (const decor of layout.decor) {
        if (WALKED.includes(decor.asset)) continue;
        // Scenery past the edge of the region is never reached.
        if (!layout.terrain(decor)) continue;
        expect(grid.walkable(decor), `${region} ${decor.asset} ${decor.x},${decor.z}`).toBe(false);
      }
    }
  });

  it('closes one cell under each corner tree, the rock, the jar and the stool', () => {
    const closed = (region: string) => {
      const layout = campaignLayout(region)!;
      const cells: string[] = [];
      for (const o of decorFootprints(layout.decor))
        for (let x = layout.bounds.min; x <= layout.bounds.max; x++)
          for (let z = layout.bounds.min; z <= layout.bounds.max; z++)
            if (Math.abs(x - o.x) < o.width / 2 + 0.42 && Math.abs(z - o.z) < o.depth / 2 + 0.42)
              cells.push(`${x},${z}`);
      return cells.sort();
    };
    // The steps up the side of the large house are three cells long.
    expect(closed('capernaum-lanes')).toEqual(
      ['10,10', '10,11', '10,12', '13,11', '-13,-10', '13,-10'].sort(),
    );
    // Two sacks fill the wall beside the oven, so no nook is left shut in behind one.
    expect(closed('bakehouse')).toEqual(['-5,3', '-5,4', '-5,5']);
    // The lamp on its stand was closed already; the stool and the jar are new.
    expect(closed('gathering-house')).toEqual(['2,5', '2,6', '3,5', '3,6', '0,5', '-5,5'].sort());
  });

  /** The grid as it was before any piece with a footprint of its own closed ground. */
  const before = (state: GameState) => {
    const layout = campaignLayout(state.region)!;
    const own = decorFootprints(layout.decor);
    return new WalkGrid(
      layoutObstacles(state).filter((o) => !own.includes(o) && !own.some((d) => same(d, o))),
      layout.terrain,
      layout.bounds.min,
      layout.bounds.max,
    );
  };
  const same = (a: Obstacle, b: Obstacle) =>
    a.x === b.x && a.z === b.z && a.width === b.width && a.depth === b.depth;
  /** Every cell walked to from `start` by steps along the grid. */
  const reached = (grid: WalkGrid, start: Point) => {
    const seen = new Set([grid.key(start)]);
    const queue = [start];
    while (queue.length) {
      const at = queue.pop()!;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const next = { x: at.x + dx!, z: at.z + dz! };
        if (!grid.walkable(next) || seen.has(grid.key(next))) continue;
        seen.add(grid.key(next));
        queue.push(next);
      }
    }
    return seen;
  };

  it('still loads a journey saved on any cell such scenery closes, and stands it beside', () => {
    let covered = 0;
    for (const region of ['capernaum-lanes', 'bakehouse', 'gathering-house']) {
      const state = journeys.get(region)!;
      const layout = campaignLayout(region)!;
      const grid = gridFor(state);
      const was = before(state);
      for (let x = layout.bounds.min; x <= layout.bounds.max; x++)
        for (let z = layout.bounds.min; z <= layout.bounds.max; z++) {
          const position: Point = { x, z };
          if (grid.walkable(position) || !was.walkable(position)) continue;
          const save = JSON.parse(JSON.stringify(makeSave(state))) as {
            state: { position: Point };
          };
          save.state.position = position;
          expect(parseSave(save).state.position, `${region} ${x},${z}`).toEqual(position);
          const beside = grid.nearest(position)!;
          expect(grid.walkable(beside)).toBe(true);
          expect(Math.hypot(beside.x - x, beside.z - z)).toBeLessThan(2.5);
          covered++;
        }
    }
    expect(covered).toBeGreaterThanOrEqual(11);
  });

  it('shuts in no ground: every cell walked to before is walked to still, or is closed', () => {
    for (const [region, state] of journeys) {
      const layout = campaignLayout(region)!;
      const grid = gridFor(state);
      const was = before(state);
      const start = grid.nearest(state.position)!;
      expect(was.walkable(start), region).toBe(true);
      const then = reached(was, start);
      const now = reached(grid, start);
      let open = 0;
      for (let x = layout.bounds.min; x <= layout.bounds.max; x++)
        for (let z = layout.bounds.min; z <= layout.bounds.max; z++) {
          const cell = { x, z };
          if (!grid.walkable(cell) || !then.has(grid.key(cell))) continue;
          open++;
          expect(now.has(grid.key(cell)), `${region} ${x},${z}`).toBe(true);
        }
      expect(open, region).toBeGreaterThan(40);
    }
  });
});
