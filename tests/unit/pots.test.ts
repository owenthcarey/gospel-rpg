import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const pots = {
  jug: { height: 0.63, reach: 0.36 },
  amphora: { height: 1.02, reach: 0.37 },
} as const;
const dark = (v: { color: readonly number[] }) => Math.max(...v.color) < 0.12;

/**
 * The jug and the jar were stacks of cones, a belly, a shoulder and a neck each turned straight,
 * with stick handles; they are thrown on the wheel, their bellies swelling to a narrow neck.
 */
describe.each(Object.entries(pots))('The %s is thrown on the wheel', (asset, size) => {
  const pot = modelVertices(asset);
  const body = pot.filter((v) => !dark(v));
  const radius = (low: number, high: number) =>
    Math.max(
      ...body
        .filter((v) => v.y > low && v.y < high && Math.abs(v.z) > 0.02)
        .map((v) => Math.abs(v.z)),
    );

  it('keeps the first one’s height and reach', () => {
    for (const v of pot) {
      expect(v.y).toBeLessThan(size.height);
      expect(Math.hypot(v.x, v.z)).toBeLessThan(size.reach);
    }
  });

  it('swells round its belly and draws in to a neck, over a dark mouth', () => {
    const top = Math.max(...pot.map((v) => v.y));
    expect(radius(top * 0.35, top * 0.55)).toBeGreaterThan(radius(top * 0.82, top * 0.92) * 1.7);
    expect(pot.filter((v) => dark(v) && v.y > top - 0.05).length).toBeGreaterThan(0);
    // The handles stand out from the shoulder, beyond the body.
    expect(body.some((v) => v.y > top * 0.7 && Math.abs(v.x) > radius(top * 0.7, top) + 0.05)).toBe(
      true,
    );
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      new RegExp(`'--crops': \\[[^\\]]*'${asset}'`),
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(
      new RegExp(`^def ${asset}\\(\\):`, 'm'),
    );
  });
});
