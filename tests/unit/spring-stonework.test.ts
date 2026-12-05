import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
const isOchre = (v: Vertex) => {
  const [r, g, b] = tone(v);
  return r > g * 1.4 && b < r * 0.35;
};
const isJoint = (v: Vertex) => Math.max(...tone(v)) < 0.25;
const shades = (vs: Vertex[]) =>
  new Set(vs.filter((v) => !isOchre(v) && !isJoint(v) && v.y > 0.2).map((v) => tone(v).join(',')));
const straight = modelVertices('channel_straight');
const bend = modelVertices('channel_bend');
const basin = modelVertices('water_basin');

/**
 * The spring's channels and basins were smooth pale boxes, which read as poured concrete. Each
 * is laid in dressed limestone blocks of their own lengths and shades over dark joints, on a
 * bed of damp flags. The puzzle turns the channels and the water lies in their beds, so each
 * bed, wall and ochre band stays where the first one was.
 */
describe('The spring runs in channels of dressed stone', () => {
  it('keeps each piece’s footprint and wall height', () => {
    for (const [vs, x, z, y] of [
      [straight, 0.42, 1.01, 0.35],
      [bend, 1.01, 1.01, 0.35],
      [basin, 1.11, 0.79, 0.49],
    ] as const)
      for (const v of vs) {
        expect(Math.abs(v.x)).toBeLessThan(x);
        expect(Math.abs(v.z)).toBeLessThan(z);
        expect(v.y).toBeGreaterThan(-0.03);
        expect(v.y).toBeLessThan(y);
      }
  });

  it('leaves each bed open and low, where the water lies', () => {
    // The channel's bed lies under the water drawn at .145; the basin's under its water at .168.
    for (const v of straight.filter((v) => Math.abs(v.x) < 0.28)) expect(v.y).toBeLessThan(0.13);
    for (const v of bend.filter((v) => Math.abs(v.x) < 0.28 && v.z > -0.28))
      expect(v.y).toBeLessThan(0.13);
    for (const v of bend.filter((v) => Math.abs(v.z) < 0.28 && v.x < -0.28))
      expect(v.y).toBeLessThan(0.13);
    for (const v of basin.filter((v) => Math.abs(v.x) < 0.6 && Math.abs(v.z) < 0.6))
      expect(v.y).toBeLessThan(0.17);
  });

  it('lays its walls in blocks of many shades over dark joints', () => {
    for (const vs of [straight, bend, basin]) {
      expect(shades(vs).size).toBeGreaterThanOrEqual(3);
      expect(vs.filter(isJoint).length).toBeGreaterThan(8);
    }
  });

  it('keeps the ochre band at every open end', () => {
    // Game x and z are Blender's -x and -y.
    const ends = (vs: Vertex[]) => vs.filter(isOchre);
    expect(ends(straight).some((v) => v.z > 0.8)).toBe(true);
    expect(ends(straight).some((v) => v.z < -0.8)).toBe(true);
    expect(ends(bend).some((v) => v.z > 0.8 && Math.abs(v.x) < 0.3)).toBe(true);
    expect(ends(bend).some((v) => v.x < -0.8 && Math.abs(v.z) < 0.3)).toBe(true);
    expect(ends(basin).every((v) => v.x > 0.85)).toBe(true);
    expect(ends(basin).length).toBeGreaterThan(0);
  });

  it('are built by the walls kit', () => {
    for (const id of ['channel_straight', 'channel_bend', 'water_basin'])
      expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
        new RegExp(`'--walls': \\[[^\\]]*'${id}'`),
      );
    const kit = readFileSync('tools/blender/walls.py', 'utf8');
    expect(kit).toMatch(/^def channel\(shape\):/m);
    expect(kit).toMatch(/^def water_basin\(\):/m);
  });
});
