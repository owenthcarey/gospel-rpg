import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const oar = modelVertices('oar');

/**
 * The oar was a thin stick with a small square board at its end. It is a round loom tapering
 * from a worn grip to a broad blade ridged down its middle, with a leather sleeve where it rides
 * the thole. The rower's hands hold it at its grip, so its loom keeps the first one's line.
 */
describe('The oar has a loom, a sleeve and a broad ridged blade', () => {
  it('lies along the first oar’s line, its grip where the hands hold it', () => {
    for (const v of oar) {
      expect(Math.abs(v.x)).toBeLessThan(0.115);
      expect(Math.abs(v.y)).toBeLessThan(0.05);
      // Game z is Blender's -y: the grip is toward -z and the blade toward +z.
      expect(v.z).toBeGreaterThan(-1.11);
      expect(v.z).toBeLessThan(1.67);
    }
    expect(oar.some((v) => v.z < -1.09)).toBe(true);
  });

  it('broadens into a blade much wider than its loom, ridged and thin at its edges', () => {
    const blade = oar.filter((v) => v.z > 1.03);
    expect(Math.max(...blade.map((v) => Math.abs(v.x)))).toBeGreaterThan(0.1);
    const loom = oar.filter((v) => v.z > -0.8 && v.z < 0.9 && Math.abs(v.z + 0.42) > 0.15);
    expect(Math.max(...loom.map((v) => Math.abs(v.x)))).toBeLessThan(0.04);
    const ridge = blade.filter((v) => Math.abs(v.x) < 0.001);
    const edge = blade.filter((v) => Math.abs(v.x) > 0.06);
    expect(Math.max(...ridge.map((v) => Math.abs(v.y)))).toBeGreaterThan(0.015);
    for (const v of edge) expect(Math.abs(v.y)).toBeLessThan(0.008);
  });

  it('wears a leather sleeve where it rides the thole', () => {
    const sleeve = oar.filter((v) => Math.hypot(v.x, v.y) > 0.039 && v.z < 0);
    expect(sleeve.length).toBeGreaterThan(10);
    for (const v of sleeve) {
      expect(v.z).toBeGreaterThan(-0.55);
      expect(v.z).toBeLessThan(-0.29);
    }
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(/'--crops': \[[^\]]*'oar'/);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def oar\(\):/m);
  });
});
