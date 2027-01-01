import { describe, expect, it } from 'vitest';
import { modelTriangles } from '../helpers/glb';

type Triangle = ReturnType<typeof modelTriangles>[number];
const flat = (t: Triangle, axis: 'x' | 'y' | 'z', at: number, within = 0.003) =>
  t.every((v) => Math.abs(v[axis] - at) < within);
const area = (t: Triangle, a: 'x' | 'y' | 'z', b: 'x' | 'y' | 'z') =>
  Math.abs((t[1][a] - t[0][a]) * (t[2][b] - t[0][b]) - (t[2][a] - t[0][a]) * (t[1][b] - t[0][b])) /
  2;

/**
 * Masonry seen from beside or beneath showed how it was put together: a stair's treads were
 * sheets over a dark slit, the ledge under the gate's battlements was hollow, its arch stones
 * stood clear of the vault, and the seams of a house's plaster opened as fine bright lines.
 */
describe('Masonry is closed where its parts meet', () => {
  it('gives every tread of the outside stair two ends', () => {
    const stair = modelTriangles('exterior_steps');
    for (const side of [-1, 1]) {
      const ends = stair.filter((t) => flat(t, 'x', side * 0.72));
      const steps = new Set(
        ends.map((t) => Math.round(Math.max(...t.map((v) => v.y)) / 0.32 - 0.05)),
      );
      expect(steps.size).toBe(14);
    }
  });

  it('closes the ledge under the gate’s battlements from below', () => {
    const under = modelTriangles('town_gate').filter((t) => flat(t, 'y', 3.38));
    // Two towers of 3.9 meters and the span of 3.1 between them, each 2.1 deep.
    expect(under.reduce((sum, t) => sum + area(t, 'x', 'z'), 0)).toBeCloseTo(
      (3.9 * 2 + 3.1) * 2.1,
      1,
    );
  });

  it('brings the vault out to the arch stones on both faces', () => {
    const vault = modelTriangles('town_gate').filter(
      (t) =>
        t.every((v) => Math.abs(v.x) < 1.55 && v.y > 2.29 && v.y < 3.11) &&
        Math.max(...t.map((v) => v.z)) - Math.min(...t.map((v) => v.z)) > 1.8,
    );
    const reach = vault.flatMap((t) => t.map((v) => Math.abs(v.z)));
    expect(vault.length).toBeGreaterThanOrEqual(22);
    for (const z of reach) expect(z).toBeCloseTo(0.97, 2);
  });

  it.each([
    ['house', 1.85, 1.6],
    ['house_large', 2.35, 2],
  ] as const)('lays the plaster of the %s without open seams', (id, w, d) => {
    // Plaster is the pale patches of the walls, large and all but flat on the face.
    for (const [across, along, at] of [
      ['x', 'z', w],
      ['z', 'x', d],
    ] as const)
      for (const side of [-1, 1]) {
        const patches = modelTriangles(id).filter(
          (t) =>
            t.every((v) => v[across] * side > at - 0.001 && v[across] * side < at + 0.0045) &&
            t[0].color[0] > 0.4 &&
            area(t, along, 'y') > 0.08,
        );
        expect(patches.length).toBeGreaterThan(30);
        const corners = patches.flat();
        for (const a of corners)
          for (const b of corners)
            if (Math.hypot(a[along] - b[along], a.y - b.y) < 0.002)
              expect(Math.abs(a[across] - b[across])).toBeLessThan(0.0008);
      }
  });
});
