import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const shelter = modelVertices('farm_shelter');
const roof = shelter.filter((v) => v.y > 2.6);
const post = (v: (typeof shelter)[number]) =>
  Math.abs(Math.abs(v.x) - 2.4) < 0.2 && Math.abs(Math.abs(v.z) - 1.6) < 0.2;

/**
 * The field shelter at the farm, by the lake and in the cove was a striped board on four posts
 * over a grey slab, though its Examine called it poles and branches. It is poles and branches.
 */
describe('The field shelter is poles and branches over a low stone wall', () => {
  it('stands on the first one’s four posts, open in front, with its roof as high', () => {
    expect(Math.max(...shelter.map((v) => v.y))).toBeGreaterThan(2.65);
    expect(Math.max(...shelter.map((v) => v.y))).toBeLessThan(2.9);
    // Between the wall and the roof there is nothing but the posts: the traveler walks under it.
    for (const v of shelter.filter((v) => v.y > 1.25 && v.y < 2.4)) expect(post(v)).toBe(true);
    // The wall stands along the farm's northern edge (+Z), leaving the southern side open.
    const wall = shelter.filter((v) => v.y > 0.1 && v.y < 1.1 && !post(v));
    expect(wall.length).toBeGreaterThan(0);
    for (const v of wall.filter((v) => Math.abs(v.x) < 2.2)) expect(v.z).toBeGreaterThan(1.3);
  });

  it('is laid in stones on both faces of its wall and at both ends', () => {
    // The back was one plain slab, near black in its own shade wherever the camera was turned.
    const shades = (side: typeof shelter) =>
      new Set(
        side.map((v) =>
          v.color
            .slice(0, 3)
            .map((c) => c.toFixed(2))
            .join(),
        ),
      ).size;
    const low = shelter.filter((v) => v.y > 0.005 && v.y < 1.12 && Math.abs(v.x) < 2.6);
    for (const face of [
      low.filter((v) => v.z > 1.77 && Math.abs(v.x) < 2.505),
      low.filter((v) => v.z < 1.43 && v.z > 1.4),
    ]) {
      // Three courses of at least five stones, four corners to each.
      expect(face.length / 4).toBeGreaterThanOrEqual(15);
      expect(shades(face)).toBeGreaterThanOrEqual(3);
    }
    for (const end of [-1, 1]) {
      const stones = low.filter((v) => v.x * end > 2.505 && v.z > 1.4);
      expect(stones.length / 4).toBe(3);
    }
  });

  it('is roofed with cut palm fronds on brushwood, in dry and green shades', () => {
    // Every leaflet is its own small triangle on the roof.
    expect(roof.length / 3).toBeGreaterThan(100);
    const shades = new Set(
      roof.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThan(3);
    expect(roof.some((v) => v.color[1] > v.color[0])).toBe(true);
  });

  it('fits what the farm has left, and is built by the walls kit', () => {
    expect(readFileSync('public/assets/models/farm_shelter.glb').length).toBeLessThanOrEqual(26500);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--walls': \[[^\]]*'farm_shelter'/,
    );
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def farm_shelter\(\):/m);
  });
});
