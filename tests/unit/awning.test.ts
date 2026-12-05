import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const awning = modelVertices('door_awning');
const ochre = awning.filter((v) => v.color[0] > v.color[1] * 1.8 && v.color[0] > 0.2);
// The front edge of the cloth, over the threshold.
const front = Math.max(...awning.map((v) => v.z));

/**
 * The door awning was five flat boards painted in stripes, tilted on two brackets with a rail
 * across their front. It is a striped cloth on two poles, sagging between them, cut in points.
 */
describe('The door awning is striped cloth laid over two poles', () => {
  it('keeps the first one’s reach out from the wall, its cloth over a grown head', () => {
    for (const v of awning) {
      expect(Math.abs(v.x)).toBeLessThan(0.9);
      expect(v.z).toBeGreaterThan(-0.2);
      expect(v.z).toBeLessThan(0.82);
      expect(v.y).toBeLessThan(2.35);
    }
    for (const v of ochre) expect(v.y).toBeGreaterThan(1.7);
  });

  it('sags between the poles, and hangs in points along its front', () => {
    const edge = (near: (x: number) => boolean) =>
      Math.max(...ochre.filter((v) => v.z > front - 0.1 && near(v.x)).map((v) => v.y));
    const middle = edge((x) => Math.abs(x) < 0.05);
    const corner = edge((x) => Math.abs(x) > 0.8);
    expect(middle).toBeLessThan(corner - 0.05);
    // Each stripe's point drops well below the edge it hangs from.
    expect(Math.min(...ochre.map((v) => v.y))).toBeLessThan(middle - 0.2);
    // The cloth is nailed along the wall higher than it reaches over the threshold.
    expect(Math.max(...ochre.filter((v) => v.z < 0).map((v) => v.y))).toBeGreaterThan(
      corner + 0.15,
    );
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'door_awning'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def door_awning\(\):/m);
  });
});
