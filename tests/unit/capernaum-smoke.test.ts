import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CAPERNAUM_SMOKE, buildings } from '../../src/content/region';

/**
 * Capernaum's "courtyard ovens behind two homes" were two plumes of smoke starting a metre off
 * open grass, with no oven, courtyard or wall beneath them, so they hung as white smears by a
 * tree and a flock of sheep.
 */
describe('Capernaum’s morning smoke', () => {
  it('rises from the roofs of two homes', () => {
    expect(CAPERNAUM_SMOKE).toHaveLength(2);
    for (const smoke of CAPERNAUM_SMOKE) {
      // Over a house's footprint (3.9 by 3.5 m), from the height of its parapet.
      const home = buildings.find(
        (b) =>
          b.asset === 'house' && Math.abs(smoke.x - b.x) < 1.6 && Math.abs(smoke.z - b.z) < 1.4,
      );
      expect(home).toBeDefined();
      expect(smoke.y).toBeGreaterThanOrEqual(3.17);
    }
    const world = readFileSync('src/scene/world.ts', 'utf8');
    expect(world).toContain('for (const { x, z, y, scale } of CAPERNAUM_SMOKE)');
    expect(world).not.toMatch(/addSmoke\(new Vector3\(x!, 0\.9, z!\)/);
  });
});
