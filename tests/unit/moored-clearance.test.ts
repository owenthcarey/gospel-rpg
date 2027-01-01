import { describe, expect, it } from 'vitest';
import { modelVertices } from '../helpers/glb';
import { coastDistance } from '../../src/content/lake/coast';
import { LANDINGS } from '../../src/game/lake/navigation';
import { TravelerBoat } from '../../src/scene/actors/boat';
import { lakeLayouts } from '../../src/content/lake/layouts';

/** How far a model reaches along its own length (glTF z), either way from its origin. */
const reach = (asset: string) => Math.max(...modelVertices(asset).map((v) => Math.abs(v.z)));

/**
 * On the open water the boat comes out at each landing with its stern to the landing stage, and
 * the stern sat 0.6 m inside the stage's end: the hull ran through the boards and their piles.
 */
describe('A boat at its berth lies clear of the landing stage', () => {
  // The traveler's hull is drawn a quarter longer than the model (`TravelerBoat`).
  const hull = reach('boat') * TravelerBoat.LENGTH;
  const stage = reach('landing_pier');
  const stages = lakeLayouts['galilee-water'].decor.filter((d) => d.asset === 'landing_pier');

  it('reads the hull at its drawn length', () => {
    expect(TravelerBoat.LENGTH).toBeGreaterThan(1);
    expect(hull).toBeGreaterThan(2.4);
  });

  it.each(Object.entries(LANDINGS))('at %s', (_, { water }) => {
    // The stage turned a quarter, long across x, in line with the moored boat.
    const own = stages.find((d) => Math.abs(d.z - water.z) < 0.5)!;
    expect(own, 'a landing stage beside the berth').toBeDefined();
    expect(Math.abs(Math.abs(own.rotation ?? 0) - Math.PI / 2)).toBeLessThan(1e-9);
    const gap = Math.abs(own.x - water.x) - stage - hull;
    expect(gap).toBeGreaterThan(0);
    // Close enough to step ashore from: the stern rests at the end of the boards.
    expect(gap).toBeLessThan(0.25);
  });

  it.each(Object.entries(LANDINGS))(
    'with boards all the way to the beach at %s',
    (_, { water }) => {
      const own = stages.filter((d) => Math.abs(d.z - water.z) < 0.5);
      const xs = own.map((d) => Math.abs(d.x)).sort((a, b) => a - b);
      // Capernaum's stopped short, a strip of lake between its boards and the sand.
      const foot = Math.sign(water.x) * (xs.at(-1)! + stage);
      expect(coastDistance('galilee-water', { x: foot, z: own[0]!.z })).toBeLessThan(-0.4);
      // A second length begins where the first ends.
      for (const [i, x] of xs.entries()) if (i) expect(x - xs[i - 1]!).toBeCloseTo(2.1, 2);
    },
  );
});
