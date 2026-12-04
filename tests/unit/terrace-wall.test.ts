import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const wall = modelVertices('terrace_wall');
const shade = (v: (typeof wall)[number]) =>
  v.color
    .slice(0, 3)
    .map((c) => c.toFixed(2))
    .join();

/**
 * The terrace wall on the road was twenty-four bevelled blocks laid in three rows like bricks,
 * which cost more than a house; it is field stones laid as the low walls are.
 */
describe('The terrace wall is field stones under flat capstones', () => {
  it('keeps the first one’s length, thickness and height', () => {
    for (const v of wall) {
      expect(Math.abs(v.x)).toBeLessThan(3.1);
      expect(Math.abs(v.z)).toBeLessThan(0.27);
      expect(v.y).toBeLessThan(0.85);
    }
  });

  it('is laid in stones of more than one shade, breaking joint up its face', () => {
    const face = wall.filter((v) => v.z < -0.2 && v.y > 0 && v.y < 0.72);
    expect(new Set(face.map(shade)).size).toBeGreaterThan(3);
    // Stone ends at many places along each course, not at a brick's regular spacing.
    const ends = new Set(face.map((v) => Math.round(v.x * 10)));
    expect(ends.size).toBeGreaterThan(30);
  });

  it('costs less than the first, and is built by the walls kit', () => {
    expect(readFileSync('public/assets/models/terrace_wall.glb').length).toBeLessThan(69764);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--walls': \[[^\]]*'terrace_wall'/,
    );
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def terrace_wall\(\):/m);
  });
});
