import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const hue = (v: Vertex) => {
  const [r, g, b] = v.color as [number, number, number];
  return { r, g, b, top: Math.max(r, g, b) };
};
/** Pieces of one colour, told apart by where they stand along x. */
const clusters = (xs: number[], gap: number) =>
  [...xs].sort((a, b) => a - b).filter((x, i, sorted) => i === 0 || x - sorted[i - 1]! > gap)
    .length;

const bundle = modelVertices('bread_bundle');
const loaf = bundle.filter((v) => {
  const { r, g, b } = hue(v);
  return r > g * 1.35 && b < r * 0.45;
});
const linen = bundle.filter((v) => {
  const { r, g, b } = hue(v);
  return g > r * 0.85 && b > r * 0.55 && b < g;
});
const stripe = bundle.filter((v) => {
  const { r, b } = hue(v);
  return b > r * 2;
});

/**
 * The bread for the road was a pale slab with three octahedra on it, which read as gems. It is
 * a linen cloth gathered up round three round loaves and knotted over them to carry it by.
 */
describe('The bread for the road is wrapped in a cloth and knotted', () => {
  it('lies within the first bundle’s footprint and height', () => {
    for (const v of bundle) {
      expect(Math.abs(v.x)).toBeLessThan(0.31);
      expect(Math.abs(v.z)).toBeLessThan(0.23);
      expect(v.y).toBeGreaterThanOrEqual(0);
      expect(v.y).toBeLessThan(0.27);
    }
  });

  it('shows its loaves over the cloth gathered round them, and knots it above them', () => {
    const rim = Math.max(...stripe.map((v) => v.y));
    expect(loaf.filter((v) => v.y > rim).length).toBeGreaterThan(20);
    // Three loaves: one at each side and one in front between them.
    const high = loaf.filter((v) => v.y > rim);
    expect(
      clusters(
        high.filter((v) => v.z < 0.02).map((v) => v.x),
        0.04,
      ),
    ).toBeGreaterThanOrEqual(2);
    expect(high.some((v) => v.z > 0.08 && Math.abs(v.x) < 0.05)).toBe(true);
    // The knot is the highest thing on it, cloth over the middle.
    const top = bundle.reduce((a, b) => (b.y > a.y ? b : a));
    expect(linen).toContain(top);
    expect(Math.hypot(top.x, top.z)).toBeLessThan(0.1);
    expect(Math.max(...loaf.map((v) => v.y))).toBeLessThan(top.y - 0.05);
  });

  it('is woven with a blue stripe all the way round', () => {
    const angles = new Set(stripe.map((v) => Math.round((Math.atan2(v.z, v.x) / Math.PI) * 4)));
    expect(angles.size).toBeGreaterThanOrEqual(8);
  });
});

const net = modelVertices('net_folded');
const cord = net.filter((v) => {
  const { r, b, top } = hue(v);
  return top > 0.45 && b > r * 0.4 && b < r * 0.7;
});
const floats = net.filter((v) => {
  const { r, g, b } = hue(v);
  return r > g * 1.4 && b < r * 0.35;
});
const sinkers = net.filter((v) => hue(v).top < 0.22 && hue(v).b >= hue(v).r);

/**
 * The folded net was eight sticks laid side by side on five, which read as a pallet. It is a
 * fishing net folded in three, its mesh lying over the top fold, floats on its headrope at the
 * back and stones on its foot along the front.
 */
describe('The folded net is a fishing net, folded in three', () => {
  it('lies within the first net’s footprint, low enough to stow under the landing’s jar', () => {
    for (const v of net) {
      expect(Math.abs(v.x)).toBeLessThan(0.33);
      expect(Math.abs(v.z)).toBeLessThan(0.26);
      expect(v.y).toBeGreaterThanOrEqual(-0.001);
      // Stowed at three quarters' size two centimetres up, under the 0.1 m the landing allows.
      expect(v.y * 0.75 + 0.02).toBeLessThan(0.1);
    }
  });

  it('shows its mesh crossing on the diagonal over the top fold', () => {
    const top = cord.filter((v) => v.y > 0.05);
    expect(top.length).toBeGreaterThan(200);
    // Cords cross both ways: some run up to the right, some down.
    const spread = (v: Vertex) => v.x - v.z * 1.3;
    expect(new Set(top.map((v) => Math.round(spread(v) * 20))).size).toBeGreaterThan(15);
  });

  it('carries floats along the back and stones along the front', () => {
    expect(
      clusters(
        floats.map((v) => v.x),
        0.05,
      ),
    ).toBe(4);
    for (const v of floats) expect(v.z).toBeLessThan(-0.15);
    expect(
      clusters(
        sinkers.map((v) => v.x),
        0.04,
      ),
    ).toBe(5);
    for (const v of sinkers) expect(v.z).toBeGreaterThan(0.18);
  });

  it('both are built by the crops kit', () => {
    for (const id of ['bread_bundle', 'net_folded']) {
      expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
        new RegExp(`'--crops': \\[[^\\]]*'${id}'`),
      );
      expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(
        new RegExp(`^def ${id}\\(\\):`, 'm'),
      );
    }
  });
});
