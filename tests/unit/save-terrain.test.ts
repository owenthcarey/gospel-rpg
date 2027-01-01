import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  campaignLayout,
  decorFootprints,
  layoutObstacles,
} from '../../src/content/campaign/layouts';
import { fieldFootprints } from '../../src/content/fields';
import { lakeLayouts } from '../../src/content/lake/layouts';
import { roadLayouts } from '../../src/content/road/layouts';
import { WalkGrid } from '../../src/game/pathfinding';
import type { GameState, Point } from '../../src/game/types';
import { makeSave, parseSave } from '../../src/persistence/schema';

const fixture = (name: string): GameState =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;
/** The grid the game walks on, with everything that stands in the region today. */
function runtime(state: GameState): WalkGrid {
  const layout = campaignLayout(state.region)!;
  return new WalkGrid(layoutObstacles(state), layout.terrain, layout.bounds.min, layout.bounds.max);
}

/**
 * A road or lake save is refused unless its traveler stands on open, reachable ground, and
 * that is judged against each layout's own `obstacles`. Scenery added later must therefore
 * close ground through `Decor.blocks`, which only the running game reads: otherwise a
 * journey saved on the spot would be thrown away as damaged.
 */
describe('scenery added since saves existed', () => {
  it.each([
    ['v9-cove-berthed', 'campfire'],
    ['v8-living-galilee-complete', 'sheaf'],
    ['v7-road-complete', 'threshing_sledge'],
    ['v7-road-complete', 'grain_heap'],
    ['v7-road-complete', 'straw_heap'],
    ['v11-reed-rock-crossing-low', 'reed_bundle'],
    ['v7-road-investigation', 'fig_tree'],
    ['v7-road-complete', 'fig_tree'],
    ['v9-cove-berthed', 'fish_rack'],
    ['v9-cove-berthed', 'stone_seat'],
    ['v11-reed-rock-crossing-low', 'stone_seat'],
    ['v7-road-complete', 'well'],
  ] as const)('%s still loads from where a %s now stands', (name, asset) => {
    const state = fixture(name);
    const layout = campaignLayout(state.region)!;
    const pieces = layout.decor.filter((d) => d.asset === asset);
    expect(pieces.length).toBeGreaterThan(0);
    const grid = runtime(state);
    let covered = 0;
    for (const piece of pieces)
      for (const dx of [-1, 0, 1])
        for (const dz of [-1, 0, 1]) {
          const position: Point = { x: Math.round(piece.x) + dx, z: Math.round(piece.z) + dz };
          // Saved there before the piece existed: the journey is still accepted whole.
          const loaded = parseSave(makeSaveAt(state, position)).state;
          expect(loaded.position).toEqual(position);
          if (grid.walkable(position)) continue;
          covered++;
          // The game then stands the traveler on open ground a step away.
          const beside = grid.nearest(position)!;
          expect(grid.walkable(beside)).toBe(true);
          expect(Math.hypot(beside.x - position.x, beside.z - position.z)).toBeLessThan(2.5);
        }
    // The piece does close ground in the game itself.
    expect(covered).toBeGreaterThan(0);
  });

  it('still loads a save from every cell any such piece closes, in every road and lake region', () => {
    const saves = {
      'roadside-farm': 'v8-living-galilee-complete',
      'galilean-road': 'v7-road-investigation',
      'nain-gate': 'v7-road-complete',
      'sheltered-cove': 'v9-cove-berthed',
      'reed-landing': 'v11-reed-rock-crossing-low',
    } as const;
    let covered = 0;
    for (const [region, layout] of Object.entries({ ...roadLayouts, ...lakeLayouts })) {
      const pieces = decorFootprints(layout.decor);
      if (!pieces.length) continue;
      const state = fixture(saves[region as keyof typeof saves]);
      expect(state.region).toBe(region);
      const grid = runtime(state);
      for (const piece of pieces)
        for (let x = Math.floor(piece.x - piece.width); x <= piece.x + piece.width; x++)
          for (let z = Math.floor(piece.z - piece.depth); z <= piece.z + piece.depth; z++) {
            const position: Point = { x, z };
            const shut =
              Math.abs(x - piece.x) < piece.width / 2 + 0.42 &&
              Math.abs(z - piece.z) < piece.depth / 2 + 0.42;
            if (!shut) continue;
            // Past the edge of the ground nobody ever stood, so no save is there.
            if (!layout.terrain(position)) continue;
            expect(grid.walkable(position), `${region} ${x},${z}`).toBe(false);
            expect(parseSave(makeSaveAt(state, position)).state.position).toEqual(position);
            covered++;
            const beside = grid.nearest(position)!;
            expect(grid.walkable(beside)).toBe(true);
            expect(Math.hypot(beside.x - position.x, beside.z - position.z)).toBeLessThan(2.5);
          }
    }
    // The wall by the courtyard alone closes four.
    expect(covered).toBeGreaterThanOrEqual(14);
  });

  it('still loads a road save from every cell a row of vines now closes', () => {
    const state = fixture('v7-road-investigation');
    const grid = runtime(state);
    let covered = 0;
    for (const row of fieldFootprints(roadLayouts['galilean-road'].fields))
      for (let x = Math.ceil(row.x - row.width / 2); x <= row.x + row.width / 2; x++) {
        const position: Point = { x, z: row.z };
        if (!roadLayouts['galilean-road'].terrain(position)) continue;
        expect(parseSave(makeSaveAt(state, position)).state.position).toEqual(position);
        expect(grid.walkable(position)).toBe(false);
        covered++;
        // The game then stands the traveler in the alley beside the vine.
        const beside = grid.nearest(position)!;
        expect(grid.walkable(beside)).toBe(true);
        expect(Math.hypot(beside.x - position.x, beside.z - position.z)).toBeLessThan(1.5);
      }
    expect(covered).toBeGreaterThanOrEqual(12);
  });

  it('closes ground only through decor, never by adding to a layout that judges saves', () => {
    // The standing-place contract of every road and lake region, as it was before any of
    // this scenery. A change here refuses saves: give new scenery `blocks` instead.
    const contract = Object.fromEntries(
      Object.entries({ ...roadLayouts, ...lakeLayouts }).map(([region, layout]) => [
        region,
        createHash('sha256').update(JSON.stringify(layout.obstacles)).digest('hex').slice(0, 12),
      ]),
    );
    expect(contract).toMatchInlineSnapshot(`
      {
        "galilean-road": "324ce87462d5",
        "galilee-water": "3302a4425d26",
        "nain-gate": "f012962ba4d6",
        "reed-landing": "e8b1ffcd5132",
        "roadside-farm": "7944e4c1137a",
        "sheltered-cove": "7b7954416c6f",
      }
    `);
    // And what has been added is all decor with a footprint of its own.
    const added = Object.entries({ ...roadLayouts, ...lakeLayouts }).flatMap(([region, layout]) =>
      decorFootprints(layout.decor).map((o) => `${region} ${o.x},${o.z} ${o.width}x${o.depth}`),
    );
    expect(added).toEqual([
      'galilean-road -10.7,-9 1.5x0.5',
      'galilean-road -7.75,-9 1.5x0.5',
      'galilean-road -13,-11.5 0.5x3.2',
      'galilean-road -7,-12.125 0.5x3.25',
      'galilean-road -11.5,-14 3x0.5',
      'galilean-road -8.5,-14 3x0.5',
      'galilean-road -3,6 0.8x0.8',
      'roadside-farm -12.675,12 2.35x0.5',
      'roadside-farm -14.1,13.25 0.5x3',
      'roadside-farm -14.1,15.9 0.5x2.3',
      'roadside-farm -8.6,15.55 0.5x3',
      'roadside-farm -12.85,17.3 3x0.5',
      'roadside-farm -9.85,17.3 3x0.5',
      'roadside-farm -11.6,-9.9 0.9x0.9',
      'roadside-farm -10.7,-12.2 0.9x0.9',
      'roadside-farm 9.8,-7.9 1.4x0.4',
      'nain-gate 12,4.5 0.5x3',
      'nain-gate 12,1.6 0.5x2.3',
      'nain-gate 11,7 0.8x0.8',
      'nain-gate -12,5 0.8x0.8',
      'nain-gate -3,12 0.8x0.8',
      'nain-gate 4,12 0.8x0.8',
      'nain-gate 7,-9 1x1',
      'nain-gate 9,-8 1x1',
      'nain-gate 11,-10 1x1',
      'nain-gate -5,-7 0.8x0.8',
      'nain-gate -3.5,5.8 1.6x1.4',
      'reed-landing -11.5,0 1.4x0.3',
      'reed-landing -11.5,1 1.4x0.3',
      'reed-landing -11.5,2 1.4x0.3',
      'reed-landing -10,4 1.2x0.3',
      'reed-landing -10,-1 0.3x0.3',
      'reed-landing -12,10.5 0.8x0.8',
      'reed-landing 3.5,11.5 0.8x0.8',
      'reed-landing 11.5,-3.5 0.8x0.8',
      'reed-landing 7.8,2.3 0.7x1.7',
      'sheltered-cove -1.5,8.5 1.2x1.2',
      'sheltered-cove -5,-2 2x0.5',
      'sheltered-cove -3,-3 0.6x0.6',
      'sheltered-cove 8.8,4.4 0.7x1.7',
    ]);
  });
});

function makeSaveAt(state: GameState, position: Point) {
  // Written as a file would be, without passing the new position through today's checks first.
  const save = JSON.parse(JSON.stringify(makeSave(state))) as { state: { position: Point } };
  save.state.position = position;
  return save;
}
