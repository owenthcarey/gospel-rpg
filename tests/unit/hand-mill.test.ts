import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROP_ASSETS } from '../../src/content/assets';
import { CHATTER } from '../../src/content/chatter';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { allNeighborhoodPlaces } from '../../src/content/campaign/places';
import { explorationAssets } from '../../src/content/inventories';
import { lifePlaces } from '../../src/content/life/places';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { modelVertices, placedVertex } from '../helpers/glb';

const bakehouse = campaignLayout('bakehouse')!;
const mills = bakehouse.decor.filter((d) => d.asset === 'hand_mill');
const mill = mills[0]!;
const { state } = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v6-interrupted-repair.json', 'utf8')),
);
const grid = new WalkGrid(
  layoutObstacles(state),
  bakehouse.terrain,
  bakehouse.bounds.min,
  bakehouse.bounds.max,
);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const model = modelVertices('hand_mill');
const placed = model.map((v) => ({ ...placedVertex(mill, v), y: v.y }));
/** The stones: grey, as the olive mill's basalt is. */
const stone = model.filter(
  (v) => Math.max(...v.color) < 0.6 && Math.max(...v.color) - Math.min(...v.color) < 0.03,
);

describe('A hand mill in Hannah’s bakehouse', () => {
  it('is a pair of basalt stones low on the floor, small beside a person', () => {
    expect(state.region).toBe('bakehouse');
    expect(mills).toHaveLength(1);
    expect(bakehouse.terrain(mill)).toBe(true);
    expect(stone.length).toBeGreaterThan(20);
    // Knee-high at the peg, the stones a stride across and the whole a meter at most.
    expect(Math.max(...model.map((v) => v.y))).toBeLessThan(0.45);
    expect(Math.max(...stone.map((v) => Math.hypot(v.x, v.z)))).toBeLessThan(0.3);
    expect(Math.max(...model.map((v) => Math.hypot(v.x, v.z)))).toBeLessThan(0.7);
  });

  it('fills the corner by the door, closing only cells that lead nowhere', () => {
    const own = new WalkGrid(
      layoutObstacles(state).filter((o) => !(o.x === mill.x && o.z === mill.z)),
      bakehouse.terrain,
      bakehouse.bounds.min,
      bakehouse.bounds.max,
    );
    const closed: string[] = [];
    for (let x = -7; x <= 7; x++)
      for (let z = -7; z <= 7; z++)
        if (own.walkable({ x, z }) && !grid.walkable({ x, z })) closed.push(`${x},${z}`);
    expect(closed.sort()).toEqual(['-4,-4', '-4,-5', '-5,-4', '-5,-5']);
    // Every part of it, stones, cloth and bowl, is over one of them.
    for (const v of placed)
      expect(grid.walkable({ x: Math.round(v.x), z: Math.round(v.z) }), JSON.stringify(v)).toBe(
        false,
      );
    // And every cell that could be walked to from the door before still can be.
    const door = { x: 0, z: -5 };
    let reached = 0;
    for (let x = -7; x <= 7; x++)
      for (let z = -7; z <= 7; z++)
        if (grid.walkable({ x, z }) && findPath(own, door, { x, z }).length) {
          expect(findPath(grid, door, { x, z }).length, `${x},${z}`).toBeGreaterThan(0);
          reached++;
        }
    expect(reached).toBeGreaterThan(50);
  });

  it('is clear of every place in the room and of the cat by the oven', () => {
    const marks: Point[] = [
      ...allNeighborhoodPlaces.flatMap((p) =>
        'region' in p && p.region === 'bakehouse' && 'x' in p ? [p] : [],
      ),
      ...(lifePlaces.bakehouse ?? []).flatMap((p) => ('x' in p ? [p] : [])),
      ...regionWildlife('bakehouse'),
    ];
    expect(marks.length).toBeGreaterThan(3);
    for (const mark of marks) expect(far(mark, mill), JSON.stringify(mark)).toBeGreaterThan(2.5);
  });

  it('is in the catalog and the bakehouse loads it, answers Examine, and Hannah speaks of it', () => {
    expect(PROP_ASSETS).toContain('hand_mill');
    expect(explorationAssets('bakehouse')).toContain('hand_mill');
    expect(sceneryExamine('hand_mill')).toEqual({
      name: 'Hand mill',
      text: 'Two basalt stones. Grain goes in the top; flour comes out the side.',
    });
    expect(CHATTER.hannah).toContain('The flour won’t grind itself.');
  });
});
