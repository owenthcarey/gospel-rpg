import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout, groundHeight } from '../../src/content/campaign/layouts';
import { ROAD_LAKE, boxDistance, smoothUnion } from '../../src/content/lake/coast';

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

  it('is the lake’s own painted water', () => {
    const world = readFileSync('src/scene/world.ts', 'utf8');
    expect(world).toContain("name: 'distant-galilee'");
    expect(world).toContain('land: ROAD_LAKE.land');
    expect(world).not.toContain('distant-lake-blue');
  });
});
