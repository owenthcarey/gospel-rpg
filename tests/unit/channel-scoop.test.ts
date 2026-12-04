import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const scoop = modelVertices('channel_scoop');

/**
 * The scoop for clearing the spring's channel was a flat box with two sides and a stick, which
 * read as a tray. It is a shallow bowl carved from one piece of wood, darker and wet inside, on a
 * long round handle along the same line, lying where the first one lay on the rack.
 */
describe('The channel scoop is a carved wooden bowl on a handle', () => {
  it('keeps the first scoop’s reach, lying low', () => {
    for (const v of scoop) {
      expect(Math.abs(v.x)).toBeLessThan(0.17);
      // Game z is Blender's -y: the handle reaches toward -z.
      expect(v.z).toBeGreaterThan(-0.75);
      expect(v.z).toBeLessThan(0.22);
      expect(v.y).toBeGreaterThan(-0.005);
      expect(v.y).toBeLessThan(0.17);
    }
    expect(Math.min(...scoop.map((v) => v.z))).toBeLessThan(-0.7);
  });

  it('is hollow, its floor low inside a raised lip', () => {
    const lip = scoop.filter((v) => Math.abs(v.y - 0.12) < 0.002 && Math.abs(v.z) < 0.22);
    expect(lip.length).toBeGreaterThan(9);
    // Inside the lip there is nothing higher than the floor and the silt on it.
    // The handle is set into the bowl's back, toward -z, so the inside is judged short of it.
    const inside = scoop.filter((v) => Math.hypot(v.x / 0.1, v.z / 0.12) < 1);
    expect(inside.length).toBeGreaterThan(5);
    for (const v of inside) expect(v.y).toBeLessThan(0.07);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'channel_scoop'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def channel_scoop\(\):/m);
  });
});
