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
    expect(readFileSync('public/assets/models/farm_shelter.glb').length).toBeLessThanOrEqual(23000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--walls': \[[^\]]*'farm_shelter'/,
    );
    expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def farm_shelter\(\):/m);
  });
});
