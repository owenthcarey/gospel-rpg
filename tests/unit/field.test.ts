import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { layoutObstacles, type Field } from '../../src/content/campaign/layouts';
import { explorationAssets } from '../../src/content/inventories';
import { roadLayouts } from '../../src/content/road/layouts';
import { roadPlaces } from '../../src/content/road/places';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { REST_LAYOUTS, supplyPosition } from '../../src/game/galilee/arrangement';
import { REST_SUPPLIES } from '../../src/game/galilee/types';
import { newGame, type Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import {
  CROP_HEIGHT,
  HEADLAND,
  ROW_GAP,
  ROW_STEP,
  fieldStands,
  inField,
  reapedTo,
  soilBand,
} from '../../src/scene/environment/field';
import { neighborhoodMap } from '../../src/ui/views/campaign';

const farm = roadLayouts['roadside-farm'];
const field = farm.fields![0]!;
/** Meters from `p` to the field's earth: nothing when `p` is on it. */
const off = (f: Field, p: Point) =>
  Math.hypot(
    Math.max(0, Math.abs(p.x - f.x) - f.width / 2),
    Math.max(0, Math.abs(p.z - f.z) - f.depth / 2),
  );

describe('A sown field stands in rows', () => {
  const plain: Field = { crop: 'wheat', x: 3, z: -2, width: 8, depth: 4 };

  it('keeps every length of row on its own earth, clear of the headland', () => {
    const stands = fieldStands(plain);
    expect(stands.length).toBeGreaterThan(40);
    for (const stand of stands) {
      // Half a length either side of its middle, and a little play in where it is set.
      expect(Math.abs(stand.x - plain.x)).toBeLessThanOrEqual(
        plain.width / 2 - HEADLAND - ROW_STEP / 2 + 0.05,
      );
      expect(Math.abs(stand.z - plain.z)).toBeLessThanOrEqual(plain.depth / 2 - HEADLAND + 0.05);
      expect(stand.stubble).toBe(false);
      expect(stand.height).toBeGreaterThanOrEqual(0.9);
      expect(stand.height).toBeLessThanOrEqual(1.14);
      expect(Math.abs(stand.turn)).toBeLessThanOrEqual(0.09);
      // The tallest of it still stands inside the box a right-click finds.
      expect(stand.height * 0.82).toBeLessThanOrEqual(CROP_HEIGHT);
    }
  });

  it('sows furrows a stride apart and never one length over another', () => {
    const stands = fieldStands(plain);
    const rows = new Map<number, number[]>();
    for (const stand of stands) {
      const row = Math.round((stand.z - plain.z) / ROW_GAP);
      rows.set(row, [...(rows.get(row) ?? []), stand.x]);
    }
    expect(rows.size).toBe(Math.floor((plain.depth - 2 * HEADLAND) / ROW_GAP) + 1);
    const starts = new Set<string>();
    for (const xs of rows.values()) {
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) {
        expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(ROW_STEP - 0.09);
        expect(xs[i]! - xs[i - 1]!).toBeLessThan(ROW_STEP + 0.09);
      }
      starts.add((xs[0]! - plain.x).toFixed(1));
    }
    // The rows do not all begin at one ruled line.
    expect(starts.size).toBeGreaterThan(2);
  });

  it('stands the same on every visit, and differently in another place', () => {
    expect(fieldStands(plain)).toEqual(fieldStands({ ...plain }));
    const moved = fieldStands({ ...plain, x: plain.x + 20 });
    expect(moved.map((s) => s.turn)).not.toEqual(fieldStands(plain).map((s) => s.turn));
  });

  it('leaves stubble, with gaps, where the reaping has been', () => {
    const half: Field = { ...plain, reaped: 3 };
    const cut = reapedTo(half);
    expect(cut).toBe(plain.x - plain.width / 2 + 3);
    const stands = fieldStands(half);
    const stubble = stands.filter((s) => s.stubble);
    const standing = stands.filter((s) => !s.stubble);
    expect(stubble.length).toBeGreaterThan(8);
    for (const stand of stubble) {
      expect(stand.x - ROW_STEP / 2).toBeLessThan(cut + 0.05);
      expect(stand.height).toBeLessThanOrEqual(0.3);
      expect(stand.height).toBeGreaterThanOrEqual(0.22);
    }
    // No standing length reaches back over the cut.
    for (const stand of standing) expect(stand.x - ROW_STEP / 2).toBeGreaterThanOrEqual(cut - 0.05);
    // Fewer lengths of stubble than the same ground would hold standing.
    const whole = fieldStands(plain).filter((s) => s.x - ROW_STEP / 2 < cut).length;
    expect(stubble.length).toBeLessThan(whole);
    // Reaped from end to end, nothing is left standing; reaped further than that is the same.
    expect(fieldStands({ ...plain, reaped: 8 }).every((s) => s.stubble)).toBe(true);
    expect(reapedTo({ ...plain, reaped: 30 })).toBe(plain.x + plain.width / 2);
  });

  it('lays its earth as one band the depth of the field', () => {
    const [from, to, width] = soilBand(plain);
    expect(from).toEqual({ x: -1, z: -2 });
    expect(to).toEqual({ x: 7, z: -2 });
    // Worn paths are painted 1.26 times as wide as asked.
    expect(width * 1.26).toBeCloseTo(plain.depth, 6);
  });

  it('knows its own ground', () => {
    expect(inField(plain, { x: 3, z: -2 })).toBe(true);
    expect(inField(plain, { x: 7.2, z: -2 })).toBe(false);
    expect(inField(plain, { x: 7.2, z: -2 }, 0.5)).toBe(true);
    expect(inField(plain, { x: 3, z: 0.2 })).toBe(false);
  });
});

