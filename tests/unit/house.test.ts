import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
const isDark = (v: Vertex) => Math.max(...tone(v)) < 0.2;
// Basalt is grey, a little green: none of its channels is much above the others.
const isBasalt = (v: Vertex) => {
  const [r, g, b] = tone(v);
  return Math.max(r, g, b) < 0.45 && Math.max(r, g, b) - Math.min(r, g, b) < 0.06 && !isDark(v);
};

const HOUSES = [
  { id: 'house', w: 3.7, d: 3.2, h: 2.65, bytes: 188340 },
  { id: 'house_large', w: 4.7, d: 4, h: 3.3, bytes: 238460 },
] as const;

/**
 * The town's houses were plastered boxes with a few stones set in their faces, under flat roofs
 * striped with reeds that read as planks. Each is mud plaster laid in patches over a plinth of
 * basalt field stones, with sandstone at its corners, a plank door under a heavy lintel, barred
 * windows, beam ends under a parapet, a spout for the rain, and a roof of packed mud with a jar
 * and a rolled mat on it. They keep the first houses' footprints, heights and doors, and, drawn
 * as flat faces where the first were bevelled boxes, cost every town far less.
 */
describe.each(HOUSES)(
  'The $id is plaster over stone under a mud roof',
  ({ id, w, d, h, bytes }) => {
    const house = modelVertices(id);
    // Game z is Blender's -y: the door's face is toward +z.
    const front = d / 2;

    it('keeps the first house’s footprint and height', () => {
      for (const v of house) {
        expect(Math.abs(v.x)).toBeLessThan(w / 2 + 0.46);
        expect(Math.abs(v.z)).toBeLessThan(front + 0.56);
        expect(v.y).toBeGreaterThan(-0.03);
      }
      const parapet = house.filter(
        (v) => Math.abs(v.x) > w / 2 - 0.2 && Math.abs(v.x) <= w / 2 + 0.03,
      );
      expect(Math.max(...parapet.map((v) => v.y))).toBeCloseTo(h + 0.5, 1);
    });

    it('opens a door in the middle of its front, with a step before it', () => {
      const opening = house.filter(
        (v) => isDark(v) && Math.abs(v.z - front - 0.008) < 0.003 && Math.abs(v.x) < 0.42,
      );
      expect(opening.length).toBeGreaterThan(3);
      expect(Math.max(...opening.map((v) => v.y))).toBeCloseTo(1.55, 2);
      const step = house.filter((v) => v.z > front + 0.3 && Math.abs(v.x) < 0.6);
      expect(step.length).toBeGreaterThan(8);
      for (const v of step) expect(v.y).toBeLessThan(0.15);
    });

    it('leaves no gap between the door and the plinth either side of it', () => {
      // The plinth stops 45 cm from the middle and the opening 41, and the grass showed between.
      for (const side of [-1, 1]) {
        const jamb = house.filter(
          (v) => isDark(v) && Math.abs(v.z - front - 0.008) < 0.003 && v.x * side > 0.452,
        );
        expect(Math.min(...jamb.map((v) => v.y))).toBeLessThan(0.01);
        expect(Math.max(...jamb.filter((v) => v.x * side < 0.47).map((v) => v.y))).toBeGreaterThan(
          0.49,
        );
      }
    });

    it('stands on a plinth of basalt all round', () => {
      const plinth = house.filter((v) => isBasalt(v) && v.y < 0.52);
      for (const inFace of [
        (v: Vertex) => v.z > front,
        (v: Vertex) => v.z < -front,
        (v: Vertex) => v.x > w / 2,
        (v: Vertex) => v.x < -w / 2,
      ])
        expect(plinth.filter(inFace).length).toBeGreaterThan(20);
    });

    it('is roofed with mud inside its parapet, and the roof’s beams show at its walls', () => {
      const roof = house.filter(
        (v) =>
          Math.abs(v.y - h - 0.12) < 0.015 &&
          Math.abs(v.x) < w / 2 - 0.2 &&
          Math.abs(v.z) < d / 2 - 0.2,
      );
      expect(roof.length).toBeGreaterThan(20);
      const beams = house.filter((v) => Math.abs(v.z) > front + 0.2 && v.y > h - 0.2 && v.y < h);
      expect(beams.length).toBeGreaterThan(16);
    });

    it('costs far less than the first one, and is built by the walls kit', () => {
      expect(readFileSync(`public/assets/models/${id}.glb`).length).toBeLessThan(bytes * 0.6);
      expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
        new RegExp(`'--walls': \\[[^\\]]*'${id}'`),
      );
    });
  },
);

describe('The large house has a room on its roof', () => {
  it('raises a room with a window above the roof’s mud', () => {
    const house = modelVertices('house_large');
    const upper = house.filter((v) => v.y > 3.3 + 0.6);
    expect(upper.length).toBeGreaterThan(50);
    expect(Math.max(...house.map((v) => v.y))).toBeGreaterThan(3.3 + 1.2);
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(
      /^def house\(w, d, h, large\):/m,
    );
  });
});
