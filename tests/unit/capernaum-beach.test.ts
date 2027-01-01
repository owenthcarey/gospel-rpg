import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import {
  backdropTerrain,
  cellBand,
  shoreGround,
  shorelineBank,
} from '../../src/scene/presentation/ground';
import { SAND_REACH, shoreline } from '../../src/content/region';
import { villageWays } from '../../src/content/ways';
import { BANK_FALL, REEDS_OUT, bankReach } from '../../src/content/lake/coast';
import { VILLAGE_WATER } from '../../src/content/lake/hulls';
import { shoreDetails } from '../../src/content/shore-details';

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
  });

  /**
   * Capernaum alone was laid in flat two-metre squares, each edge a hard line, where every
   * other place's ground is blended from corner to corner.
   */
  it('lies beside ground blended from tile to tile, with no hard square in it', () => {
    const scene = new Scene(new NullEngine());
    const reserve = { minX: -42, maxX: 12, minZ: -36, maxZ: 42 };
    const mesh = shoreGround(scene, 'walkable-terrain', {
      reserve,
      style: 'village',
      shoreline,
      beach: SAND_REACH,
    });
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!,
      colors = mesh.getVerticesData(VertexBuffer.ColorKind)!,
      normals = mesh.getVerticesData(VertexBuffer.NormalKind)!,
      indices = mesh.getIndices()!;
    expect(normals.every((n, i) => Math.abs(n - (i % 3 === 1 ? 1 : 0)) < 1e-6)).toBe(true);
    // One paint at each corner, however many tiles meet there; only the beach's inland edge
    // has two, its grass and its sand.
    const paints = new Map<string, Set<string>>();
    for (let i = 0; i < positions.length / 3; i++) {
      const at = `${positions[i * 3]},${positions[i * 3 + 2]}`;
      const paint = [...colors.slice(i * 4, i * 4 + 3)].join();
      paints.set(at, (paints.get(at) ?? new Set()).add(paint));
    }
    const inland = [...paints].filter(([at]) => {
      const [x, z] = at.split(',').map(Number);
      return x! < shoreline(z!) - SAND_REACH - 1;
    });
    expect(inland.length).toBeGreaterThan(2500);
    for (const [at, here] of inland) expect(here.size, at).toBe(1);
    // It covers the land to the water once: the area of its triangles is that of the ground.
    let covered = 0,
      ground = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => indices[i + n]! * 3) as [number, number, number];
      covered +=
        ((positions[b]! - positions[a]!) * (positions[c + 2]! - positions[a + 2]!) -
          (positions[b + 2]! - positions[a + 2]!) * (positions[c]! - positions[a]!)) /
        2;
    }
    for (let z = reserve.minZ; z < reserve.maxZ; z++)
      ground +=
        (Math.min(reserve.maxX, shoreline(z)) + Math.min(reserve.maxX, shoreline(z + 1))) / 2 -
        reserve.minX;
    expect(covered).toBeCloseTo(ground, 0);
    expect(readFileSync('src/scene/world.ts', 'utf8')).toMatch(/shoreGround\(this\.scene/);
  });

  it('runs on past the village in one band, from the turf to the water’s edge', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const reserve = { minX: -42, maxX: 12, minZ: -36, maxZ: 42 };
    const land = backdropTerrain(scene, {
      reserve,
      size: 280,
      style: 'village',
      shore: { edge: shoreline, beach: SAND_REACH },
    });
    const at = land.getVerticesData(VertexBuffer.PositionKind)!,
      colors = land.getVerticesData(VertexBuffer.ColorKind)!,
      corners = land.getIndices()!;
    const pale = (i: number) => colors[i * 4]! > 0.6 && colors[i * 4 + 2]! > 0.4;
    let beach = 0,
      turf = 0;
    const rows = new Set<number>();
    for (let f = 0; f < corners.length; f += 3) {
      const face = [corners[f]!, corners[f + 1]!, corners[f + 2]!];
      // Each facet's place along the shore, in metres inland of the water's edge.
      const inland = face.map((i) => shoreline(at[i * 3 + 2]!) - at[i * 3]!);
      if (inland.every((d) => d > -1e-4 && d < SAND_REACH + 1e-4)) {
        // Sand from the water's edge to the beach's own breadth, above the water throughout.
        expect(face.every(pale)).toBe(true);
        expect(Math.min(...face.map((i) => at[i * 3 + 1]!))).toBeGreaterThan(-0.15);
        for (const i of face) rows.add(at[i * 3 + 2]!);
        beach++;
      } else if (inland.every((d) => d > SAND_REACH - 1e-4 && d < SAND_REACH + 6)) {
        // No facet inland of it is sand at any corner, so the two meet in a line.
        expect(face.some(pale)).toBe(false);
        turf++;
      }
    }
    expect(beach).toBeGreaterThan(80);
    expect(turf).toBeGreaterThan(80);
    // Rows of corners stand on the village's own edges, where the two beaches join.
    expect(rows.has(reserve.minZ)).toBe(true);
    expect(rows.has(reserve.maxZ)).toBe(true);
    expect(readFileSync('src/scene/world.ts', 'utf8')).toMatch(
      /shore: \{ edge: shoreline, beach: SAND_REACH \}/,
    );
    scene.dispose();
    engine.dispose();
  });

  it('keeps the shore road beside it, however far the road runs', () => {
    let north = 0,
      south = 0;
    for (const [a, b, width] of villageWays().filter(([, , w]) => w > 2.5))
      for (let t = 0; t <= 1; t += 0.02) {
        const x = a.x + (b.x - a.x) * t,
          z = a.z + (b.z - a.z) * t;
        expect(x + width / 2, String(z)).toBeLessThan(shoreline(z) - SAND_REACH);
        north = Math.max(north, z);
        south = Math.min(south, z);
      }
    // The land there is level, so the road runs well past the farthest view of the village.
    expect(north).toBeGreaterThan(70);
    expect(south).toBeLessThan(-70);
  });

  /**
   * The water measured its shallows and foam from the shore, but its bank goes under most of a
   * metre farther out: the lapping line every other landing has lay hidden under the sand.
   */
  it('has its foam where the bank goes under, as the accounts’ shores have', () => {
    for (const [out, height] of BANK_FALL) expect(bankReach(height)).toBeCloseTo(out, 9);
    expect(bankReach(VILLAGE_WATER)).toBeCloseTo(0.8, 9);
    expect(() => bankReach(-1)).toThrow();
    const engine = new NullEngine(),
      scene = new Scene(engine),
      level = VILLAGE_WATER;
    const bank = shorelineBank(scene, 'bank', shoreline, -40, 40);
    const at = bank.getVerticesData(VertexBuffer.PositionKind)!;
    for (let row = 0; row < at.length / 12; row++)
      for (let j = 0; j < 3; j++) {
        const [x, y, z, x2, y2] = [0, 1, 2, 3, 4].map((k) => at[(row * 4 + j) * 3 + k]!);
        if (y! < level || y2! > level) continue;
        const meets = x! + ((x2! - x!) * (y! - level)) / (y! - y2!);
        // The narrowest the foam ever laps is 0.16 m: some of it shows all along.
        expect(Math.abs(meets - shoreline(z!) - bankReach(level))).toBeLessThan(0.1);
      }
    engine.dispose();
    for (const [file, edge] of [
      ['world', '9.3 + bankReach(VILLAGE_WATER)'],
      ['regions/lake', 'SHORE + bankReach(WATER_LEVEL)'],
      ['regions/storm', 'this.shoreAt - bankReach(WATER_LEVEL)'],
    ])
      expect(readFileSync(`src/scene/${file}.ts`, 'utf8')).toContain(edge);
  });

  it('is strewn with stones and reeds past the village as well as beside it', () => {
    const along = shoreDetails().sort((a, b) => a.z - b.z);
    expect(along[0]!.z).toBeLessThan(-55);
    expect(along.at(-1)!.z).toBeGreaterThan(55);
    // No bare stretch, and each lies at the water's edge.
    along.slice(1).forEach((d, i) => expect(d.z - along[i]!.z).toBeLessThan(3.3));
    for (const d of along) {
      const out = d.x - shoreline(d.z);
      if (d.asset === 'rock') expect(Math.abs(out)).toBeLessThan(0.6);
      else {
        // Reeds stand in the shallows, rooted under the water; they stood on the dry sand.
        expect(out - bankReach(VILLAGE_WATER)).toBeCloseTo(REEDS_OUT, 9);
        expect(d.y).toBeLessThan(VILLAGE_WATER);
        expect(d.y).toBeGreaterThan(VILLAGE_WATER - 0.1);
      }
    }
    for (const asset of ['rock', 'reeds'])
      expect(along.filter((d) => d.asset === asset && Math.abs(d.z) > 26).length).toBeGreaterThan(
        6,
      );
  });
});
