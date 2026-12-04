import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const gate = modelVertices('town_gate');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
const isJoint = (v: Vertex) => Math.max(...tone(v)) < 0.2;

/**
 * Nain's gate was two plastered towers with pale bricks set on their faces, which read as a
 * toy fort. Its towers are dressed limestone laid in courses over dark joints on a footing of
 * basalt, with a string course under a parapet of merlons, and an arch of wedge stones between
 * them. The towers and the opening keep the first gate's places, so its obstacles still fit.
 */
describe('Nain’s gate is built of coursed stone round an arch', () => {
  it('keeps the first gate’s towers, opening and height', () => {
    for (const v of gate) {
      expect(Math.abs(v.x)).toBeLessThan(5.39);
      // The open doors stand out to 1.17 on the near side, as the first gate's did.
      expect(Math.abs(v.z)).toBeLessThan(1.18);
      expect(v.y).toBeGreaterThan(-0.04);
      expect(v.y).toBeLessThan(4.1);
    }
    // Nothing stands in the opening below the arch but the doors swung back against the towers.
    const opening = gate.filter((v) => Math.abs(v.x) < 1.3 && v.y < 2.2);
    expect(opening).toEqual([]);
  });

  it('lays each tower in many courses of blocks over dark joints', () => {
    for (const side of [-1, 1]) {
      const face = gate.filter(
        (v) => v.x * side > 1.6 && v.z < -0.99 && v.y > 1 && v.y < 3.4 && !isJoint(v),
      );
      expect(new Set(face.map((v) => Math.round(v.y * 50))).size).toBeGreaterThan(10);
      expect(new Set(face.map((v) => tone(v).join(','))).size).toBeGreaterThanOrEqual(3);
      expect(gate.filter((v) => isJoint(v) && v.x * side > 1.6).length).toBeGreaterThan(8);
    }
  });

  it('springs an arch of wedge stones between the towers, under a parapet of merlons', () => {
    const arch = gate.filter((v) => Math.abs(v.x) < 1.9 && v.y > 2.25 && v.y < 3.45);
    const heights = arch.map((v) => v.y);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.8);
    const merlons = gate.filter((v) => v.y > 3.95);
    expect(new Set(merlons.map((v) => Math.round(v.x / 0.75))).size).toBeGreaterThan(10);
  });

  it('is built by the walls kit, and is lighter than the first', () => {
    expect(readFileSync('public/assets/models/town_gate.glb').length).toBeLessThan(159184);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--walls': \[[^\]]*'town_gate'/);
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def town_gate\(\):/m);
  });
});
