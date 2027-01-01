import { describe, expect, it } from 'vitest';
import { VILLAGE_STATIONS } from '../../src/game/harbor/activity';
import { campaignLayout } from '../../src/content/campaign/layouts';

/** The bench model's half length and half depth, less a seated body's half width. */
const HALF = { long: 1.2 - 0.3, short: 0.275 };

/**
 * After the courtyard table was set, the neighbor across from the near bench sat at the far
 * bench's very end, his body hanging past it and seated on nothing.
 */
describe('Seated villagers', () => {
  const seated = VILLAGE_STATIONS.filter((s) => s.clip === 'BenchSit');

  it('sit well inside a bench of their own place', () => {
    expect(seated.length).toBeGreaterThan(1);
    for (const station of seated) {
      const benches = (campaignLayout(station.region)?.decor ?? []).filter(
        (d) => d.asset === 'bench',
      );
      const under = benches.some((b) => {
        const across = Math.abs(Math.sin(b.rotation ?? 0)) > 0.5;
        const dx = Math.abs(station.origin.x - b.x);
        const dz = Math.abs(station.origin.z - b.z);
        return across ? dz <= HALF.long && dx <= HALF.short : dx <= HALF.long && dz <= HALF.short;
      });
      expect(under, station.id).toBe(true);
    }
  });
});
