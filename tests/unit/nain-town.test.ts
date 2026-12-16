import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { decorFootprints, layoutObstacles } from '../../src/content/campaign/layouts';
import { explorationAssets } from '../../src/content/inventories';
import { roadLayouts } from '../../src/content/road/layouts';
import { roadGateways, roadPlaces } from '../../src/content/road/places';
import { COMPANY_PATHS } from '../../src/content/road/routes';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { smoothPath } from '../../src/game/navigation';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { GameState, Point } from '../../src/game/types';
import { NERI_DESTINATION } from '../../src/game/road/types';
import { parseSave } from '../../src/persistence/schema';
import { modelVertices } from '../helpers/glb';
import { neighborhoodMap } from '../../src/ui/views/campaign';

const nain = roadLayouts['nain-gate'];
const state: GameState = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v7-road-complete.json', 'utf8')),
).state;
const grid = new WalkGrid(layoutObstacles(state), nain.terrain, nain.bounds.min, nain.bounds.max);
/** Everything inside the gate that closes ground in the game alone. */
const town = decorFootprints(nain.decor).filter((o) => o.z > 0);
/** Meters from `p` to the nearest edge of a footprint: nothing when `p` is on it. */
const off = (o: { x: number; z: number; width: number; depth: number }, p: Point) =>
  Math.hypot(
    Math.max(0, Math.abs(p.x - o.x) - o.width / 2),
    Math.max(0, Math.abs(p.z - o.z) - o.depth / 2),
  );
/** Meters from `p` to the middle line of a worn path. */
const fromPath = ([a, b]: (typeof nain.paths)[number], p: Point) => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)),
  );
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
};
const houses = nain.obstacles.filter((o) => o.width === 5 && o.depth === 4);

