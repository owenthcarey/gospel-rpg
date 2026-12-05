import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const roll = modelVertices('mat_rolled');
const dye = roll.filter((v) => v.color[0] > v.color[1] * 1.8);
const reed = roll.filter((v) => {
  const [r, g, b] = v.color as [number, number, number];
  return r < g * 1.4 && b < g * 0.8 && Math.max(r, g, b) > 0.3;
});

/**
 * The rolled mat was a smooth tube with two bevelled boxes round it, which stuck out like spikes.
 * It is the gathering's reed mat rolled up: strips wound round it, its layers at the ends, its
 * outer edge with the red band along it, and two cords tied round.
 */
describe('The rolled mat is a reed mat rolled and tied', () => {
  it('keeps the first roll’s length and thickness, centred on its axis', () => {
    for (const v of roll) {
      expect(Math.abs(v.x)).toBeLessThan(0.4501);
      expect(Math.hypot(v.y, v.z)).toBeLessThan(0.186);
    }
    expect(Math.max(...roll.map((v) => Math.abs(v.x)))).toBeGreaterThan(0.449);
  });

  it('is wound in strips of more than one shade, with its layers at the ends', () => {
    const shades = new Set(
      reed.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThanOrEqual(3);
    // At each end, rings inside rings: points at several distances from the axis.
    for (const end of [-1, 1]) {
      const face = roll.filter((v) => Math.abs(v.x - end * 0.45) < 1e-3);
      const rings = new Set(face.map((v) => Math.round(Math.hypot(v.y, v.z) * 50)));
      expect(rings.size).toBeGreaterThanOrEqual(3);
    }
  });

  it('shows the red band along its outer edge, on top', () => {
    expect(dye.length).toBeGreaterThan(0);
    for (const v of dye) expect(v.y).toBeGreaterThan(0.05);
    expect(Math.max(...dye.map((v) => v.x)) - Math.min(...dye.map((v) => v.x))).toBeGreaterThan(
      0.8,
    );
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'mat_rolled'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def mat_rolled\(\):/m);
  });
});
