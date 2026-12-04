import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout, layoutObstacles, type Field } from '../../src/content/campaign/layouts';
import {
  HEADLAND,
  SOWING,
  fieldFootprints,
  fieldRows,
  fieldStands,
  fieldTarget,
  rowLines,
} from '../../src/content/fields';
import { galileePlaces } from '../../src/content/galilee/places';
import { explorationAssets } from '../../src/content/inventories';
import { roadLayouts } from '../../src/content/road/layouts';
import { roadPlaces, roadGateways } from '../../src/content/road/places';
import { COMPANY_PATHS } from '../../src/content/road/routes';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { smoothPath } from '../../src/game/navigation';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { GameState, Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { soilBeds } from '../../src/scene/environment/field';
import { neighborhoodMap } from '../../src/ui/views/campaign';

const road = roadLayouts['galilean-road'];
const vineyard = road.fields![0]!;
const sow = SOWING.vine;
const state: GameState = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8')),
).state;
const grid = new WalkGrid(layoutObstacles(state), road.terrain, road.bounds.min, road.bounds.max);
/** Meters from `p` to the nearest row of vines, measured to the row's own line. */
const offRows = (p: Point) =>
  Math.min(
    ...fieldRows(vineyard).map((row) =>
      Math.hypot(Math.max(0, row.from - p.x, p.x - row.to), p.z - row.z),
    ),
  );

