import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const isFloat = (v: Vertex) => {
  const [r, g, b] = v.color as [number, number, number];
  return r > g * 1.4 && b < r * 0.35;
};
const isSilver = (v: Vertex) => Math.min(...v.color.slice(0, 3)) > 0.55;
const isDark = (v: Vertex) => Math.max(...v.color.slice(0, 3)) < 0.25;
/** Which of `parts` slices of the circle a point lies in, seen from above. */
const slice = (v: Vertex, parts: number) =>
  Math.floor(((Math.atan2(v.z, v.x) + Math.PI) / (2 * Math.PI)) * parts) % parts;
/** Separate pieces round the rim, counted by the gaps between them in angle. */
const pieces = (vs: Vertex[], gap: number) => {
  const angles = vs.map((v) => Math.atan2(v.z, v.x)).sort((a, b) => a - b);
  const breaks = angles.filter((a, i) => i > 0 && a - angles[i - 1]! > gap).length;
  const wraps = angles[0]! + 2 * Math.PI - angles[angles.length - 1]! > gap;
  return wraps ? breaks + 1 : Math.max(breaks, 1);
};

const cast = modelVertices('net_cast');
const full = modelVertices('net_full');

/**
 * The nets let down from Simon's boat were plain lathed cones and bowls of cord, and the cast
 * net's floats were too small to show above the water. The cast net rides on a ring of cork
 * floats with its mesh drawn down to a point; the full net is the catch itself, a dark mass
 * with silver fish pressed flat against the mesh and heaped over the mouth.
 */
describe('The cast net rides on a ring of floats', () => {
  it('keeps the first net’s reach, hanging below the water', () => {
    for (const v of cast) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(1.15);
      expect(v.y).toBeGreaterThan(-0.97);
      expect(v.y).toBeLessThan(0.1);
    }
    // Its mesh narrows to a point at the bottom.
    const deep = cast.filter((v) => v.y < -0.9);
    expect(Math.max(...deep.map((v) => Math.hypot(v.x, v.z)))).toBeLessThan(0.4);
  });

  it('strings its floats all round the rim, standing clear of the water', () => {
    const floats = cast.filter(isFloat);
    expect(pieces(floats, 0.15)).toBeGreaterThanOrEqual(10);
    for (const v of floats) expect(Math.hypot(v.x, v.z)).toBeGreaterThan(0.95);
    expect(Math.max(...floats.map((v) => v.y))).toBeGreaterThan(0.07);
  });
});

describe('The full net is heavy with silver fish', () => {
  it('keeps the first net’s girth and depth', () => {
    for (const v of full) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.8);
      expect(v.y).toBeGreaterThanOrEqual(-1.16);
      expect(v.y).toBeLessThan(0.25);
    }
  });

  it('presses silver fish against the dark catch all round its sides', () => {
    expect(full.filter(isDark).length).toBeGreaterThan(100);
    const sides = full.filter((v) => isSilver(v) && v.y < -0.15 && v.y > -1);
    expect(sides.length).toBeGreaterThan(250);
    expect(new Set(sides.map((v) => slice(v, 12))).size).toBe(12);
  });

  it('heaps more over its mouth, inside the headrope and its floats', () => {
    const heap = full.filter((v) => isSilver(v) && v.y > 0.05);
    expect(heap.length).toBeGreaterThan(100);
    expect(new Set(heap.map((v) => slice(v, 6))).size).toBe(6);
    expect(pieces(full.filter(isFloat), 0.3)).toBe(6);
  });

  it('both are built by the crops kit', () => {
    for (const id of ['net_cast', 'net_full']) {
      expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
        new RegExp(`'--crops': \\[[^\\]]*'${id}'`),
      );
      expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(
        new RegExp(`^def ${id}\\(\\):`, 'm'),
      );
    }
  });
});
