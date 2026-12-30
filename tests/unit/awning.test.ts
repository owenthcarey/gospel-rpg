import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { buildings } from '../../src/content/region';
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

/** They had been hung for thicker houses, and stood off the walls by a hand and a half. */
describe('What is built onto a house touches it', () => {
  const inside = 0.03;
  it.each(['capernaum', 'capernaum-lanes', 'nain-gate'] as const)('in %s', (region) => {
    const placed = [
      ...(campaignLayout(region)?.decor ?? buildings),
      ...(capernaumScenery[region] ?? []),
    ];
    const frames = placed.filter((p) => p.asset === 'doorway');
    const built = [...frames, ...placed.filter((p) => p.asset === 'door_awning')];
    expect(built.length).toBeGreaterThanOrEqual(2);
    for (const piece of built) {
      const house = placed.find(
        (p) =>
          p.asset.startsWith('house') &&
          Math.abs(p.x - piece.x) < 0.5 &&
          Math.abs(p.z - piece.z) < 3.5,
      )!;
      const size = house.scale ?? 1,
        out = Math.sign(piece.z - house.z);
      // Distances out from the house's middle, on the side the door is.
      const wall = (house.asset === 'house_large' ? 2 : 1.6) * size;
      const frame = piece.asset === 'door_awning' && frames.find((f) => f.x === piece.x);
      const face = frame ? Math.abs(frame.z - house.z) + 0.19 : wall;
      const back = Math.min(...modelVertices(piece.asset).map((v) => v.z));
      const from = Math.abs(piece.z - house.z) + back;
      expect(from, `${piece.asset} ${piece.x},${piece.z}`).toBeLessThan(face + inside);
      // An awning's rail lies on the wall rather than in it; a frame is let into it by half.
      if (piece.asset === 'door_awning') expect(from).toBeGreaterThan(face - 0.12);
      else expect(out * (piece.z - house.z) + 0.19).toBeGreaterThan(wall);
      // A door frame stands between the windows either side of the door.
      if (piece.asset === 'doorway')
        expect(1.52 * ((piece as { scaleX?: number }).scaleX ?? 1)).toBeLessThan(
          (4.7 * 0.32 - 0.24) * size,
        );
    }
  });
});
