import { afterAll, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { layBeach, paintGround } from '../../src/scene/presentation/ground';
import { LAKE_BEACH, coastDistance } from '../../src/content/lake/coast';
import { lakePlaces } from '../../src/content/lake/places';
import { coastCell } from '../../src/ui/layout-map';
import { lakeLayouts } from '../../src/content/lake/layouts';
import { waterPosition } from '../../src/game/lake/navigation';
import { modelVertices } from '../helpers/glb';

const engine = new NullEngine(),
  scene = new Scene(engine);
afterAll(() => {
  scene.dispose();
  engine.dispose();
});

/** A painted floor of the region's size with its beach laid, and the paint of each triangle. */
function beached(region: string) {
  const floor = CreateGround('floor', { width: 60, height: 60, subdivisions: 60 }, scene);
  const coast = (p: { x: number; z: number }) => coastDistance(region, p)!;
  paintGround(floor, 'shore');
  const area = (at: ArrayLike<number>, index: ArrayLike<number>, t: number) => {
    const [a, b, c] = [0, 1, 2].map((k) => {
      const i = index[t + k]! * 3;
      return [at[i]!, at[i + 2]!];
    }) as [number[], number[], number[]];
    return ((b[0]! - a[0]!) * (c[1]! - a[1]!) - (c[0]! - a[0]!) * (b[1]! - a[1]!)) / 2;
  };
  const whole = floor.getVerticesData('position')!,
    turn = Math.sign(area(whole, floor.getIndices()!, 0));
  layBeach(floor, coast, LAKE_BEACH);
  const at = floor.getVerticesData('position')!,
    paint = floor.getVerticesData('color')!,
    index = floor.getIndices()!;
  const tiles = Array.from({ length: index.length / 3 }, (_, t) => {
    const corners = [0, 1, 2].map((k) => index[t * 3 + k]!);
    const mean = (of: (i: number) => number) => corners.reduce((sum, i) => sum + of(i), 0) / 3;
    return {
      area: area(at, index, t * 3) * turn,
      out: coast({ x: mean((i) => at[i * 3]!), z: mean((i) => at[i * 3 + 2]!) }),
      // Sand is paler than any turf or bare earth, which its blue shows.
      sandy: corners.every((i) => paint[i * 4 + 2]! > 0.42),
    };
  });
  floor.dispose();
  return tiles;
}

/**
 * The cove's shore is "a narrow beach curving inward" and both landings' maps draw sand round
 * them, but on the ground grass ran down to the foam with only a blur between.
 */
describe('The lake’s shores have a beach', () => {
  it.each(['reed-landing', 'sheltered-cove', 'galilee-water'])(
    'lays a clean strand of sand along the water of the %s',
    (region) => {
      const tiles = beached(region);
      // The cut covers the same ground, facing the same way.
      expect(tiles.every((t) => t.area > -1e-6)).toBe(true);
      expect(tiles.reduce((sum, t) => sum + t.area, 0)).toBeCloseTo(3600, 1);
      const strand = tiles.filter((t) => t.out < -0.1 && t.out > -LAKE_BEACH + 0.15);
      expect(strand.length).toBeGreaterThan(100);
      expect(strand.every((t) => t.sandy)).toBe(true);
      // And no sand is laid away from the water, give or take a tile's straight cut of a curve.
      const inland = tiles.filter((t) => t.out < -LAKE_BEACH - 0.3);
      expect(inland.length).toBeGreaterThan(100);
      expect(inland.filter((t) => t.sandy).map((t) => t.out)).toEqual([]);
    },
  );

  it('counts no point far behind the landings as near the water', () => {
    // Where the landing's land met the land behind it, a patch of the middle once did.
    for (const region of ['reed-landing', 'sheltered-cove'])
      for (let x = -10; x <= 10; x += 0.5)
        for (let z = -4; z <= 24; z += 0.5)
          expect(coastDistance(region, { x, z }), `${region} ${x},${z}`).toBeLessThan(-LAKE_BEACH);
  });

  it('names the inward landing where its narrow beach is', () => {
    const place = lakePlaces['sheltered-cove'].find((p) => p.id === 'cove-shore')!;
    const out = coastDistance('sheltered-cove', place)!;
    expect(out).toBeLessThan(0);
    expect(out).toBeGreaterThan(-LAKE_BEACH - 1);
    // The map's sand is as wide as the ground's.
    expect(coastCell('sheltered-cove', { x: place.x, z: place.z - 1 })).toBe('sand');
  });

  /** The cove's headland rose straight out of deep water: no shallows, foam or strand about it. */
  it('stands the crossing’s rocks on land of their own, which no boat rows over', () => {
    for (const asset of ['split_rock', 'cove_headland'] as const) {
      const rock = lakeLayouts['galilee-water'].decor.find((d) => d.asset === asset)!;
      expect(rock.rotation ?? 0).toBe(0);
      const scale = rock.scale ?? 1;
      const feet = modelVertices(asset).filter((v) => v.y * scale < 0.2);
      expect(feet.length).toBeGreaterThan(8);
      for (const v of feet) {
        const at = { x: rock.x + v.x * scale, z: rock.z + v.z * scale };
        expect(coastDistance('galilee-water', at), `${asset} ${at.x},${at.z}`).toBeLessThan(0.1);
      }
    }
    for (let x = -18; x <= 18; x++)
      for (let z = -21; z <= 21; z++)
        if (waterPosition({ x, z }) && Math.abs(x) < 16)
          expect(coastDistance('galilee-water', { x, z }), `${x},${z}`).toBeGreaterThan(0);
  });
});
