import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROP_ASSETS } from '../../src/content/assets';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { roadGateways, roadPlaces } from '../../src/content/road/places';
import { regionWildlife } from '../../src/content/wildlife';
import { WalkGrid } from '../../src/game/pathfinding';
import type { Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { WIND_SHAPES } from '../../src/scene/environment/matte';

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
/** How far a point is from a trodden way's middle line. */
const off = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return far(p, { x: a.x + dx * t, z: a.z + dz * t });
};
/** The model at its own size: the trunk at the ground and the crown at its widest. */
const TRUNK = 0.31;
const CROWN = 2.5;
const LOWEST_LEAF = 1.87;

describe.each([
  ['galilean-road', 'v7-road-investigation'],
  ['nain-gate', 'v7-road-complete'],
] as const)('A fig tree stands at %s', (region, save) => {
  const layout = campaignLayout(region)!;
  const figs = layout.decor.filter((d) => d.asset === 'fig_tree');
  const { state } = parseSave(
    JSON.parse(readFileSync(`tests/fixtures/saves/${save}.json`, 'utf8')),
  );
  const grid = new WalkGrid(
    layoutObstacles(state),
    layout.terrain,
    layout.bounds.min,
    layout.bounds.max,
  );

  it('is one tree, on a whole cell of open ground, and closes that cell alone', () => {
    expect(state.region).toBe(region);
    expect(figs).toHaveLength(1);
    const fig = figs[0]!;
    expect([fig.x, fig.z]).toEqual([Math.round(fig.x), Math.round(fig.z)]);
    expect(layout.terrain(fig)).toBe(true);
    expect(grid.walkable(fig)).toBe(false);
    for (const dx of [-1, 0, 1])
      for (const dz of [-1, 0, 1])
        if (dx || dz)
          expect(grid.walkable({ x: fig.x + dx, z: fig.z + dz }), `${dx},${dz}`).toBe(true);
  });

  it('grows on grass: its trunk is clear of every trodden way', () => {
    const fig = figs[0]!;
    for (const [a, b, width] of layout.paths ?? [])
      expect(off(fig, a, b), JSON.stringify([a, b])).toBeGreaterThan(
        width / 2 + TRUNK * (fig.scale ?? 1),
      );
  });

  it('is big enough to walk under, and wider than an olive beside it', () => {
    const fig = figs[0]!;
    const scale = fig.scale ?? 1;
    // The traveler is 1.8 m tall; nothing of the crown hangs lower.
    expect(LOWEST_LEAF * scale).toBeGreaterThan(1.9);
    for (const tree of layout.decor.filter((d) => d !== fig && /olive|cypress|house/.test(d.asset)))
      // Crowns may touch but a second trunk never stands under this one's leaves.
      expect(far(tree, fig), `${tree.asset} ${tree.x},${tree.z}`).toBeGreaterThan(CROWN * scale);
  });

  it('keeps clear of where people meet, arrive and are spoken to, and of an animal that never moves', () => {
    const fig = figs[0]!;
    const marks: Point[] = [
      ...roadPlaces[region].flatMap((p) => ('x' in p ? [{ x: p.x, z: p.z }] : [])),
      ...roadGateways.filter((gate) => gate.to === region).map((gate) => gate.arrival),
      ...regionWildlife(region).filter((c) => c.roam === 0),
    ];
    expect(marks.length).toBeGreaterThan(3);
    for (const mark of marks) expect(far(mark, fig), JSON.stringify(mark)).toBeGreaterThan(2);
  });
});

describe('The fig is a tree like the others', () => {
  it('is in the catalog, answers Examine, and moves in the wind above its fork only', () => {
    expect(PROP_ASSETS).toContain('fig_tree');
    expect(sceneryExamine('fig_tree')).toEqual({
      name: 'Fig tree',
      text: 'Broad leaves for shade, and the first figs of the year.',
    });
    const wind = WIND_SHAPES.fig_tree!;
    // The trunk forks at 1.14 m; below that nothing sways.
    expect(wind.start).toBeGreaterThan(1.14);
    expect(wind.amplitude).toBeLessThanOrEqual(WIND_SHAPES.olive!.amplitude);
  });

  it('fades as the other trees do when it stands between the camera and the traveler', () => {
    const world = readFileSync('src/scene/world.ts', 'utf8');
    expect(world).toMatch(/const foliage = \[[^\]]*'fig_tree'[^\]]*\]\.includes\(asset\)/);
  });
});
