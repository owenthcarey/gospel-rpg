import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout, groundHeight } from '../../src/content/campaign/layouts';
import { backdropHeight, roadLakeRise } from '../../src/scene/presentation/ground';
import { regionRim } from '../../src/scene/environment/horizon';
import { ROAD_LAKE, boxDistance, smoothUnion } from '../../src/content/lake/coast';
import { roadPlaces } from '../../src/content/road/places';
import { galileePlaces } from '../../src/content/galilee/places';

/**
 * East of the Galilean road the ground falls to the lake. The lake was a flat pale plane, its
 * edge cut straight where the plane ended, and two olives stood at and in its water.
 */
describe('The lake below the Galilean road', () => {
  const shore = (p: { x: number; z: number }) => {
    const [west, north] = ROAD_LAKE.land.map((box) => boxDistance(p, box));
    return smoothUnion(west!, north!, ROAD_LAKE.blend);
  };

  it('bands its shallows and lays its foam where the ground meets the water', () => {
    for (let z = -40; z <= 1.2; z += 0.4) {
      let ground = 0,
        bank = 0;
      for (let x = 14; x < 40 && !ground; x += 0.05)
        if (groundHeight('galilean-road', { x, z }) < ROAD_LAKE.level) ground = x;
      for (let x = 14; x < 40 && !bank; x += 0.05) if (shore({ x, z }) > 0) bank = x;
      if (!ground) continue;
      // Wherever the water shows, the water knows its bank: no foam out on open water.
      expect(bank, `z ${z}`).toBeGreaterThan(0);
      // The bank the water draws is at the ground's waterline, or a little inland under it.
      expect(bank, `z ${z}`).toBeLessThanOrEqual(ground + 0.1);
      expect(bank, `z ${z}`).toBeGreaterThan(ground - 2.5);
    }
    // North of the road's middle the ground stands above the water everywhere.
    for (let x = 14; x < 60; x += 1)
      expect(groundHeight('galilean-road', { x, z: 2 })).toBeGreaterThan(ROAD_LAKE.level);
  });

  it('keeps its trees on dry ground', () => {
    const east = campaignLayout('galilean-road')!.decor.filter(
      (d) => d.asset === 'olive' && d.x > 14,
    );
    expect(east.length).toBeGreaterThanOrEqual(4);
    for (const tree of east)
      expect(groundHeight('galilean-road', tree), `${tree.x},${tree.z}`).toBeGreaterThan(
        ROAD_LAKE.level + 0.25,
      );
  });

  /** They stood over it in cliffs on two sides, and a strip of them lay across the water. */
  it('has hills that come down to it on every side', () => {
    const ground = (x: number, z: number) =>
      backdropHeight(
        { x, z },
        {
          reserve: { minX: -24, maxX: 24, minZ: -24, maxZ: 24 },
          base: (p) => groundHeight('galilean-road', p),
          rise: roadLakeRise,
          rim: regionRim('galilean-road'),
        },
      );
    // Past the foot of the first far hill the land drops from sight, whatever its slope.
    const rim = regionRim('galilean-road');
    const seen = (x: number, z: number) =>
      Math.hypot(x + 1 - rim.x, Math.abs(z - rim.z) + 1) < rim.radius;
    for (let x = 24; x <= 96; x += 1) {
      for (let z = -60; z <= 24; z += 1) {
        const steep = Math.max(
          Math.abs(ground(x + 1, z) - ground(x, z)),
          Math.abs(ground(x, z + 1) - ground(x, z)),
        );
        if (seen(x, z)) expect(steep, `${x},${z}`).toBeLessThan(1.1);
        // Nothing stands up out of the lake.
        if (z >= -46 && z <= -2) expect(ground(x, z), `${x},${z}`).toBeLessThan(ROAD_LAKE.level);
      }
      // North of it the ground stands above the water; on its other sides it runs under the hills.
      if (seen(x, 2)) expect(ground(x, 2), `${x}`).toBeGreaterThan(ROAD_LAKE.level);
    }
  });

  it('is the lake’s own painted water', () => {
    const world = readFileSync('src/scene/world.ts', 'utf8');
    expect(world).toContain("name: 'distant-galilee'");
    expect(world).toContain('land: ROAD_LAKE.land');
    expect(world).not.toContain('distant-lake-blue');
  });

  /** The view of it was named in the middle of the spring's channels, as far off and glimmering. */
  it('is looked out on from the edge of the slope, clear of the spring’s works', () => {
    const view = roadPlaces['galilean-road'].find((p) => p.id === 'lake-view')!;
    for (const place of galileePlaces['galilean-road'])
      expect(Math.hypot(place.x - view.x, place.z - view.z), place.id).toBeGreaterThan(3);
    const [here, below] = [0, 6].map((on) =>
      groundHeight('galilean-road', { x: view.x + on, z: view.z }),
    );
    expect(here! - below!).toBeGreaterThan(0.5);
  });
});
