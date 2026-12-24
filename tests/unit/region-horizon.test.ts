import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Ray } from '@babylonjs/core/Culling/ray';
import '@babylonjs/core/Culling/ray';
import { environmentFor } from '../../src/content/environment';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { coastDistance } from '../../src/content/lake/coast';
import { horizonRings, regionHorizon } from '../../src/scene/environment/horizon';
import { crossingBankHeight } from '../../src/scene/presentation/ground';

let engine: NullEngine, scene: Scene;
beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
});
afterEach(() => {
  scene.dispose();
  engine.dispose();
});

const rings = (region: Parameters<typeof environmentFor>[0]) =>
  horizonRings(scene, {
    ...regionHorizon(region)!,
    colors: environmentFor(region).horizon as [string, string, string],
  });

describe('The far hills', () => {
  /** The open lake alone had none: the world stopped at a straight blue edge under bare sky. */
  it('stand round the open lake, wherever the boat’s view turns', () => {
    const { camera } = campaignLayout('galilee-water')!;
    const hills = rings('galilee-water');
    const bare: string[] = [];
    for (const [x, z] of [
      [0, 0],
      [-18, -21],
      [18, 21],
    ] as const)
      for (let turn = 0; turn < 72; turn++) {
        const a = (turn / 72) * Math.PI * 2;
        const beta = 1.32;
        const eye = new Vector3(
          x + camera.max * Math.cos(a) * Math.sin(beta),
          camera.max * Math.cos(beta),
          z + camera.max * Math.sin(a) * Math.sin(beta),
        );
        // Down past the lake's far edge, 80 to 113 m from its middle, onto what lies behind it.
        const behind = new Vector3(-150 * Math.cos(a), 0, -150 * Math.sin(a));
        const ray = new Ray(eye, behind.subtract(eye).normalize(), 270);
        if (!ray.intersectsMesh(hills).hit) bare.push(`${x},${z} turned ${turn * 5}`);
      }
    expect(bare).toEqual([]);
  });

  it('close on themselves, with no slot of sky where the ring ends', () => {
    for (const region of ['capernaum', 'capernaum-lanes', 'nain-gate', 'galilee-water'] as const) {
      const at = rings(region).getVerticesData(VertexBuffer.PositionKind)!;
      const corner = (i: number) => at.slice(i * 3, i * 3 + 3);
      // Four corners to a facet and 56 facets to a ring: near foot, far foot, near top, far top.
      for (let ring = 0; ring < 3; ring++)
        for (const [first, last] of [
          [0, 1],
          [2, 3],
        ] as const) {
          const a = corner(ring * 224 + first),
            b = corner(ring * 224 + 220 + last);
          for (const axis of [0, 1, 2]) expect(b[axis], region).toBeCloseTo(a[axis]!, 3);
        }
    }
  });
});

describe('The crossing’s banks', () => {
  /** They ended in cliffs a meter above the lake, and in a second beach under the hills. */
  it('come down to the water at each end, and run on to the hills behind', () => {
    let ends = 0;
    for (const side of [-1, 1])
      for (let x = 20; x <= 88; x += 1) {
        for (let z = -55; z <= 55; z += 0.5) {
          const p = { x: x * side, z };
          if (coastDistance('galilee-water', p)! <= 0) continue;
          expect(crossingBankHeight(p), `${p.x},${z}`).toBeLessThanOrEqual(-0.04);
          if (Math.abs(z) > 50) ends++;
        }
        for (let z = -40; z <= 40; z += 1)
          if (x > 24)
            expect(crossingBankHeight({ x: x * side, z }), `${x},${z}`).toBeGreaterThan(0);
      }
    expect(ends).toBeGreaterThan(200);
  });
});
