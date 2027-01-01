import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const pier = modelVertices('landing_pier');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
const brightness = (v: Vertex) => tone(v).reduce((a, b) => a + b) / 3;
// The boards' tops, where the traveller walks: as high as the first jetty's.
const TOP = 0.185;
const deck = pier.filter((v) => Math.abs(v.y - TOP) < 0.004 && Math.abs(v.x) < 0.8);

/**
 * The lake's jetties were eleven boards of one colour, end to end without a gap, which read as
 * a crate's lid. Each board is its own shade with a gap between it and the next, nailed down to
 * two bearers that show between them, on four rough piles darkened at their feet. A kerb pole
 * is bound along each side, and a boat's line hangs from a pile at the end where the boats lie.
 */
describe('The jetty is laid of weathered boards on rough piles', () => {
  it('keeps the first jetty’s deck, where the footsteps sound of wood', () => {
    // The footing takes a jetty's deck to reach .95 to either side and 1.05 along it.
    expect(Math.min(...deck.map((v) => v.z))).toBeLessThan(-0.95);
    expect(Math.max(...deck.map((v) => v.z))).toBeGreaterThan(0.95);
    for (const v of pier) {
      expect(v.y).toBeGreaterThan(-0.51);
      expect(v.y).toBeLessThan(0.7);
    }
    // The boards, and nothing else at their height but the line, which hangs past the end.
    for (const v of pier.filter((v) => Math.abs(v.y - TOP + 0.025) < 0.024 && Math.abs(v.z) < 0.9))
      expect(Math.abs(v.x)).toBeLessThan(0.95);
  });

  it('lays its boards in many shades, with a gap between each', () => {
    const shades = deck.map(brightness);
    expect(Math.max(...shades) - Math.min(...shades)).toBeGreaterThan(0.06);
    // Seen along its length, the boards' edges stand apart: eleven boards, twenty-two edges.
    const edges = [...new Set(deck.map((v) => Math.round(v.z * 200)))].sort((a, b) => a - b);
    const gaps = edges.filter((z, i) => i > 0 && z - edges[i - 1]! >= 2 && z - edges[i - 1]! <= 5);
    expect(gaps.length).toBeGreaterThanOrEqual(8);
    // A nail at each bearer, darker than any board.
    const nails = pier.filter((v) => v.y > TOP && v.y < TOP + 0.005 && Math.max(...tone(v)) < 0.2);
    expect(nails.length).toBeGreaterThanOrEqual(44);
  });

  it('stands on four piles, black where the lake laps them', () => {
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      const pile = pier.filter(
        (v) => v.x * sx > 0.7 && v.x * sx < 0.95 && v.z * sz > 0.82 && v.z * sz < 1.06,
      );
      expect(Math.max(...pile.map((v) => v.y))).toBeGreaterThan(0.58);
      const foot = pile.filter((v) => v.y < 0.05);
      // Driven into the lake's bed: cut off at the boards' own ground, they hung over the water.
      expect(Math.min(...foot.map((v) => v.y))).toBeLessThan(-0.45);
      for (const v of foot) expect(Math.max(...tone(v))).toBeLessThan(0.22);
    }
  });

  it('hangs a boat’s line from a pile at its outer end', () => {
    // Game x and z are Blender's -x and -y: the line leaves the pile at Blender's (-.83, .95).
    const line = pier.filter((v) => v.x > 0.97);
    expect(line.length).toBeGreaterThan(4);
    for (const v of line) expect(v.z).toBeLessThan(-0.9);
    expect(Math.min(...line.map((v) => v.y))).toBeLessThan(0.05);
  });

  it('stays light enough for the lake, which lays three, and is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/landing_pier.glb').length).toBeLessThan(28000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'landing_pier'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def landing_pier\(\):/m);
  });
});
