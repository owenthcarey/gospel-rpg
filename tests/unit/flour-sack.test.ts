import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const sack = modelVertices('flour_sack');
const linen = sack.filter((v) => v.color[0] > 0.45 && v.color[0] - v.color[2] < 0.25);

describe('The flour sack is a full sack, not a ball with a cone on it', () => {
  it('keeps the first sack’s reach and height, with the spilled flour no wider than that', () => {
    const body = sack.filter((v) => v.y > 0.02);
    for (const v of body) {
      expect(Math.abs(v.x)).toBeLessThan(0.42);
      expect(Math.abs(v.z)).toBeLessThan(0.4);
    }
    const top = Math.max(...sack.map((v) => v.y));
    expect(top).toBeGreaterThan(0.7);
    expect(top).toBeLessThan(0.82);
  });

  it('is broad in the shoulder and gathered in sharply at the neck', () => {
    const reach = (low: number, high: number) =>
      Math.max(...sack.filter((v) => v.y > low && v.y < high).map((v) => Math.hypot(v.x, v.z)));
    // A ball narrows steadily from its middle; a full sack keeps its breadth to the shoulder.
    expect(reach(0.4, 0.5)).toBeGreaterThan(reach(0.15, 0.25) * 0.75);
    expect(reach(0.56, 0.62)).toBeLessThan(reach(0.4, 0.5) * 0.6);
  });

  it('is coarse linen in more than one shade, with a woven band and a cord', () => {
    expect(linen.length).toBeGreaterThan(sack.length / 3);
    const shades = new Set(
      linen.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThan(2);
    const brown = sack.filter((v) => v.color[0] > v.color[2] * 1.6 && v.color[0] < 0.5);
    expect(brown.length).toBeGreaterThan(0);
  });

  it('is built by the crops kit, whose export ships', () => {
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def flour_sack\(\):/m);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'hand_mill', 'loom', 'flour_sack'\]/,
    );
  });
});