describe('Vines stand in rows with an alley between', () => {
  it('sets one vine to a step, end to end, either way round, and none cut', () => {
    const stands = fieldStands(vineyard);
    expect(stands.length).toBeGreaterThanOrEqual(12);
    const rows = rowLines(vineyard);
    for (const [row, z] of rows.entries()) {
      const xs = stands.filter((s) => s.row === row).map((s) => s.x);
      expect(xs.length).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < xs.length; i++) {
        expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(sow.step - 0.07);
        expect(xs[i]! - xs[i - 1]!).toBeLessThan(sow.step + 0.07);
      }
      for (const stand of stands.filter((s) => s.row === row))
        expect(Math.abs(stand.z - z)).toBeLessThanOrEqual(sow.stray);
    }
    for (const stand of stands) {
      expect(stand.stubble).toBe(false);
      expect(Math.abs(stand.x - vineyard.x)).toBeLessThanOrEqual(
        vineyard.width / 2 - HEADLAND - sow.step / 2 + sow.stray,
      );
      expect(stand.height).toBeGreaterThanOrEqual(sow.stand[0]);
      expect(stand.height).toBeLessThanOrEqual(sow.stand[1]);
      // Along the row one way or the other, never across it.
      const off = Math.min(Math.abs(stand.turn), Math.abs(stand.turn - Math.PI));
      expect(off).toBeLessThanOrEqual(sow.turn);
    }
    expect(stands.some((s) => s.turn > 1)).toBe(true);
    expect(stands.some((s) => s.turn < 1)).toBe(true);
    expect(fieldStands(vineyard)).toEqual(stands);
  });

  it('closes the line each row stands on and nothing else', () => {
    const rows = fieldRows(vineyard);
    expect(rows.map((row) => row.z)).toEqual([-1, 1, 3]);
    const closed = fieldFootprints(road.fields);
    expect(closed).toHaveLength(3);
    for (const [i, row] of rows.entries()) {
      expect(closed[i]).toEqual({
        x: (row.from + row.to) / 2,
        z: row.z,
        width: row.to - row.from,
        depth: sow.blocks,
      });
      // The row begins and ends inside its field.
      expect(row.from).toBeGreaterThanOrEqual(vineyard.x - vineyard.width / 2 + HEADLAND - 0.05);
      expect(row.to).toBeLessThanOrEqual(vineyard.x + vineyard.width / 2 - HEADLAND + 0.05);
    }
    for (const closedRow of closed) expect(layoutObstacles(state)).toContainEqual(closedRow);
    // Wheat is waded through: a field of it closes nothing.
    expect(fieldFootprints(roadLayouts['roadside-farm'].fields)).toEqual([]);
    expect(fieldFootprints()).toEqual([]);
    // Without the vineyard every cell of it was open ground.
    const before = new WalkGrid(road.obstacles, road.terrain, road.bounds.min, road.bounds.max);
    for (let x = 9; x <= 13; x++)
      for (let z = -1; z <= 3; z++) {
        const cell = { x, z };
        expect(before.walkable(cell), JSON.stringify(cell)).toBe(true);
        // Now the rows are shut and the alleys between are not.
        const row = rows.find((r) => r.z === z);
        const shut = !!row && x > row.from - 0.42 && x < row.to + 0.42;
        expect(grid.walkable(cell), JSON.stringify(cell)).toBe(!shut);
      }
    expect(grid.walkable({ x: 11, z: -1 })).toBe(false);
    expect(grid.walkable({ x: 11, z: 0 })).toBe(true);
  });

  it('lets the traveler walk each alley to its end and back out', () => {
    const from = { x: 6, z: 0 };
    for (const z of [0, 2]) {
      const end = { x: 13, z };
      const path = smoothPath(grid, from, findPath(grid, from, end));
      expect(path.length, `alley ${z}`).toBeGreaterThan(0);
      expect(path.at(-1)).toEqual(end);
      // Every step of the way keeps the leaves at arm's length.
      let at: Point = from;
      for (const next of path) {
        for (let t = 0; t <= 1; t += 0.05) {
          const p = { x: at.x + (next.x - at.x) * t, z: at.z + (next.z - at.z) * t };
          expect(offRows(p), JSON.stringify(p)).toBeGreaterThan(0.45);
        }
        at = next;
      }
    }
    // A click on a vine brings the traveler to the alley beside it.
    const beside = grid.nearest({ x: 11, z: 1 })!;
    expect(Math.abs(beside.z - 1)).toBe(1);
    expect(beside.x).toBe(11);
  });

  it('stands clear of everything the road already had', () => {
    const near = (p: Point) => offRows(p);
    for (const place of [
      ...roadPlaces['galilean-road'],
      ...roadGateways.filter((g) => g.from === 'galilean-road'),
      ...galileePlaces['galilean-road'],
    ])
      expect(near(place), place.id).toBeGreaterThan(1.5);
    for (const route of Object.values(COMPANY_PATHS))
      for (const stop of route)
        if (stop.region === 'galilean-road') expect(near(stop), stop.name).toBeGreaterThan(2);
    for (const animal of regionWildlife('galilean-road'))
      expect(near(animal) - animal.roam, animal.id).toBeGreaterThan(0.8);
    // Older scenery and the walls: the retaining wall is close below the first row, as it
    // should be, and nothing is nearer than that.
    for (const obstacle of layoutObstacles(state).filter((o) => o.depth !== sow.blocks))
      expect(
        near(obstacle) - Math.min(obstacle.width, obstacle.depth) / 2,
        JSON.stringify(obstacle),
      ).toBeGreaterThan(0.6);
    for (const decor of road.decor) expect(near(decor), decor.asset).toBeGreaterThan(0.9);
    // No path is hoed up: each bed keeps well off the worn ways.
    for (const [a, b, width] of road.paths)
      for (let t = 0; t <= 1; t += 0.05) {
        const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        expect(near(p) - width * 0.63 - sow.bed! / 2, JSON.stringify(p)).toBeGreaterThan(0.5);
      }
  });

  it('hoes a bed under each row and leaves the alleys in grass', () => {
    const beds = soilBeds(vineyard);
    const rows = fieldRows(vineyard);
    expect(beds).toHaveLength(rows.length);
    for (const [i, [from, to, width]] of beds.entries()) {
      expect(from.z).toBe(rows[i]!.z);
      expect(to.z).toBe(rows[i]!.z);
      expect(from.x).toBeLessThan(rows[i]!.from);
      expect(to.x).toBeGreaterThan(rows[i]!.to);
      // Painted 1.26 times as wide as asked: the bed, and less than the way to the next row.
      expect(width * 1.26).toBeCloseTo(sow.bed!, 6);
      expect(width * 1.26).toBeLessThan(sow.gap - 0.6);
    }
    // A wheat field keeps its one band.
    expect(soilBeds(roadLayouts['roadside-farm'].fields![0]!)).toHaveLength(1);
  });

  it('loads with the road, is named, and is drawn on the map as rows', () => {
    expect(explorationAssets('galilean-road')).toContain('vine');
    expect(explorationAssets('roadside-farm')).not.toContain('vine');
    expect(explorationAssets('nain-gate')).not.toContain('vine');
    expect(sceneryExamine('vine')?.name).toBe('Vines');
    for (const large of [false, true]) {
      const svg = neighborhoodMap(state, large)!;
      const drawn = svg.match(/<rect class="map-row"[^>]+>/g)!;
      expect(drawn).toHaveLength(3);
      // 192 units for 32 m: six to the meter, north at the top.
      for (const [i, row] of fieldRows(vineyard).entries()) {
        expect(drawn[i]).toContain(`x="${(row.from + 16) * 6}"`);
        expect(drawn[i]).toContain(`width="${(row.to - row.from) * 6}"`);
        expect(drawn[i]).toContain(`y="${(16 - row.z - 0.4) * 6}"`);
      }
      expect(svg.indexOf('map-row')).toBeLessThan(svg.indexOf('<path'));
      expect(svg).not.toContain('map-field');
    }
  });

  it('is the only vineyard, and a field of any other shape still keeps whole rows', () => {
    for (const layout of Object.values(roadLayouts))
      for (const field of layout.fields ?? [])
        expect(campaignLayout('galilean-road') === layout || field.crop !== 'vine').toBe(true);
    const narrow: Field = { crop: 'vine', x: 0, z: 0, width: 1, depth: 1 };
    // Too short for a vine: nothing stands, nothing is closed, nothing is drawn.
    expect(fieldStands(narrow)).toEqual([]);
    expect(fieldFootprints([narrow])).toEqual([]);
    const strip: Field = { crop: 'vine', x: 0.4, z: 5, width: 4, depth: 1 };
    expect(rowLines(strip)).toEqual([5]);
    expect(fieldRows(strip)).toHaveLength(1);
  });

  it('is found by a right-click from its lowest ground to the top of its highest vine', () => {
    // The terrace slopes: a level box set at the middle left the tops of the northern row
    // outside it, and a right-click there found only the ground behind.
    const height = road.height!;
    const box = fieldTarget(vineyard, height)!;
    const stands = fieldStands(vineyard);
    const grounds = stands.map((stand) => height(stand));
    expect(Math.max(...grounds) - Math.min(...grounds)).toBeGreaterThan(0.3);
    for (const stand of stands) {
      const foot = height(stand);
      // The kit's vine is 1.05 m tall before it is stretched.
      const top = foot + 1.05 * stand.height;
      expect(box.y - box.height / 2, `${stand.x},${stand.z}`).toBeLessThanOrEqual(foot + 1e-6);
      expect(box.y + box.height / 2, `${stand.x},${stand.z}`).toBeGreaterThanOrEqual(top - 1e-6);
      expect(Math.abs(stand.x - box.x)).toBeLessThanOrEqual(box.width / 2 + sow.step / 2);
      expect(Math.abs(stand.z - box.z)).toBeLessThanOrEqual(box.depth / 2);
    }
    // No taller than that needs: it does not hang far over the alleys' walkers.
    expect(box.height).toBeLessThan(
      Math.max(...grounds) - Math.min(...grounds) + sow.height * sow.stand[1] + 0.25,
    );
    // On level ground it is the crop's own height, standing on the ground.
    const flat = fieldTarget({ crop: 'wheat', x: 3, z: -2, width: 8, depth: 4 }, () => 0.4)!;
    expect(flat.y - flat.height / 2).toBeCloseTo(0.4, 6);
    expect(flat.height).toBeCloseTo(SOWING.wheat.height * SOWING.wheat.stand[1], 6);
    // From the field's west edge, where reaping begins, to the east headland.
    expect(flat.width).toBeCloseTo(8 - HEADLAND, 6);
    // Reaped from end to end there is nothing standing to find.
    expect(
      fieldTarget({ crop: 'wheat', x: 3, z: -2, width: 8, depth: 4, reaped: 8 }, () => 0),
    ).toBeUndefined();
  });

  it('closes a line of cells under every row wherever the vineyard is laid', () => {
    // A thin wall midway between two lines of cells reaches neither. Laid half a meter
    // north, the rows would have closed nothing and been walked through.
    const closed = (field: Field) => {
      const walls = fieldFootprints([field]);
      const cells = new Set<string>();
      for (const wall of walls)
        for (let x = -16; x <= 16; x++)
          for (let z = -16; z <= 16; z++)
            if (
              Math.abs(x - wall.x) < wall.width / 2 + 0.42 &&
              Math.abs(z - wall.z) < wall.depth / 2 + 0.42
            )
              cells.add(`${x},${z}`);
      return cells;
    };
    const here = closed(vineyard);
    expect(here.size).toBeGreaterThanOrEqual(12);
    for (const shift of [0.25, 0.45, 0.5, 0.55, 0.75, 1]) {
      const moved = { ...vineyard, z: vineyard.z + shift };
      const cells = closed(moved);
      expect(cells.size, `${shift}`).toBe(here.size);
      // Each row's line of cells is the one nearest it, and one line only.
      const lines = new Set([...cells].map((key) => Number(key.split(',')[1])));
      expect([...lines].sort((a, b) => a - b)).toEqual(
        rowLines(moved)
          .map((z) => Math.round(z) + 0)
          .sort((a, b) => a - b),
      );
    }
    // Where it stands today nothing has moved.
    expect(fieldFootprints([vineyard]).map((wall) => wall.z)).toEqual(rowLines(vineyard));
  });
});
