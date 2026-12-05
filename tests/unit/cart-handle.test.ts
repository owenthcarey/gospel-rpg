import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const handle = modelVertices('cart_handle');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
const isIron = (v: Vertex) => {
  const [r, g, b] = tone(v);
  return Math.max(r, g, b) < 0.24 && Math.max(r, g, b) - Math.min(r, g, b) < 0.04;
};
// Game z is Blender's -y: the grip is toward +z, the ends that fit the cart toward -z.
const grip = handle.filter((v) => v.z > 0.6);
const ends = handle.filter((v) => v.z < -0.5);

/**
 * The handcart's handle, borrowed from the bakehouse, was three sticks bent into a U. It is two
 * ash shafts tapering to the grip, a crossbar between them there worn pale in its middle, a
 * thinner stretcher lashed across nearer the cart, and squared ends bound with iron, a peg hole
 * through each, where they fit the cart's bed. It lies on the bakehouse floor, where it floated.
 */
describe('The handcart handle is shafts, a grip and iron-bound ends', () => {
  it('keeps the first handle’s reach', () => {
    for (const v of handle) {
      expect(Math.abs(v.x)).toBeLessThan(0.4);
      expect(Math.abs(v.z)).toBeLessThan(0.7);
      expect(Math.abs(v.y)).toBeLessThan(0.06);
    }
  });

  it('wears its grip pale in the middle, where it is pulled', () => {
    const light = (vs: Vertex[]) => Math.max(...vs.map((v) => tone(v)[0]));
    // The worn sleeve runs .2 either side of the middle; the bar runs on to the shafts.
    const middle = grip.filter((v) => Math.abs(v.x) < 0.21);
    const sides = grip.filter((v) => Math.abs(v.x) > 0.3);
    expect(light(middle)).toBeGreaterThan(light(sides) + 0.05);
  });

  it('binds the ends that fit the cart with iron, squared and pegged', () => {
    for (const side of [-1, 1]) {
      const end = ends.filter((v) => Math.sign(v.x) === side);
      expect(end.filter(isIron).length).toBeGreaterThan(8);
      expect(end.some((v) => Math.max(...tone(v)) < 0.14)).toBe(true);
    }
  });

  it('lies on the bakehouse floor', () => {
    const scene = readFileSync('src/scene/actors/neighborhood.ts', 'utf8');
    const y = Number(/id === 'handle' \? ([\d.]+) :/.exec(scene)?.[1]);
    // The shelf sets it at .72 of its size.
    const lowest = y + 0.72 * Math.min(...handle.map((v) => v.y));
    expect(lowest).toBeGreaterThanOrEqual(-0.001);
    expect(lowest).toBeLessThan(0.01);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/cart_handle.glb').length).toBeLessThan(12000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'cart_handle'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def cart_handle\(\):/m);
  });
});