describe('The farm keeps a wheat field by the road in', () => {
  it('loads the wheat and the sheaves with the farm, and names them', () => {
    const loaded = explorationAssets('roadside-farm');
    expect(loaded).toContain('wheat');
    expect(loaded).toContain('sheaf');
    expect(sceneryExamine('wheat')?.name).toBe('Wheat');
    expect(sceneryExamine('sheaf')?.name).toBe('Sheaves');
    // No other road region grows any.
    expect(explorationAssets('galilean-road')).not.toContain('wheat');
    expect(explorationAssets('nain-gate')).not.toContain('wheat');
  });

  it('lies on open ground, off every path', () => {
    for (const x of [-1, 0, 1])
      for (const z of [-1, 0, 1]) {
        const corner = { x: field.x + (x * field.width) / 2, z: field.z + (z * field.depth) / 2 };
        expect(farm.terrain(corner), JSON.stringify(corner)).toBe(true);
      }
    for (const [a, b, width] of farm.paths) {
      // Sample along the path: its painted edge stays more than half a meter off the earth.
      for (let t = 0; t <= 1; t += 0.05) {
        const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        expect(off(field, p) - width * 0.63, JSON.stringify(p)).toBeGreaterThan(0.5);
      }
    }
  });

  it('crowds nobody: no place, resting spot or animal has it underfoot', () => {
    for (const place of roadPlaces['roadside-farm'])
      expect(off(field, place), place.id).toBeGreaterThan(1.5);
    for (const site of ['shade', 'breeze'] as const) {
      expect(off(field, REST_LAYOUTS[site]), site).toBeGreaterThan(1.5);
      for (const supply of REST_SUPPLIES)
        for (const direction of [0, 1, 2, 3])
          expect(off(field, supplyPosition(site, supply, direction)), site).toBeGreaterThan(0.5);
    }
    for (const animal of regionWildlife('roadside-farm'))
      expect(off(field, animal) - animal.roam, animal.id).toBeGreaterThan(0.5);
  });

  it('has only its own sheaves standing on it, on the reaped end', () => {
    const sheaves = farm.decor.filter((d) => d.asset === 'sheaf');
    expect(sheaves.length).toBe(2);
    const cut = reapedTo(field);
    for (const sheaf of sheaves) {
      expect(inField(field, sheaf, -0.6)).toBe(true);
      expect(sheaf.x).toBeLessThan(cut - 0.6);
      // Each is a thing to walk round in the game's own grid.
      expect(sheaf.blocks).toBeDefined();
      expect(
        layoutObstacles({ ...newGame(), region: 'roadside-farm' }).some(
          (o) => o.x === sheaf.x && o.z === sheaf.z && o.width === sheaf.blocks!.width,
        ),
      ).toBe(true);
    }
    // Nothing that was there before stands on it.
    for (const obstacle of farm.obstacles)
      expect(
        off(field, obstacle) - Math.max(obstacle.width, obstacle.depth) / 2,
        JSON.stringify(obstacle),
      ).toBeGreaterThan(0);
    for (const decor of farm.decor)
      if (decor.asset !== 'sheaf') expect(inField(field, decor, 0.3), decor.asset).toBe(false);
    // Most of the field still stands.
    const stands = fieldStands(field);
    expect(stands.filter((s) => !s.stubble).length).toBeGreaterThan(
      stands.filter((s) => s.stubble).length * 2,
    );
  });

  it('shows on the map as a patch the colour of ripe grain, under the paths and markers', () => {
    const { state } = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8')),
    );
    expect(state.region).toBe('roadside-farm');
    for (const large of [false, true]) {
      const svg = neighborhoodMap(state, large)!;
      const patch = svg.match(/<rect class="map-field"[^>]+>/g)!;
      expect(patch).toHaveLength(1);
      // The farm's map is 192 units for 32 m: six to the meter, north at the top.
      expect(patch[0]).toContain(`x="${(field.x - field.width / 2 + 16) * 6}"`);
      expect(patch[0]).toContain(`y="${(16 - field.z - field.depth / 2) * 6}"`);
      expect(patch[0]).toContain(`width="${field.width * 6}"`);
      expect(patch[0]).toContain(`height="${field.depth * 6}"`);
      expect(svg.indexOf('map-field')).toBeLessThan(svg.indexOf('<path'));
    }
    // A region with no field draws none.
    const { state: road } = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8')),
    );
    expect(neighborhoodMap(road, false)).not.toContain('map-field');
  });
});
