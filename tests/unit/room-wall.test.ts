import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const wall = modelVertices('room_wall');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
// Basalt is a cool grey; the plaster is warm, a tan of several shades.
const basalt = wall.filter((v) => {
  const [r, g, b] = tone(v);
  return Math.abs(r - g) < 0.04 && Math.abs(g - b) < 0.06 && r > 0.15;
});
const plaster = wall.filter((v) => {
  const [r, , b] = tone(v);
  return r > 0.45 && r > b * 1.4;
});

/**
 * The walls of the gathering house, the bakehouse and the house the roof is dug through were
 * smooth plastered boxes, which read as plasterboard. A room's wall is field stones along its
 * foot under mud plaster laid on in patches, with a timber band and pegs.
 */
describe('A room’s wall is stone below and patched plaster above', () => {
  it('keeps the first wall’s length, height and thickness', () => {
    for (const v of wall) {
      expect(Math.abs(v.x)).toBeLessThan(1.53);
      expect(Math.abs(v.z)).toBeLessThan(0.26);
      expect(v.y).toBeGreaterThanOrEqual(0);
      expect(v.y).toBeLessThanOrEqual(3.0001);
    }
    expect(Math.max(...wall.map((v) => v.y))).toBeGreaterThan(2.97);
  });

  it('lays coursed basalt along its foot on both faces, and plaster above it', () => {
    for (const face of [-1, 1]) {
      const stones = basalt.filter((v) => v.z * face > 0.15 && v.y < 0.95);
      expect(stones.length).toBeGreaterThan(60);
      // Stones of many lengths: their ends fall at many places along the wall.
      expect(new Set(stones.map((v) => Math.round(v.x * 20))).size).toBeGreaterThan(15);
      expect(plaster.filter((v) => v.z * face > 0.15 && v.y > 1).length).toBeGreaterThan(30);
    }
    expect(basalt.filter((v) => v.y > 1).length).toBe(0);
  });

  it('plasters in patches of more than one shade, their seams wandering', () => {
    const shades = new Set(
      plaster.map((v) =>
        tone(v)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThanOrEqual(3);
    const seams = plaster.filter((v) => v.y > 1 && v.y < 2.8 && Math.abs(v.x) < 1.4);
    expect(new Set(seams.map((v) => v.x.toFixed(2))).size).toBeGreaterThan(8);
  });

  it('is built by the walls kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--walls': \[[^\]]*'room_wall'/);
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def room_wall\(\):/m);
  });
});
