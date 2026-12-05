import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { backdropTerrain, cellBand } from '../../src/scene/presentation/ground';
import { SAND_REACH, shoreline } from '../../src/content/region';

/**
 * Capernaum's beach was painted cell by cell on a 2 m grid, so its inland edge stepped in
 * square jogs, and it stopped on a straight line at the village's north edge, past which the
 * grass ran down into the water.
 */
describe('Capernaum’s beach', () => {
  it('follows the shore in a smooth band, cut along its inland edge', () => {
    // Twice the signed area: positive for the cell's own winding.
    const area = (piece: [number, number][] | undefined) =>
      (piece ?? []).reduce((sum, p, k) => {
        const q = piece![(k + 1) % piece!.length]!;
        return sum + p[0] * q[1] - q[0] * p[1];
      }, 0);
    const line = (edge: readonly [number, number], z: number, pz: number) =>
      edge[0] + ((edge[1] - edge[0]) * (pz - z)) / 2;
    let jogs = 0;
    for (let z = -36; z < 42; z += 2)
      for (let x = -42; x < 12; x += 2) {
        const edge = [shoreline(z), shoreline(z + 2)] as const,
          beach = [edge[0] - SAND_REACH, edge[1] - SAND_REACH] as const,
          inland = [-Infinity, -Infinity] as const;
        const grass = cellBand(x, z, 2, inland, beach),
          sand = cellBand(x, z, 2, beach, edge),
          land = cellBand(x, z, 2, inland, edge);
        for (const piece of [grass, sand]) {
          if (!piece) continue;
          // Each piece keeps the cell's winding and stays inside its own cell.
          expect(area(piece)).toBeGreaterThan(0);
          for (const [px, pz] of piece) {
            expect(px).toBeGreaterThanOrEqual(x - 1e-9);
            expect(px).toBeLessThanOrEqual(x + 2 + 1e-9);
            expect(pz).toBeGreaterThanOrEqual(z - 1e-9);
            expect(pz).toBeLessThanOrEqual(z + 2 + 1e-9);
          }
        }
        // Sand lies between the beach's inland edge and the water's, grass inland of it.
        for (const [px, pz] of sand ?? []) {
          expect(px).toBeGreaterThanOrEqual(line(beach, z, pz) - 1e-9);
          expect(px).toBeLessThanOrEqual(line(edge, z, pz) + 1e-9);
        }
        for (const [px, pz] of grass ?? [])
          expect(px).toBeLessThanOrEqual(line(beach, z, pz) + 1e-9);
        // Together they cover the cell's land once: no gap and no overlap.
        expect(area(grass) + area(sand)).toBeCloseTo(area(land), 9);
        if (grass && sand) jogs++;
      }
    // The sand's inland edge crosses a cell on every row of the beach.
    expect(jogs).toBeGreaterThanOrEqual(39);
    expect(cellBand(-30, 0, 2, [6, 6], [9, 9])).toBeUndefined();
    expect(cellBand(20, 0, 2, [-Infinity, -Infinity], [9, 9])).toBeUndefined();
    expect(readFileSync('src/scene/world.ts', 'utf8')).toMatch(/cellBand\(x, z, 2, from, to\)/);
  });

  it('runs on past the village in the land beyond, up to the water', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const reserve = { minX: -42, maxX: 12, minZ: -36, maxZ: 42 };
    const build = (sand: boolean) =>
      backdropTerrain(scene, {
        reserve,
        size: 280,
        style: 'village',
        water: (p) => p.x > shoreline(p.z) - 0.6,
        ...(sand ? { sand: (p) => p.x > shoreline(p.z) - SAND_REACH } : {}),
      });
    const sandy = (mesh: ReturnType<typeof build>) => {
      const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!,
        colors = mesh.getVerticesData(VertexBuffer.ColorKind)!;
      let beach = 0,
        inland = 0;
      for (let i = 0; i < positions.length / 3; i++) {
        const x = positions[i * 3]!,
          z = positions[i * 3 + 2]!;
        if (z <= reserve.maxZ || z > 70) continue;
        const pale = colors[i * 4]! > 0.6 && colors[i * 4 + 2]! > 0.4;
        const edge = shoreline(z);
        if (x > edge - SAND_REACH + 0.5 && x < edge - 0.6) beach += pale ? 1 : 0;
        else if (x < edge - SAND_REACH - 3) inland += pale ? 1 : 0;
      }
      return { beach, inland };
    };
    // North of the village the strip by the water is sand, and the land behind it is not.
    const north = sandy(build(true));
    expect(north.beach).toBeGreaterThan(10);
    expect(north.inland).toBe(0);
    expect(sandy(build(false)).beach).toBe(0);
    expect(readFileSync('src/scene/world.ts', 'utf8')).toMatch(
      /sand: \(p\) => p\.x > shoreline\(p\.z\) - SAND_REACH/,
    );
    scene.dispose();
    engine.dispose();
  });
});
