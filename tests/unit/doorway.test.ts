import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelParts, modelVertices } from '../helpers/glb';

const doorway = modelVertices('doorway');
const basalt = (v: (typeof doorway)[number]) => v.color[0] < 0.4 && v.color[2] > v.color[0] * 0.8;
const wood = (v: (typeof doorway)[number]) => v.color[0] > v.color[2] * 2 && v.color[0] < 0.35;

/**
 * The doorway was two plain plaster posts under a slab of pale wood three metres long and 0.7 m
 * deep, which, set against a house front in the lanes, read as a blank sign over the door.
 */
describe('The doorway is a gateway dressed in basalt under a lintel of poles', () => {
  it('keeps the first one’s frame and its opening clear to walk through', () => {
    for (const v of doorway) {
      expect(Math.abs(v.x)).toBeLessThan(1.6);
      expect(Math.abs(v.z)).toBeLessThan(0.22);
      expect(v.y).toBeLessThan(3);
      if (v.y < 2.3) expect(Math.abs(v.x)).toBeGreaterThanOrEqual(0.7 - 1e-6);
    }
  });

  it('is dressed in basalt up both sides of the opening', () => {
    for (const side of [-1, 1]) {
      const quoins = doorway.filter(
        (v) => basalt(v) && Math.sign(v.x) === side && Math.abs(v.x) < 1.1 && v.y > 0.3,
      );
      expect(new Set(quoins.map((v) => Math.round(v.y * 10))).size).toBeGreaterThan(5);
    }
  });

  it('is spanned by poles whose ends stand out past the jambs', () => {
    const ends = doorway.filter((v) => wood(v) && Math.abs(v.x) > 1.5);
    expect(ends.length).toBeGreaterThan(0);
    for (const v of ends) expect(v.y).toBeGreaterThan(2.2);
  });

  it('carries all that spans the opening in a part of its own, to put away with a cut wall', () => {
    const parts = modelParts('doorway');
    expect([...parts.keys()].sort()).toEqual(['doorway', 'doorway_head']);
    for (const v of parts.get('doorway_head')!) expect(v.y).toBeGreaterThan(2.3);
    expect(parts.get('doorway')!.every((v) => Math.abs(v.x) >= 0.7 - 1e-6)).toBe(true);
  });

  it('is built by the walls kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--walls': \[[^\]]*'doorway'/);
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def doorway\(\):/m);
  });
});
