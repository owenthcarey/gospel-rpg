import { describe, expect, it } from 'vitest';
import { JETTY, HULL, hullRest, props, shoreline, underHull } from '../../src/content/region';
import { SHORE_WATER } from '../../src/content/lake/coast';
import {
  BOB,
  hullRide,
  mooredHeight,
  OPEN_WATER,
  ROLL,
  VILLAGE_WATER,
} from '../../src/content/lake/hulls';
import { modelVertices } from '../helpers/glb';

const hulls = props.filter((p) => p.asset === 'boat');
/** Points along the jetty's planks, a 10cm grid over the deck. */
const deck = Array.from({ length: 57 }, (_, i) => JETTY.minX + i * 0.1).flatMap((x) =>
  Array.from({ length: 18 }, (_, j) => ({ x, z: JETTY.z - JETTY.depth / 2 + j * 0.1 })),
);

/**
 * One of Capernaum's boats lay straight across the jetty, its hull through the planks, where
 * a boat would be tied alongside.
 */
describe('Capernaum’s boats', () => {
  it('lie clear of the jetty’s planks', () => {
    for (const hull of hulls)
      expect(
        deck.filter((p) => underHull(hull, p)),
        `${hull.x},${hull.z}`,
      ).toEqual([]);
  });

  it('keep a boat moored alongside the jetty, afloat end to end', () => {
    const moored = hulls.find(
      (h) => h.x > JETTY.minX && h.x < JETTY.maxX && Math.abs(h.z - JETTY.z) < 2.5,
    )!;
    expect(moored).toBeDefined();
    // Its length runs with the jetty, not across it.
    expect(Math.abs(Math.sin(moored.rotation ?? 0))).toBeGreaterThan(0.99);
    const landward = moored.x - HULL.length;
    expect(landward).toBeGreaterThan(shoreline(moored.z));
  });

  it('settle on the sand when drawn up, where one hung 10 cm over it', () => {
    const floor = Math.min(...modelVertices('boat').map((v) => v.y));
    const ashore = hulls.filter((h) => !hullRest(h, 0).afloat);
    expect(ashore).toHaveLength(1);
    const { y, heel } = hullRest(ashore[0]!, 0);
    expect(heel).toBeGreaterThan(0.02);
    const lie = (v: { x: number; y: number }, lift = 0) =>
      y + (v.y + lift) * Math.cos(heel) + v.x * Math.sin(heel);
    const planks = modelVertices('boat').filter((v) => v.y < floor + 0.005);
    expect(planks.length).toBeGreaterThan(4);
    // The flat floor, edge to edge, once heeled: on the sand all along, no edge standing clear.
    const under = planks.map((v) => lie(v));
    expect(Math.min(...under)).toBeLessThan(-0.01);
    expect(Math.max(...under)).toBeLessThan(0.02);
    // The planks are 5 cm thick. No sand lies on them, nor the worn way that runs up to the bow:
    // the low side of the floor was under both, and the boat looked to have none there.
    expect(Math.min(...planks.map((v) => lie(v, 0.05)))).toBeGreaterThan(0.026);
  });

  it('ride in the water, dry inside, where they stood up to 25 cm over it', () => {
    const vertices = modelVertices('boat');
    const floor = Math.min(...vertices.map((v) => v.y));
    // The planks' upper face: the lowest wood over the floor's underside, amidships.
    const inside = Math.min(
      ...vertices.filter((v) => v.y > floor + 0.05 && Math.abs(v.z) < 1.6).map((v) => v.y),
    );
    const levels: [string, number, number][] = [
      [
        'the village’s hulls',
        VILLAGE_WATER,
        hullRest(
          hulls.find((h) => h.x > 11)!,
          0,
        ).y,
      ],
      ['its lake boat', VILLAGE_WATER, mooredHeight('capernaum')],
      ['the reed landing’s', SHORE_WATER, mooredHeight('reed-landing')],
      ['the cove’s', SHORE_WATER, mooredHeight('sheltered-cove')],
      ['the traveler’s', OPEN_WATER, hullRide(OPEN_WATER)],
    ];
    const swing = BOB + 0.5 * ROLL;
    for (const [whose, level, base] of levels) {
      expect(base + floor + swing, whose).toBeLessThan(level);
      expect(base + inside - swing, whose).toBeGreaterThan(level);
    }
  });

  it('measure a hull in its own frame', () => {
    const across = { asset: 'boat', x: 0, z: 0, rotation: Math.PI / 2 };
    expect(underHull(across, { x: 1.9, z: 0 })).toBe(true);
    expect(underHull(across, { x: 0, z: 1.9 })).toBe(false);
    expect(underHull(across, { x: 0, z: 1.2 }, 0.45)).toBe(true);
  });
});
