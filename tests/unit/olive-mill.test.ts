import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROP_ASSETS } from '../../src/content/assets';
import { CHATTER } from '../../src/content/chatter';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { WALK_ROUTES, gateways, neighborhoodPlaces } from '../../src/content/campaign/places';
import { explorationAssets } from '../../src/content/inventories';
import { lifePlaces } from '../../src/content/life/places';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { modelVertices, placedVertex } from '../helpers/glb';

const lanes = campaignLayout('capernaum-lanes')!;
const mills = lanes.decor.filter((d) => d.asset === 'olive_mill');
const mill = mills[0]!;
const { state } = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v6-living-capernaum.json', 'utf8')),
);
const grid = new WalkGrid(
  layoutObstacles(state),
  lanes.terrain,
  lanes.bounds.min,
  lanes.bounds.max,
);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const off = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return far(p, { x: a.x + dx * t, z: a.z + dz * t });
};
/** The model that ships, and where each part of it stands once placed. */
const model = modelVertices('olive_mill');
const placed = model.map((v) => ({ ...placedVertex(mill, v), y: v.y }));
/** The yoke: the furthest of the mill from the basin's middle at the beam's height. */
const yoke = placed
  .filter((v) => v.y > 0.5)
  .reduce((a, b) => (far(a, mill) > far(b, mill) ? a : b));
/** The basalt: grey, neither warm like wood and wicker nor coloured like the fruit. */
const basalt = (v: (typeof model)[number]) =>
  Math.max(...v.color) < 0.6 && Math.max(...v.color) - Math.min(...v.color) < 0.03;
/** How far the basin reaches from its middle at the ground. */
const BASIN = Math.max(
  ...model.filter((v) => v.y < 0.05 && basalt(v)).map((v) => Math.hypot(v.x, v.z)),
);

describe('An olive mill in the lanes of Capernaum', () => {
  it('is one mill of black basalt with its beam, on open ground south of the lanes', () => {
    expect(state.region).toBe('capernaum-lanes');
    expect(mills).toHaveLength(1);
    expect(lanes.terrain(mill)).toBe(true);
    // The basin is a meter and more across, and the beam reaches well past its rim.
    expect(BASIN).toBeGreaterThan(0.8);
    expect(BASIN).toBeLessThan(1);
    expect(far(yoke, mill)).toBeGreaterThan(1.4);
    expect(Math.max(...model.map((v) => v.y))).toBeLessThan(1.3);
    // Most of it is the grey stone, and none of that is pale: it is basalt, not limestone.
    const stone = model.filter(basalt);
    expect(stone.length / model.length).toBeGreaterThan(0.4);
    for (const v of stone) expect(Math.max(...v.color)).toBeLessThan(0.6);
  });

  it('turns its beam toward the donkey that works it', () => {
    const donkey = regionWildlife('capernaum-lanes').find((c) => c.asset === 'donkey')!;
    expect(donkey.roam).toBe(0);
    // The part of the mill nearest the donkey is the end of the beam, where the yoke is,
    // and the donkey stands a step from it.
    const nearest = placed.reduce((a, b) => (far(a, donkey) < far(b, donkey) ? a : b));
    expect(nearest.y).toBeGreaterThan(0.5);
    expect(far(nearest, yoke)).toBeLessThan(0.35);
    expect(far(nearest, donkey)).toBeLessThan(2);
    expect(far(nearest, donkey)).toBeGreaterThan(1);
    // And it stands looking at the yoke, as a heading turns from +Z toward +X.
    const look = Math.atan2(yoke.x - donkey.x, yoke.z - donkey.z);
    expect(donkey.heading).toBeDefined();
    expect(
      Math.abs(Math.atan2(Math.sin(donkey.heading! - look), Math.cos(donkey.heading! - look))),
    ).toBeLessThan(0.25);
  });

  it('closes the ground under all of it, and only that', () => {
    const without = new WalkGrid(
      layoutObstacles(state).filter((o) => !(o.x === mill.x && o.z === mill.z)),
      lanes.terrain,
      lanes.bounds.min,
      lanes.bounds.max,
    );
    const closed: string[] = [];
    for (let x = -14; x <= 14; x++)
      for (let z = -14; z <= 14; z++)
        if (without.walkable({ x, z }) && !grid.walkable({ x, z })) closed.push(`${x},${z}`);
    expect(closed).toEqual([4, 5, 6].flatMap((x) => [-13, -12, -11].map((z) => `${x},${z}`)));
    // Every part of it, basin, basket and beam, stands over a closed cell.
    for (const v of placed)
      expect(grid.walkable({ x: Math.round(v.x), z: Math.round(v.z) }), JSON.stringify(v)).toBe(
        false,
      );
  });

  it('keeps clear of every lane, place, arrival, walk and animal, and is walked right round', () => {
    for (const [a, b, width] of lanes.paths ?? [])
      for (const v of placed)
        expect(off(v, a, b), JSON.stringify([a, b])).toBeGreaterThan(width / 2 + 0.8);
    const marks: Point[] = [
      ...neighborhoodPlaces['capernaum-lanes'].flatMap((p) => ('x' in p ? [p] : [])),
      ...(lifePlaces['capernaum-lanes'] ?? []).flatMap((p) => ('x' in p ? [p] : [])),
      ...gateways.filter((g) => g.to === 'capernaum-lanes').map((g) => g.arrival),
      ...gateways.filter((g) => g.from === 'capernaum-lanes'),
    ];
    expect(marks.length).toBeGreaterThan(6);
    for (const mark of marks) expect(far(mark, mill), JSON.stringify(mark)).toBeGreaterThan(3.5);
    // Amos's walks through the lanes pass well clear of it.
    for (const route of Object.values(WALK_ROUTES))
      for (const [a, b] of route.slice(1).map((p, i) => [route[i]!, p] as const))
        expect(off(mill, a, b)).toBeGreaterThan(BASIN + 1.5);
    for (const animal of regionWildlife('capernaum-lanes'))
      if (animal.asset !== 'donkey')
        expect(far(animal, mill) - (animal.roam ?? 0), animal.id).toBeGreaterThan(BASIN + 1);
    // From the road up from the shore, to each side of it.
    const start = { x: 0, z: -12 };
    for (const goal of [
      { x: 3, z: -12 },
      { x: 5, z: -14 },
      { x: 5, z: -10 },
      { x: 7, z: -12 },
    ]) {
      expect(grid.walkable(goal), JSON.stringify(goal)).toBe(true);
      expect(findPath(grid, start, goal).length, JSON.stringify(goal)).toBeGreaterThan(0);
    }
  });

  it('is in the catalog and the lanes load it, answers Examine, and is talked of in town', () => {
    expect(PROP_ASSETS).toContain('olive_mill');
    expect(explorationAssets('capernaum-lanes')).toContain('olive_mill');
    expect(explorationAssets('capernaum')).not.toContain('olive_mill');
    expect(sceneryExamine('olive_mill')).toEqual({
      name: 'Olive mill',
      text: 'A basalt millstone. It crushes the olives before they go to the press.',
    });
    expect(CHATTER.ezra).toContain('The mill will be turning all week.');
  });
});
