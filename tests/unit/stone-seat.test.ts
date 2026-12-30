import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { lakePlaces } from '../../src/content/lake/places';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { modelVertices, placedVertex } from '../helpers/glb';

const cove = campaignLayout('sheltered-cove')!;
const seats = cove.decor.filter((d) => d.asset === 'stone_seat');
const lookout = lakePlaces['sheltered-cove'].find((p) => p.id === 'cove-lookout')!;
const { state } = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v9-cove-berthed.json', 'utf8')),
);
const grid = new WalkGrid(layoutObstacles(state), cove.terrain, cove.bounds.min, cove.bounds.max);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const model = modelVertices('stone_seat');
const span = (axis: 'x' | 'y' | 'z') =>
  Math.max(...model.map((v) => v[axis])) - Math.min(...model.map((v) => v[axis]));

describe('A seat at the cove lookout', () => {
  it('stands where the path to the lookout runs out, beside the lookout and not on the path', () => {
    expect(seats).toHaveLength(1);
    const [seat] = seats;
    expect(cove.terrain(seat!)).toBe(true);
    // The lane east from the camp ends at the lookout, and the seat just past its end.
    const lane = cove.paths!.find(([a, b]) => a.z === b.z && Math.max(a.x, b.x) === 7)!;
    const end = { x: Math.max(lane[0].x, lane[1].x), z: lane[0].z };
    expect(seat!.x).toBeGreaterThan(end.x + lane[2] / 2);
    expect(far(seat!, end)).toBeLessThan(2.5);
    expect(far(seat!, lookout)).toBeLessThan(2.5);
    // Turned across the lane's end, so it faces out to the headland and the water.
    expect(Math.abs(Math.cos(seat!.rotation ?? 0))).toBeLessThan(0.2);
  });

  it('is a long low stone to sit on, set on two others', () => {
    // As long as a bench and a little over knee high, its turf barely above the ground.
    expect(span('x')).toBeGreaterThan(1.5);
    expect(span('x')).toBeLessThan(2.2);
    expect(span('z')).toBeLessThan(1.1);
    const top = Math.max(...model.map((v) => v.y));
    expect(top).toBeGreaterThan(0.4);
    expect(top).toBeLessThan(0.55);
    // Closed ground under both ends of it, as it is placed.
    const ends = [-1, 1].map((side) =>
      placedVertex(seats[0]!, { x: (side * span('x')) / 3, z: 0 }),
    );
    for (const end of ends)
      expect(
        grid.walkable({ x: Math.round(end.x), z: Math.round(end.z) }),
        JSON.stringify(end),
      ).toBe(false);
  });

  it('leaves the lookout, the other places and the animals free and reachable', () => {
    const arrival = { x: 0, z: -3 };
    for (const place of lakePlaces['sheltered-cove'])
      if ('x' in place) {
        const beside = grid.nearest(place)!;
        expect(far(beside, place), place.id).toBeLessThan(1.5);
        expect(findPath(grid, arrival, beside).at(-1), place.id).toEqual(beside);
      }
    expect(grid.walkable(lookout)).toBe(true);
    for (const animal of regionWildlife('sheltered-cove'))
      expect(far(animal, seats[0]!) - animal.roam, animal.id).toBeGreaterThan(1);
  });

  it('waits at the reed landing’s open shore too, with a way worn on to the bench', () => {
    const landing = campaignLayout('reed-landing')!;
    const [seat, ...more] = landing.decor.filter((d) => d.asset === 'stone_seat');
    expect(more).toHaveLength(0);
    const shore = lakePlaces['reed-landing'].find((p) => p.id === 'reed-shore')!;
    const arm = landing.paths!.find(([a, b]) => a.z === b.z && Math.max(a.x, b.x) === 6)!;
    expect(seat!.x).toBeGreaterThan(6 + arm[2] / 2);
    expect(far(seat!, { x: 6, z: arm[0].z })).toBeLessThan(2.5);
    expect(far(seat!, shore)).toBeLessThan(3.5);
    expect(Math.abs(Math.cos(seat!.rotation ?? 0))).toBeLessThan(0.2);
    // The path's top no longer stops in the grass: a way runs on from it to the bench.
    const bench = landing.decor.find((d) => d.asset === 'bench')!;
    const way = landing.paths!.find(([a]) => a.x === 0 && a.z === 5)!;
    expect(far(way[1], bench)).toBeLessThan(1.6);
  });

  it('answers Examine with a line of its own', () => {
    expect(sceneryExamine('stone_seat')).toEqual({
      name: 'Stone seat',
      text: 'A flat stone laid across two others. A good place to watch the water.',
    });
  });
});

/** Each lay on a turfed mound with a flat rim, which showed a black slit where the land fell away. */
describe('Standing stones and seats rise out of the ground', () => {
  it.each([
    ['split_rock', 0.95, 0.09],
    ['stone_seat', 0.7, 0.065],
  ] as const)('%s has its mound’s rim buried', (asset, far, deep) => {
    const turf = modelVertices(asset).filter(
      (v) => v.color[1] > v.color[0] * 1.15 && v.color[1] > v.color[2] * 1.5,
    );
    const rim = turf.filter((v) => Math.abs(v.x) > far);
    expect(rim.length).toBeGreaterThan(3);
    for (const v of rim) expect(v.y).toBeLessThan(-deep);
    // It still comes up round their feet.
    expect(Math.max(...turf.map((v) => v.y))).toBeGreaterThan(-0.02);
  });
});
