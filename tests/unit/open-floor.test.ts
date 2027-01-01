import { expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { isLand, obstacles } from '../../src/content/region';
import { storedJarObstacles } from '../../src/game/harbor/arrangement';
import { passageObstacles } from '../../src/content/connection/presentation';
import { waterGrid } from '../../src/game/lake/navigation';
import { WalkGrid } from '../../src/game/pathfinding';
import type { GameState } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';

const ROOMS = [
  'bakehouse',
  'gathering-house',
  'capernaum-lanes',
  'galilean-road',
  'nain-gate',
  'roadside-farm',
  'reed-landing',
  'sheltered-cove',
] as const;

/** The patches of open ground in a grid, the largest first. */
function patches(grid: WalkGrid): string[][] {
  const left = new Map<string, { x: number; z: number }>();
  for (let x = grid.min; x <= grid.max; x++)
    for (let z = grid.min; z <= grid.max; z++)
      if (grid.walkable({ x, z })) left.set(grid.key({ x, z }), { x, z });
  const found: string[][] = [];
  for (const [key, cell] of left) {
    left.delete(key);
    const patch = [key],
      edge = [cell];
    while (edge.length)
      for (const next of grid.neighbors(edge.pop()!))
        if (left.delete(grid.key(next))) {
          patch.push(grid.key(next));
          edge.push(next);
        }
    found.push(patch);
  }
  return found.sort((a, b) => b.length - a.length);
}

// The bakehouse's floor behind its worktable was open and could not be got to: a click on it
// was refused, on floor in plain sight and wide enough to walk.
it('leaves no open ground cut off from the rest, in any place or saved journey', () => {
  const folder = 'tests/fixtures/saves';
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.json'))) {
    let state: GameState;
    try {
      state = parseSave(JSON.parse(readFileSync(`${folder}/${file}`, 'utf8'))).state;
    } catch {
      continue; // One of the saves kept to be refused.
    }
    for (const region of ROOMS) {
      const here = { ...state, region },
        layout = campaignLayout(region)!;
      const grid = new WalkGrid(
        layoutObstacles(here),
        layout.terrain,
        layout.bounds.min,
        layout.bounds.max,
      );
      expect(patches(grid).slice(1), `${region}, ${file}`).toEqual([]);
    }
    const shore = [...obstacles, ...storedJarObstacles(state), ...passageObstacles(state)];
    expect(patches(new WalkGrid(shore, isLand)).slice(1), `the shore, ${file}`).toEqual([]);
  }
  expect(patches(waterGrid()).slice(1), 'the lake').toEqual([]);
}, 60_000);
