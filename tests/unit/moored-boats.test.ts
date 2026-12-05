import { describe, expect, it } from 'vitest';
import { JETTY, HULL, props, shoreline, underHull } from '../../src/content/region';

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

  it('measure a hull in its own frame', () => {
    const across = { asset: 'boat', x: 0, z: 0, rotation: Math.PI / 2 };
    expect(underHull(across, { x: 1.9, z: 0 })).toBe(true);
    expect(underHull(across, { x: 0, z: 1.9 })).toBe(false);
    expect(underHull(across, { x: 0, z: 1.2 }, 0.45)).toBe(true);
  });
});
