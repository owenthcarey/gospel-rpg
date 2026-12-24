import { describe, expect, it } from 'vitest';
import { backdropHeight, wayHeight } from '../../src/scene/presentation/ground';
import { ROAD_REACH, regionWays, runOutExits, type PathSegment } from '../../src/content/ways';
import { groundHeight } from '../../src/content/campaign/layouts';
import { roadLakeRise } from '../../src/scene/presentation/ground';
import { regionRim } from '../../src/scene/environment/horizon';
import { roadLayouts } from '../../src/content/road/layouts';
import { gateways } from '../../src/content/campaign/places';

describe('ways that leave a region', () => {
  it('run on outward from an exit at the edge and leave every other end alone', () => {
    const paths: PathSegment[] = [
      // Out through the south exit.
      [{ x: 0, z: 0 }, { x: 0, z: -15 }, 2.5],
      // Along the edge to a door that stands near the exit: not heading out, so it stops.
      [{ x: -5, z: -14 }, { x: -1, z: -14 }, 1.2],
      // A way ending in the middle of the region.
      [{ x: 0, z: 0 }, { x: 6, z: 3 }, 1.2],
      // Out to the west, written from the exit inward.
      [{ x: -14, z: 0 }, { x: 0, z: 0 }, 2.1],
    ];
    const run = runOutExits(paths, [
      { x: 0, z: -15 },
      { x: -14, z: 0 },
    ]);
    expect(run[0]).toEqual([{ x: 0, z: 0 }, { x: 0, z: -ROAD_REACH }, 2.5]);
    expect(run[1]).toEqual(paths[1]);
    expect(run[2]).toEqual(paths[2]);
    expect(run[3]).toEqual([{ x: -ROAD_REACH, z: 0 }, { x: 0, z: 0 }, 2.1]);
  });
  it('keeps a diagonal way on its heading', () => {
    const [a, b] = runOutExits([[{ x: 9, z: 9 }, { x: 12, z: 13 }, 1]], [{ x: 12, z: 13 }])[0]!;
    expect(a).toEqual({ x: 9, z: 9 });
    expect(Math.max(Math.abs(b.x), Math.abs(b.z))).toBeCloseTo(ROAD_REACH, 6);
    expect((b.x - 12) / (b.z - 13)).toBeCloseTo(3 / 4, 6);
  });
  it('leaves a side way that meets the road near an exit, or heads off aslant, where it ends', () => {
    const paths: PathSegment[] = [
      // The road out to the west.
      [{ x: -14, z: 0 }, { x: 0, z: 0 }, 2.1],
      // A footpath that leaves the road just inside the exit: it joins the road, so it stops.
      [{ x: -11, z: 0 }, { x: -6, z: -3 }, 1.2],
      // A footpath that meets the north road near its exit, coming in aslant: it stops too.
      [{ x: -5, z: 9 }, { x: 0, z: 12 }, 1.2],
      // A way beside the road, heading out but off to one side of the exit.
      [{ x: 4, z: -7 }, { x: 4, z: -11 }, 1.2],
    ];
    const run = runOutExits(paths, [
      { x: -12, z: 0 },
      { x: 0, z: 12 },
      { x: 0, z: -13 },
    ]);
    expect(run[0]).toEqual([{ x: -ROAD_REACH, z: 0 }, { x: 0, z: 0 }, 2.1]);
    expect(run.slice(1)).toEqual(paths.slice(1));
  });
  /** Seen from low down, each stopped square in the grass a little under the skyline. */
  it('runs over the top of its hill and ends behind it', () => {
    let roads = 0;
    for (const region of ['capernaum-lanes', 'galilean-road', 'roadside-farm', 'nain-gate']) {
      const rim = regionRim(region);
      for (const [a, b] of regionWays(region))
        for (const [end, from] of [
          [a, b],
          [b, a],
        ] as const) {
          if (Math.max(Math.abs(end.x), Math.abs(end.z)) < 40) continue;
          roads++;
          const height = (t: number) =>
            wayHeight(
              { x: from.x + (end.x - from.x) * t, z: from.z + (end.z - from.z) * t },
              {
                reserve: { minX: -24, maxX: 24, minZ: -24, maxZ: 24 },
                rim,
                base: (p) => groundHeight(region, p),
                rise: region === 'galilean-road' ? roadLakeRise : undefined,
              },
            );
          const top = Math.max(...Array.from({ length: 201 }, (_, i) => height(i / 200)));
          expect(top, region).toBeGreaterThan(3);
          expect(top - height(1), region).toBeGreaterThan(top / 3);
          // It ends on that land, before the land drops away behind the first far hill.
          expect(Math.hypot(end.x - rim.x, end.z - rim.z), region).toBeLessThan(rim.radius);
        }
    }
    expect(roads).toBeGreaterThanOrEqual(6);
  });
  it('carries each road region exit out of sight along its road alone', () => {
    for (const [region, layout] of Object.entries(roadLayouts)) {
      const exits = gateways.filter((g) => g.from === region);
      const run = runOutExits(layout.paths, exits, { edge: layout.bounds.max - 5 });
      const carried = layout.paths.flatMap(([a, b, width], i) =>
        [a, b].flatMap((end, k) => {
          const out = run[i]![k] as { x: number; z: number };
          if (out === end) return [];
          expect(Math.max(Math.abs(out.x), Math.abs(out.z)), region).toBeCloseTo(ROAD_REACH, 6);
          // Roads lead out; the footpaths that branch from them stay where they end.
          expect(width, region).toBeGreaterThanOrEqual(2);
          return [end];
        }),
      );
      for (const exit of exits)
        expect(
          carried.some((end) => Math.hypot(exit.x - end.x, exit.z - end.z) <= 4.5),
          `${region} ${exit.id}`,
        ).toBe(true);
    }
  });
  it('lies flush on the region ground and climbs the backdrop hills past it without a step', () => {
    const reserve = { minX: -24, maxX: 24, minZ: -24, maxZ: 24 };
    const base = (p: { x: number; z: number }) => 0.3 + p.z * 0.01;
    // Inside, exactly the region's ground: no way stands proud of its own floor.
    for (const p of [
      { x: 0, z: 0 },
      { x: -23.9, z: 5 },
      { x: 10, z: 24 },
    ])
      expect(wayHeight(p, { reserve, base })).toBe(base(p));
    // At the edge it is still the region's ground; the backdrop starts just under it there.
    expect(
      Math.abs(wayHeight({ x: 0, z: 24.25 }, { reserve, base }) - base({ x: 0, z: 24.25 })),
    ).toBeLessThan(0.02);
    // Past the edge it follows the hills, rising no faster than they do beyond a little lift.
    const at = (z: number) => wayHeight({ x: 0, z }, { reserve, base });
    const hill = (z: number) => backdropHeight({ x: 0, z }, { reserve, base });
    for (let z = 24.5; z <= ROAD_REACH; z += 0.25) {
      expect(Math.abs(at(z) - at(z - 0.25) - (hill(z) - hill(z - 0.25))), String(z)).toBeLessThan(
        0.02,
      );
      // Never under the backdrop it crosses.
      expect(at(z)).toBeGreaterThanOrEqual(hill(z));
    }
  });
});
