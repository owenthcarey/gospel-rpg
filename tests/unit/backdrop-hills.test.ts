import { expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { backdropTerrain, cornerColor } from '../../src/scene/presentation/ground';

/**
 * The hills past a region's own ground were given a tone to each facet, and began in hard dark
 * bands across the smooth grass: at Nain, inside the town's own wall.
 */
it('the hills are lit smoothly, so that neighboring facets meet in one tone', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const hills = backdropTerrain(scene, {
      reserve: { minX: -24, maxX: 24, minZ: -24, maxZ: 24 },
      size: 120,
      style: 'dry',
    });
    const at = hills.getVerticesData(VertexBuffer.PositionKind)!;
    const lit = hills.getVerticesData(VertexBuffer.NormalKind)!;
    const corners = new Map<string, number[]>();
    let sloped = 0,
      edge = 0;
    for (const i of hills.getIndices()!) {
      const place = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]].join();
      const normal = [lit[i * 3]!, lit[i * 3 + 1]!, lit[i * 3 + 2]!];
      const met = corners.get(place);
      if (!met) corners.set(place, normal);
      else for (const axis of [0, 1, 2]) expect(met[axis]).toBeCloseTo(normal[axis]!, 5);
      // Lit from above, as ground is.
      expect(normal[1]).toBeGreaterThan(0.3);
      if (normal[1]! < 0.98) sloped++;
      // Along the region's edge they are lit as its own level ground, which they meet there.
      if (Math.max(Math.abs(at[i * 3]!), Math.abs(at[i * 3 + 2]!)) === 24) {
        expect(normal[1]).toBeCloseTo(1, 5);
        edge++;
      }
    }
    expect(sloped).toBeGreaterThan(100);
    expect(edge).toBeGreaterThan(60);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it('the floor’s paint eases into the hills’ along the edge where they meet', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const reserve = { minX: -24, maxX: 24, minZ: -24, maxZ: 24 };
    const hills = backdropTerrain(scene, { reserve, size: 120, style: 'dry' });
    const at = hills.getVerticesData(VertexBuffer.PositionKind)!;
    const paint = hills.getVerticesData(VertexBuffer.ColorKind)!;
    const south = new Map<number, number[]>();
    for (let i = 0; i < at.length / 3; i++)
      if (at[i * 3 + 2] === -24)
        south.set(
          at[i * 3]!,
          [0, 1, 2].map((k) => paint[i * 4 + k]!),
        );
    for (let x = -24; x < 24; x++) {
      const from = Math.floor(x / 3) * 3,
        t = (x - from) / 3;
      const color = cornerColor({ x, z: -24 }, 'dry', reserve).asArray();
      south.get(from)!.forEach((a, k) => {
        expect(color[k], String(x)).toBeCloseTo(a + (south.get(from + 3)![k]! - a) * t, 5);
      });
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
