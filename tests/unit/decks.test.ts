import { describe, expect, it } from 'vitest';
import { groundHeight } from '../../src/content/campaign/layouts';
import { footHeight, onDeck } from '../../src/content/decks';
import { coastDistance, SHORE_WATER } from '../../src/content/lake/coast';
import { lakeLayouts, MOORED_Z } from '../../src/content/lake/layouts';
import { sceneryExaminations } from '../../src/content/scenery-examine';
import { JETTY, isLand } from '../../src/content/region';
import { LANDINGS } from '../../src/game/lake/navigation';
import { WalkGrid } from '../../src/game/pathfinding';
import { modelVertices } from '../helpers/glb';

const reach = (asset: string) => Math.max(...modelVertices(asset).map((v) => Math.abs(v.z)));

/**
 * The landings' jetty stood wholly ashore, its end half a metre short of the lake it is said to
 * reach out over, and the boat behind it lay with its stern on the sand.
 */
describe.each(['reed-landing', 'sheltered-cove'] as const)('the jetty at the %s', (region) => {
  const stage = lakeLayouts[region].decor.find((d) => d.asset === 'landing_pier')!;
  it('reaches out over the water, its foot still ashore', () => {
    expect(sceneryExaminations.landing_pier!.text).toContain('reaching out over the water');
    const end = (way: number) => ({ x: stage.x, z: stage.z + way * reach('landing_pier') });
    expect(coastDistance(region, end(-1))).toBeGreaterThan(0.5);
    expect(coastDistance(region, end(1))).toBeLessThan(-0.8);
    // Its outer boards stand clear of the lake, and its piles go down into the bed.
    expect(footHeight(region, { x: 0, z: stage.z - 0.9 })).toBeGreaterThan(SHORE_WATER + 0.1);
  });
  it('has the boat afloat at its end', () => {
    const stern = MOORED_Z + reach('boat');
    expect(coastDistance(region, { x: 0, z: stern })).toBeGreaterThan(0.5);
    const gap = stage.z - reach('landing_pier') - stern;
    expect(Math.abs(gap)).toBeLessThan(0.15);
  });
  it('can be walked out along', () => {
    const { obstacles, terrain, bounds } = lakeLayouts[region];
    const grid = new WalkGrid(obstacles, terrain, bounds.min, bounds.max);
    expect(grid.walkable({ x: 0, z: -9.4 })).toBe(true);
    expect(grid.walkable({ x: 1.4, z: -9.4 })).toBe(false);
    // The boat is boarded from there, and is in reach of whoever has just stepped ashore.
    const { board, land } = LANDINGS[region];
    expect(onDeck(region, board)).toBe(true);
    expect(Math.hypot(board.x - land.x, board.z - land.z)).toBeLessThan(2.8);
  });
});

/** On a jetty the traveler stood on the ground beneath it, in its boards to the ankles. */
describe('feet on a jetty', () => {
  it('stand on its boards', () => {
    const { z } = lakeLayouts['reed-landing'].decor.find((d) => d.asset === 'landing_pier')!;
    const top = groundHeight('reed-landing', { x: 0, z }) + 0.185;
    for (const at of [-0.9, 0, 0.9]) {
      expect(onDeck('reed-landing', { x: 0, z: z + at })).toBe(true);
      expect(footHeight('reed-landing', { x: 0, z: z + at })).toBeCloseTo(top, 9);
    }
    const planks = { x: 8.5, z: JETTY.z };
    expect(isLand(planks)).toBe(true);
    expect(footHeight('capernaum', planks)).toBeCloseTo(JETTY.top, 9);
  });
  it('step up to them rather than jump', () => {
    for (const [region, from, to] of [
      ['reed-landing', { x: 0, z: -5 }, { x: 0, z: -9 }],
      ['capernaum', { x: 6, z: JETTY.z }, { x: 9, z: JETTY.z }],
    ] as const) {
      let last = footHeight(region, from);
      expect(last).toBeCloseTo(groundHeight(region, from), 9);
      for (let t = 0; t <= 1; t += 0.01) {
        const p = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
        const height = footHeight(region, p);
        expect(Math.abs(height - last)).toBeLessThan(0.03);
        last = height;
      }
      expect(last).toBeGreaterThan(0.08);
    }
  });
  it('are on the ground anywhere else', () => {
    for (const p of [
      { x: 3, z: -7 },
      { x: 0, z: 0 },
    ]) {
      expect(onDeck('reed-landing', p)).toBe(false);
      expect(footHeight('reed-landing', p)).toBe(groundHeight('reed-landing', p));
    }
    expect(footHeight('bakehouse', { x: 0, z: 0 })).toBe(groundHeight('bakehouse', { x: 0, z: 0 }));
  });
});
