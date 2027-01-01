import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout, groundHeight } from '../../src/content/campaign/layouts';
import { backdropHeight, roadLakeRise } from '../../src/scene/presentation/ground';
import { regionRim } from '../../src/scene/environment/horizon';
import { LAKE_BEACH, ROAD_LAKE, coastDistance } from '../../src/content/lake/coast';
import { roadPlaces } from '../../src/content/road/places';
import { galileePlaces } from '../../src/content/galilee/places';

/**
 * East of the Galilean road the ground falls to the lake. The lake was a flat pale plane, its
 * edge cut straight where the plane ended, and two olives stood at and in its water.
 */
describe('The lake below the Galilean road', () => {
  const out = (p: { x: number; z: number }) => coastDistance('galilean-road', p)!;

  /**
   * The ground fell by a contour of its own, so the water met it now inside its pale edge and
   * now past it, and the lake's other shores have a beach where this one had none.
   */
  it('comes up an even beach to the ground as it lay, which nobody walks on', () => {
    for (let x = -16; x <= 30; x += 0.5)
      for (let z = -30; z <= 30; z += 0.5) {
        const p = { x, z },
          d = out(p),
          over = groundHeight('galilean-road', p) - ROAD_LAKE.level;
        if (d > 0) expect(over, `${x},${z}`).toBeLessThan(0);
        else if (d > -LAKE_BEACH) expect(over, `${x},${z}`).toBeCloseTo(-d * 0.075, 9);
        else expect(over, `${x},${z}`).toBeGreaterThan(0.1);
        // Everywhere the traveler can go is well back from it.
        if (Math.abs(x) < 14 && Math.abs(z) < 14) expect(d).toBeLessThanOrEqual(-4);
      }
  });

  it('keeps its trees on dry ground', () => {
    const east = campaignLayout('galilean-road')!.decor.filter(
      (d) => d.asset === 'olive' && d.x > 14,
    );
    expect(east.length).toBeGreaterThanOrEqual(4);
    for (const tree of east)
      expect(groundHeight('galilean-road', tree), `${tree.x},${tree.z}`).toBeGreaterThan(
        ROAD_LAKE.level + 0.2,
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
        if (z >= -46 && z <= -3) expect(ground(x, z), `${x},${z}`).toBeLessThan(ROAD_LAKE.level);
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
