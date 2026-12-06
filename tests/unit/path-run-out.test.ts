import { describe, expect, it } from 'vitest';
import { runOutExits, type PathSegment } from '../../src/scene/presentation/ground';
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
    expect(run[0]).toEqual([{ x: 0, z: 0 }, { x: 0, z: -34 }, 2.5]);
    expect(run[1]).toEqual(paths[1]);
    expect(run[2]).toEqual(paths[2]);
    expect(run[3]).toEqual([{ x: -34, z: 0 }, { x: 0, z: 0 }, 2.1]);
  });
  it('keeps a diagonal way on its heading', () => {
    const [a, b] = runOutExits([[{ x: 9, z: 9 }, { x: 12, z: 13 }, 1]], [{ x: 12, z: 13 }])[0]!;
    expect(a).toEqual({ x: 9, z: 9 });
    expect(Math.max(Math.abs(b.x), Math.abs(b.z))).toBeCloseTo(34, 6);
    expect((b.x - 12) / (b.z - 13)).toBeCloseTo(3 / 4, 6);
  });
  it('carries every road region exit out of sight', () => {
    let carried = 0;
    for (const [region, layout] of Object.entries(roadLayouts)) {
      const exits = gateways.filter((g) => g.from === region);
      const run = runOutExits(layout.paths, exits, { edge: layout.bounds.max - 5 });
      layout.paths.forEach(([a, b], i) =>
        [a, b].forEach((end, k) => {
          const exit = exits.find((e) => Math.hypot(e.x - end.x, e.z - end.z) <= 4.5);
          const inward = k ? a : b;
          if (
            !exit ||
            Math.max(Math.abs(end.x), Math.abs(end.z)) < layout.bounds.max - 5 ||
            (end.x - inward.x) * end.x + (end.z - inward.z) * end.z <= 0
          )
            return;
          const out = run[i]![k] as { x: number; z: number };
          expect(Math.max(Math.abs(out.x), Math.abs(out.z)), `${region} ${exit.id}`).toBeCloseTo(
            34,
            6,
          );
          carried++;
        }),
      );
    }
    // The road's three exits and the gate's and the farm's ways out.
    expect(carried).toBeGreaterThanOrEqual(5);
  });
});
