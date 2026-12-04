import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { boxDistance, smoothUnion } from '../../src/scene/presentation/ground';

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
    expect(world).toContain("coastDistance('reed-landing', p)");
    expect(world).toContain("coastDistance('galilee-water', p)");
    expect(readFileSync('src/content/lake/coast.ts', 'utf8')).toMatch(
      /smoothUnion\(landing!, beyond!, SHORE_BLEND\)/,
    );
    expect(readFileSync('src/scene/presentation/water.ts', 'utf8')).toMatch(/uniform float blend;/);
  });
});
