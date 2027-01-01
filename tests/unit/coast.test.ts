import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { boxDistance, crossingBankHeight, smoothUnion } from '../../src/scene/presentation/ground';
import {
  CROSSING_BANKS,
  FAR_SHORES,
  FLOOR_REACH,
  LAKE_BEACH,
  ROAD_LAKE,
  SHORE_FALL,
  SHORE_SHELF,
  SHORE_WATER,
  coastDistance,
  shoreFloor,
} from '../../src/content/lake/coast';
import { groundHeight } from '../../src/content/campaign/layouts';
import { regionRim } from '../../src/scene/environment/horizon';
import { OPEN_WATER } from '../../src/content/lake/hulls';
import type { Point } from '../../src/game/types';

const landing = { x: 0, z: 3, halfX: 14, halfZ: 11 };
const beyond = { x: 0, z: 513, halfX: 1000, halfZ: 500 };

/**
 * The landing shores' lake met the land in a hard right angle where the landing's ground joins
 * the far shore, and the lake bed stepped along the coast on a half-metre lattice. Water and bed
 * now share one rounded distance to land.
 */
describe('The landing shores have one rounded coast', () => {
  it('is exact away from the bay and rounds its corner', () => {
    // Out on the lake, both land boxes far apart: the plain distance.
    expect(smoothUnion(boxDistance({ x: 0, z: -20 }, landing), 33, 4)).toBeCloseTo(12, 5);
    // In the bay's corner the hard union is a sharp crease 1 m from both sides; the blend
    // pulls the land out towards it, so the lake no longer runs into a right angle.
    const corner = { x: 15, z: 12 };
    const hard = Math.min(boxDistance(corner, landing), boxDistance(corner, beyond));
    expect(hard).toBeCloseTo(1, 5);
    expect(smoothUnion(boxDistance(corner, landing), boxDistance(corner, beyond), 4)).toBeLessThan(
      0.5,
    );
    expect(smoothUnion(1, 2, 0)).toBe(1);
  });

  it('is the same coast in the water and under it', () => {
    const world = readFileSync('src/scene/world.ts', 'utf8');
    expect(world).toMatch(/blend: afloat \? 0 : SHORE_BLEND/);
    // The lake bed, the crossing's banks and the maps all read the one coast.
    expect(readFileSync('src/content/lake/layouts.ts', 'utf8')).toContain(
      "height: (p) => shoreFloor('reed-landing', p)",
    );
    expect(world).toContain("coastDistance('galilee-water', p)");
    expect(readFileSync('src/content/lake/coast.ts', 'utf8')).toMatch(
      /smoothUnion\(landing!, beyond!, SHORE_BLEND\)/,
    );
    expect(readFileSync('src/scene/presentation/water.ts', 'utf8')).toMatch(/uniform float blend;/);
  });

  /**
   * The landing's floor stood level to the coast and dropped within a cell beyond it, so the
   * waterline crossed each 1 m cell at that kink and stepped along the grid in square teeth.
   */
  it('falls evenly to the water exactly at the coast, wider than a cell is across', () => {
    expect(SHORE_FALL).toBeGreaterThan(Math.SQRT2);
    expect(SHORE_SHELF).toBeGreaterThan(1.2 * Math.SQRT2);
    for (const region of ['reed-landing', 'sheltered-cove'])
      for (let x = -20; x <= 20; x += 0.37)
        for (let z = -16; z <= 20; z += 0.41) {
          const p = { x, z },
            out = coastDistance(region, p)!,
            y = shoreFloor(region, p);
          expect(groundHeight(region, p)).toBe(y);
          if (out <= -SHORE_FALL) expect(y).toBe(0);
          else if (out <= 0)
            // One even slope from level land to the water's level at the coast.
            expect(y).toBeCloseTo(SHORE_WATER * (1 + out / SHORE_FALL), 9);
          else expect(y).toBeLessThan(SHORE_WATER);
        }
    // Above the water on land, below it in the lake.
    expect(shoreFloor('reed-landing', { x: 0, z: 0 })).toBe(0);
    expect(shoreFloor('reed-landing', { x: 0, z: -14 })).toBeLessThan(SHORE_WATER - 0.4);
  });

  /**
   * The floor ended 50 m out, and the lake took wedges out of the coarse hills past it. The
   * road's lake had no beach, and its ground met it by a contour of its own.
   */
  it('carries each beach on from the floor’s own edge to the far hills', () => {
    for (const region of ['reed-landing', 'sheltered-cove', 'galilean-road']) {
      const rim = regionRim(region);
      for (const { x, z, width, depth } of FAR_SHORES[region]!) {
        // Its cells fall on the metre, as the floor's do, from the floor's very edge.
        for (const side of [x - width / 2, x + width / 2, z - depth / 2, z + depth / 2])
          expect(Number.isInteger(side)).toBe(true);
        const long = width > depth;
        expect(long ? Math.abs(x) - width / 2 : Math.abs(z) - depth / 2).toBe(FLOOR_REACH);
        for (let along = 0.5; along < Math.max(width, depth); along++) {
          const p = (across: number) =>
            long
              ? { x: x - width / 2 + along, z: z - depth / 2 + across }
              : { x: x - width / 2 + across, z: z - depth / 2 + along };
          // Behind the far hills nothing of it is seen.
          if (Math.hypot(p(0).x - rim.x, p(0).z - rim.z) > rim.radius) continue;
          // All of the sand lies within it, and the water's edge.
          const [near, far] = [p(0), p(Math.min(width, depth))].map((end) =>
            coastDistance(region, end)!,
          );
          expect(Math.min(near!, far!), `${region} ${along}`).toBeLessThan(-LAKE_BEACH);
          expect(Math.max(near!, far!), `${region} ${along}`).toBeGreaterThan(0.5);
        }
      }
    }
  });

  /**
   * The crossing's islet rose to level ground within half a metre of its coast, so the 1.2 m
   * cells its waterline crossed held that turn and its outline stepped along the grid.
   */
  it('raises the crossing banks evenly over more than a cell’s diagonal', () => {
    const cell = 1.2 * Math.SQRT2;
    let near = 0;
    // The islet and both inner shores, up to where the land behind begins to climb.
    for (let x = -26; x <= 26; x += 0.1)
      for (let z = -40; z <= 40; z += 0.1) {
        const inland = -coastDistance('galilee-water', { x, z })!;
        if (Math.abs(inland) > cell) continue;
        // One slope from the water's own level at the coast, with no turn within a cell of it.
        const height = crossingBankHeight({ x, z }) + 0.04;
        if (inland > 0) expect(height / inland, `${x},${z}`).toBeCloseTo(0.1 / 1.8, 5);
        else expect(height, `${x},${z}`).toBeLessThanOrEqual(0);
        near++;
      }
    expect(near).toBeGreaterThan(10_000);
    const world = readFileSync('src/scene/world.ts', 'utf8');
    expect(world).toMatch(/y: afloat \? OPEN_WATER : SHORE_WATER/);
  });

  /**
   * The lake bed turned down at the coast itself, four times as steep as the land, so the edges
   * of the floor's cells met the water up to half a metre inland of the coast, each by its own
   * amount: the shallows at the reed landing ended in saw teeth along the grid.
   */
  it('meets the water along the coast itself, cell by cell', () => {
    const shores = [
      ...(['reed-landing', 'sheltered-cove', 'galilean-road'] as const).flatMap((region) =>
        // The regional floor, and what carries its beach on to the hills: cells a metre across.
        [
          { x: 0, z: 0, width: 2 * FLOOR_REACH, depth: 2 * FLOOR_REACH },
          ...FAR_SHORES[region]!,
        ].map((floor) => ({
          region: region as string,
          level: region === 'galilean-road' ? ROAD_LAKE.level : SHORE_WATER,
          height: (p: Point) => groundHeight(region, p),
          floor: { ...floor, across: floor.width, along: floor.depth },
        })),
      ),
      ...CROSSING_BANKS.map(({ cells, ...floor }) => ({
        region: 'galilee-water',
        level: OPEN_WATER,
        height: crossingBankHeight,
        floor: { ...floor, across: cells, along: cells },
      })),
    ];
    for (const { region, level, height, floor } of shores) {
      let met = 0;
      const check = (a: Point, b: Point) => {
        const from = height(a) - level,
          to = height(b) - level;
        if (from * to >= 0) return;
        const t = from / (from - to);
        const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        expect(Math.abs(coastDistance(region, p)!), `${region} ${p.x},${p.z}`).toBeLessThan(0.25);
        met++;
      };
      const at = (i: number, j: number) => ({
        x: floor.x + (i / floor.across - 0.5) * floor.width,
        z: floor.z + (j / floor.along - 0.5) * floor.depth,
      });
      for (let i = 0; i < floor.across; i++)
        for (let j = 0; j < floor.along; j++) {
          // A ground's cell is two triangles: its sides and one diagonal.
          check(at(i, j), at(i + 1, j));
          check(at(i, j), at(i, j + 1));
          check(at(i + 1, j), at(i, j + 1));
        }
      expect(met, region).toBeGreaterThan(50);
    }
  });
});