describe('Inside its gate Nain is a town', () => {
  it('shades the two near doors, each awning hung on the front of its own house', () => {
    const awnings = nain.decor.filter((d) => d.asset === 'door_awning');
    expect(houses).toHaveLength(2);
    expect(awnings).toHaveLength(houses.length);
    for (const house of houses) {
      const awning = awnings.find((a) => a.x === house.x)!;
      expect(awning, JSON.stringify(house)).toBeDefined();
      // A hand's breadth proud of the wall the door is in, turned to face the street.
      expect(awning.z).toBeCloseTo(house.z - house.depth / 2 - 0.05, 6);
      expect(awning.rotation).toBe(Math.PI);
      // It hangs overhead and closes no ground.
      expect(awning.blocks).toBeUndefined();
    }
    expect(sceneryExamine('door_awning')?.name.length).toBeGreaterThan(3);
    expect(sceneryExamine('cypress')?.name.length).toBeGreaterThan(3);
    expect(explorationAssets('nain-gate')).toEqual(
      expect.arrayContaining(['door_awning', 'cypress', 'olive', 'low_wall']),
    );
  });

  it('wears a way to each near door and a lane along the far houses', () => {
    const reaches = (p: Point, slack = 0.3) =>
      nain.paths.some((path) => fromPath(path, p) < path[2] * 0.63 + slack);
    // The step before each near door is on worn ground that joins the cross street.
    for (const house of houses) {
      const step = { x: house.x, z: house.z - house.depth / 2 - 0.4 };
      expect(reaches(step, 0), JSON.stringify(step)).toBe(true);
      for (let z = step.z; z >= 3; z -= 0.5) expect(reaches({ x: house.x, z })).toBe(true);
    }
    // The street runs on from the gate to a lane that passes every far door.
    for (let z = -15; z <= 14; z += 0.5) expect(reaches({ x: 0, z }), `street ${z}`).toBe(true);
    const far = nain.decor.filter((d) => d.asset.startsWith('house') && d.z > 12);
    expect(far.length).toBe(4);
    // Built one at a time: not all alike, and none quite square to the lane, but all facing it.
    expect(new Set(far.map((d) => d.asset)).size).toBe(2);
    expect(new Set(far.map((d) => d.rotation)).size).toBe(4);
    for (const house of far) {
      expect(Math.abs(house.rotation! - Math.PI)).toBeLessThan(0.1);
      expect(reaches({ x: house.x, z: house.z - 2.4 }), `far house ${house.x}`).toBe(true);
    }
    // No worn way runs under a building.
    for (const path of nain.paths)
      for (let t = 0; t <= 1; t += 0.05) {
        const p = {
          x: path[0].x + (path[1].x - path[0].x) * t,
          z: path[0].z + (path[1].z - path[0].z) * t,
        };
        for (const house of houses) expect(off(house, p), JSON.stringify(p)).toBeGreaterThan(0);
      }
  });

  it('closes its courtyard on the east with a wall and an olive', () => {
    // The courtyard is where Neri rests, before the bench he sits on.
    const courtyard = NERI_DESTINATION;
    const wall = town.find((o) => o.depth === 3)!;
    expect(wall.x - courtyard.x).toBeGreaterThanOrEqual(2.5);
    expect(wall.x - courtyard.x).toBeLessThanOrEqual(4);
    expect(Math.abs(wall.z - courtyard.z)).toBeLessThan(1.5);
    // The wall is drawn where it blocks: one length, turned to run north and south.
    const drawn = nain.decor.find(
      (d) => d.asset === 'low_wall' && d.x === wall.x && d.z === wall.z,
    )!;
    expect(drawn.rotation).toBe(Math.PI / 2);
    expect(wall.width).toBeLessThan(1);
    const olive = nain.decor.find((d) => d.asset === 'olive' && d.blocks && d.x > courtyard.x)!;
    expect(Math.hypot(olive.x - courtyard.x, olive.z - courtyard.z)).toBeLessThan(4);
    // A second length runs it on south to the town wall, so it meets the wall at the corner
    // and does not stand loose in the grass: no gap a walker could take between them.
    const south = nain.decor.find(
      (d) => d.asset === 'low_wall' && d.x === wall.x && d.z < wall.z && d.z > 0,
    )!;
    expect(south.rotation).toBe(Math.PI / 2);
    const townWall = nain.obstacles.find((o) => o.x === wall.x && o.z < 0)!;
    // Each length of low wall is three long: this one reaches from the town wall to the first.
    expect(south.z - 1.5).toBeLessThan(townWall.z + townWall.depth / 2 + 0.2);
    expect(south.z + 1.5).toBeGreaterThanOrEqual(wall.z - wall.depth / 2);
    for (let z = 1; z <= 5; z++) expect(grid.walkable({ x: wall.x, z }), `${z}`).toBe(false);
  });

  it('names the courtyard in its open middle, not over Neri on his bench', () => {
    const place = roadPlaces['nain-gate'].find((p) => p.id === 'nain-courtyard')!;
    const wall = town.find((o) => o.depth === 3)!;
    const bench = nain.decor.find((d) => d.asset === 'bench' && d.z === NERI_DESTINATION.z + 1)!;
    // Out before the bench toward the wall, where the traveler can stand.
    expect(place.x).toBeGreaterThan(bench.x);
    expect(place.x).toBeLessThan(wall.x - wall.width / 2 - 0.6);
    expect(place.z).toBeLessThan(bench.z - 1.5);
    expect(grid.walkable(place)).toBe(true);
    // Far enough from where he sits that the name, raised over the place, clears his head.
    expect(Math.hypot(place.x - bench.x, place.z - bench.z)).toBeGreaterThan(2.4);
  });

  it('stands every tree, the wall and the well on grass, off the worn ways and clear of the buildings', () => {
    // Four trees, the courtyard wall in its two lengths, and the well by the street.
    expect(town).toHaveLength(7);
    for (const piece of town) {
      const at = `${piece.x},${piece.z}`;
      for (const path of nain.paths)
        expect(off(piece, nearestOn(path, piece)) - path[2] * 0.63, at).toBeGreaterThan(0.2);
      for (const obstacle of nain.obstacles)
        expect(
          Math.max(
            Math.abs(piece.x - obstacle.x) - (piece.width + obstacle.width) / 2,
            Math.abs(piece.z - obstacle.z) - (piece.depth + obstacle.depth) / 2,
          ),
          at,
        ).toBeGreaterThan(0.4);
      for (const house of nain.decor.filter((d) => d.asset === 'house'))
        expect(off({ ...house, width: 5, depth: 4 }, piece), at).toBeGreaterThan(1);
    }
    // A tree closes the one cell it stands on.
    for (const tree of nain.decor.filter(
      (d) => d.blocks && (d.asset === 'olive' || d.asset === 'cypress'),
    )) {
      expect(Number.isInteger(tree.x) && Number.isInteger(tree.z), tree.asset).toBe(true);
      expect(grid.walkable(tree)).toBe(false);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        expect(grid.walkable({ x: tree.x + dx!, z: tree.z + dz! }), tree.asset).toBe(true);
    }
  });

  it('crowds nobody: no place, meeting point or animal has a tree or the wall in its way', () => {
    const stops: (Point & { id: string })[] = [
      ...roadPlaces['nain-gate'],
      ...roadGateways.filter((g) => g.from === 'nain-gate'),
      ...roadGateways.filter((g) => g.to === 'nain-gate').map((g) => ({ id: g.id, ...g.arrival })),
    ];
    for (const route of Object.values(COMPANY_PATHS))
      for (const stop of route)
        if (stop.region === 'nain-gate') stops.push({ id: stop.name, x: stop.x, z: stop.z });
    for (const piece of town) {
      for (const stop of stops) expect(off(piece, stop), stop.id).toBeGreaterThan(1.5);
      for (const animal of regionWildlife('nain-gate'))
        expect(off(piece, animal) - animal.roam, animal.id).toBeGreaterThan(0.5);
    }
  });

  /**
   * Adina stood 2.1 m inside the gate's west tower, and from the north-facing view its 4 m of
   * stone hid all of her but her head.
   */
  it('keeps everyone the traveler meets in town out from behind the gate', () => {
    const vertices = modelVertices('town_gate');
    const gate = nain.decor.find((d) => d.asset === 'town_gate')!;
    const half = Math.max(...vertices.map((v) => Math.abs(v.x)));
    const back = gate.z + Math.max(...vertices.map((v) => v.z));
    const height = Math.max(...vertices.map((v) => v.y));
    for (const place of roadPlaces['nain-gate']) {
      // The view looks down about 45 degrees: stone hides the ground its own height behind it.
      const hidden = place.z > back && place.z - back < height && Math.abs(place.x - gate.x) < half;
      expect(hidden, place.id).toBe(false);
    }
  });

  it('leaves every place and every open cell inside the walls reachable from the gate', () => {
    const arrival = roadGateways.find((g) => g.to === 'nain-gate')!.arrival;
    for (const place of roadPlaces['nain-gate']) {
      const beside = grid.nearest(place)!;
      expect(Math.hypot(beside.x - place.x, beside.z - place.z), place.id).toBeLessThan(1.5);
      const path = smoothPath(grid, arrival, findPath(grid, arrival, beside));
      expect(path.at(-1), place.id).toEqual(beside);
    }
    let open = 0;
    for (let x = nain.bounds.min; x <= nain.bounds.max; x++)
      for (let z = 1; z <= nain.bounds.max; z++) {
        const cell = { x, z };
        if (!grid.walkable(cell)) continue;
        open++;
        expect(findPath(grid, arrival, cell).at(-1), JSON.stringify(cell)).toEqual(cell);
      }
    expect(open).toBeGreaterThan(200);
  });

  it('draws the new lanes on the map with the old', () => {
    const svg = neighborhoodMap(state, false)!;
    expect(svg.match(/<path/g)!.length).toBeGreaterThanOrEqual(nain.paths.length);
  });
});

function nearestOn([a, b]: (typeof nain.paths)[number], p: Point): Point {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)),
  );
  return { x: a.x + dx * t, z: a.z + dz * t };
}
