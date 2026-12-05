import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const footing = modelVertices('wall_footing');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];

/**
 * The footing laid along Capernaum's house fronts was eight bevelled blocks in two alternating
 * shades, which read as a pale ledge set against the houses' new plinths of field stone. It is
 * the same basalt laid the same way: two courses of field stones over dark joints, under flat
 * stones on top.
 */
describe('The wall footing is basalt field stones, as the houses’ plinths are', () => {
  it('keeps the first footing’s length, depth and height', () => {
    for (const v of footing) {
      expect(Math.abs(v.x)).toBeLessThan(0.86);
      expect(Math.abs(v.z)).toBeLessThan(0.12);
      // Its lowest stones are bedded a little into the ground.
      expect(v.y).toBeGreaterThan(-0.03);
      expect(v.y).toBeLessThan(0.34);
    }
  });

  it('lays grey stones of several shades over dark joints, and is lighter than the first', () => {
    const grey = footing.filter((v) => {
      const [r, g, b] = tone(v);
      return Math.max(r, g, b) - Math.min(r, g, b) < 0.06 && Math.max(r, g, b) < 0.45;
    });
    expect(grey.length / footing.length).toBeGreaterThan(0.9);
    expect(new Set(grey.map((v) => tone(v).join(','))).size).toBeGreaterThanOrEqual(4);
    expect(readFileSync('public/assets/models/wall_footing.glb').length).toBeLessThan(24084);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--walls': \[[^\]]*'wall_footing'/,
    );
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def wall_footing\(\):/m);
  });
});
