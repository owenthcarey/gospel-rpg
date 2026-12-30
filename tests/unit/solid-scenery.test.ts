import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import {
  campaignLayout,
  decorFootprints,
  layoutObstacles,
} from '../../src/content/campaign/layouts';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { COMPANY_PATHS } from '../../src/content/road/routes';
import {
  BEACHED_BOAT,
  NET_RACK,
  activeInteractables,
  allInteractables,
  buildings,
  isLand,
  obstacles,
  props,
  trees,
} from '../../src/content/region';
import { approachPath } from '../../src/game/navigation';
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
  // Bedded in the tops of a room's walls, three metres up.
  'roof_edge',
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

  it('closes one cell under each corner tree, the rock, the jar and the stool, and the mill its nine', () => {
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
    // The steps stand along the side of the large house, two cells by five, some of them ground
    // the house itself closes, and the olive mill
    // with its beam and basket stands on three cells by three. The loom stands on two cells
    // against the house front.
    const mill = [4, 5, 6].flatMap((x) => [-13, -12, -11].map((z) => `${x},${z}`));
    const loom = ['2,10', '3,10'];
    const steps = [8, 9].flatMap((x) => [11, 12, 13, 14, 15].map((z) => `${x},${z}`));
    expect(closed('capernaum-lanes')).toEqual(
      ['13,11', '-13,-10', '13,-10', ...steps, ...mill, ...loom].sort(),
    );
    // Two sacks fill the wall beside the oven, so no nook is left shut in behind one.
    // The hand mill fills the corner by the door, four cells that lead nowhere.
    // The two low shelves close the wall behind what lies on them.
    expect(closed('bakehouse')).toEqual(
      [
        ...['-5,3', '-5,4', '-5,5', '-5,-4', '-5,-5', '-4,-4', '-4,-5'],
        ...['-5,-2', '-5,-3', '-6,-2', '-6,-3', '5,-3', '5,-4', '6,-3', '6,-4'],
      ].sort(),
    );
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

  /**
   * The scene sets these out itself (`actors/galilee.ts`), so no layout lists them: the traveler
   * walked through the farm's supply rack and the spring's standing stone, and stood in the
   * rack's end to talk with Leah.
   */
  it('lets the traveler stand inside no rack, basin or spring of the living road', () => {
    for (const [region, pieces] of [
      ['galilean-road', { source: [2, -7], north: [8, -5], south: [8, -9], rack: [4, -11] }],
      ['roadside-farm', { rack: [-3, 0], end: [-4, 0], otherEnd: [-2, 0] }],
    ] as const) {
      const grid = gridFor(journeys.get(region)!);
      for (const [name, [x, z]] of Object.entries(pieces))
        expect(grid.walkable({ x, z }), `${region} ${name}`).toBe(false);
    }
  });

  it('has Neri wait on open ground at every meeting of both his routes', () => {
    for (const meeting of Object.values(COMPANY_PATHS).flat())
      expect(gridFor(journeys.get(meeting.region)!).walkable(meeting), meeting.name).toBe(true);
  });

  it('still brings the traveler to every place that is open in every saved journey', () => {
    let places = 0;
    for (const file of readdirSync('tests/fixtures/saves').sort()) {
      let state: GameState;
      try {
        state = parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;
      } catch {
        continue;
      }
      const layout = campaignLayout(state.region);
      if (!layout && state.region !== 'capernaum') continue;
      const grid = layout ? gridFor(state) : new WalkGrid(obstacles, isLand);
      const from = grid.nearest(state.position)!;
      for (const place of activeInteractables(state)) {
        places++;
        const end = approachPath(grid, from, place).at(-1) ?? from;
        expect(
          Math.hypot(end.x - place.x, end.z - place.z),
          `${file} ${state.region} ${place.id}`,
        ).toBeLessThan(2.25);
      }
    }
    expect(places).toBeGreaterThan(400);
    // Several hundred routes: about four seconds alone, more beside the rest of the suite.
  }, 60_000);

  describe('in Capernaum, which keeps its own ground', () => {
    const grid = new WalkGrid(obstacles, isLand);
    const was = new WalkGrid(
      obstacles.filter((o) => o !== BEACHED_BOAT && !NET_RACK.includes(o)),
      isLand,
    );
    const start = { x: -1, z: -3 };

    it('lets the traveler stand inside nothing on land, the beached boat and both racks included', () => {
      const dressing = capernaumScenery.capernaum!.filter(
        (d) => ![...WALKED, 'stone_threshold', 'wall_footing'].includes(d.asset),
      );
      let checked = 0;
      for (const piece of [...props, ...trees, ...buildings, ...dressing]) {
        if (!isLand(piece)) continue;
        checked++;
        expect(grid.walkable(piece), `${piece.asset} ${piece.x},${piece.z}`).toBe(false);
      }
      // Two of the three boats ride in the water and are not land to stand on.
      expect(checked).toBeGreaterThan(25);
      expect(props.filter((p) => p.asset === 'boat' && isLand(p))).toHaveLength(1);
    });

    it('closes two cells amidships under the boat and three under the aslant rack', () => {
      const shut: string[] = [];
      for (let x = -24; x <= 24; x++)
        for (let z = -24; z <= 24; z++)
          if (was.walkable({ x, z }) && !grid.walkable({ x, z })) shut.push(`${x},${z}`);
      expect(shut.sort()).toEqual(['5,-8', '6,-5', '6,-9', '7,-5', '7,-9']);
    });

    it('still brings the traveler to the boat, the nets and John from beside them', () => {
      for (const id of ['boat-study', 'net-study', 'john', 'landing']) {
        const place = allInteractables.find((p) => p.id === id)!;
        const path = approachPath(grid, start, place);
        expect(path.length, id).toBeGreaterThan(0);
        const end = path.at(-1)!;
        expect(grid.walkable(end), id).toBe(true);
        expect(Math.hypot(end.x - place.x, end.z - place.z), id).toBeLessThan(2.25);
      }
    });

    it('shuts in no ground on the beach', () => {
      const then = reached(was, start);
      const now = reached(grid, start);
      let open = 0;
      for (let x = -24; x <= 24; x++)
        for (let z = -24; z <= 24; z++) {
          const cell = { x, z };
          if (!grid.walkable(cell) || !then.has(grid.key(cell))) continue;
          open++;
          expect(now.has(grid.key(cell)), `${x},${z}`).toBe(true);
        }
      expect(open).toBeGreaterThan(500);
    });
  });
});
