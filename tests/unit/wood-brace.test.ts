import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const brace = modelVertices('wood_brace');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
const isDark = (v: Vertex) => Math.max(...tone(v)) < 0.2;
// Game x is Blender's -x: the tenon, at Blender's -x end, is toward +x.
const tenon = brace.filter((v) => v.x > 0.335);
const cleat = brace.filter((v) => v.x < -0.255);

/**
 * The spare brace on the bakehouse shelf was a pale box with a block at one end. It is a
 * length of oak adzed square, its edges chamfered and its faces a shade apart, a tenon cut at
 * one end to fit the bench's leg, a peg hole bored through near it, and a cleat pegged across
 * the other end to bear under the seat. It keeps the first one's length, width and height, as
 * it lies on the shelf and in the traveller's hands.
 */
describe('The spare brace is joinery', () => {
  it('keeps the first brace’s reach and height', () => {
    for (const v of brace) {
      expect(Math.abs(v.x)).toBeLessThan(0.426);
      expect(Math.abs(v.z)).toBeLessThan(0.12);
      expect(v.y).toBeGreaterThanOrEqual(-0.004);
      expect(v.y).toBeLessThan(0.15);
    }
  });

  it('cuts a tenon narrower than the beam at one end, with a peg hole by it', () => {
    expect(tenon.length).toBeGreaterThan(8);
    for (const v of tenon) {
      expect(Math.abs(v.z)).toBeLessThan(0.05);
      expect(v.y).toBeLessThan(0.09);
    }
    const hole = brace.filter(isDark);
    expect(hole.length).toBeGreaterThanOrEqual(7);
    for (const v of hole) expect(v.x).toBeGreaterThan(0.2);
  });

  it('pegs a cleat across the other end, standing above the beam', () => {
    expect(Math.max(...cleat.map((v) => v.y))).toBeGreaterThan(0.14);
    expect(Math.max(...cleat.map((v) => Math.abs(v.z)))).toBeGreaterThan(0.1);
    // The beam between them is lower than the cleat.
    for (const v of brace.filter((v) => Math.abs(v.x) < 0.2)) expect(v.y).toBeLessThan(0.115);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/wood_brace.glb').length).toBeLessThan(11000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'wood_brace'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def wood_brace\(\):/m);
  });
});
