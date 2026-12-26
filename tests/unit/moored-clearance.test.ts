import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';
import { LANDINGS } from '../../src/game/lake/navigation';
import { lakeLayouts } from '../../src/content/lake/layouts';

/** How far a model reaches along its own length (glTF z), either way from its origin. */
const reach = (asset: string) => Math.max(...modelVertices(asset).map((v) => Math.abs(v.z)));

/**
 * On the open water the boat comes out at each landing with its stern to the landing stage, and
 * the stern sat 0.6 m inside the stage's end: the hull ran through the boards and their piles.
 */
describe('A boat at its berth lies clear of the landing stage', () => {
  // The traveler's hull is drawn a quarter longer than the model (`TravelerBoat`).
  const scale = /scaling\.set\([\d.]+, [\d.]+, ([\d.]+)\)/.exec(
    readFileSync('src/scene/actors/boat.ts', 'utf8'),
  );
  const hull = reach('boat') * Number(scale?.[1]);
  const stage = reach('landing_pier');
  const stages = lakeLayouts['galilee-water'].decor.filter((d) => d.asset === 'landing_pier');

  it('reads the hull at its drawn length', () => {
    expect(Number(scale?.[1])).toBeGreaterThan(1);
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
});
