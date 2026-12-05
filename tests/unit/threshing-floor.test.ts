import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Scene } from '@babylonjs/core/scene';
import { layoutObstacles, type Floor } from '../../src/content/campaign/layouts';
import {
  FLOOR_RINGS,
  KERB_GAP,
  KERB_STEP,
  floorMark,
  kerbStones,
  onFloor,
} from '../../src/content/floors';
import { explorationAssets } from '../../src/content/inventories';
import { roadLayouts } from '../../src/content/road/layouts';
import { roadGateways, roadPlaces } from '../../src/content/road/places';
import { COMPANY_PATHS } from '../../src/content/road/routes';
import { THRESHING_FLOOR_EXAMINE, sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import type { ExplorationRegion } from '../../src/game/campaign/types';
import { smoothPath } from '../../src/game/navigation';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import type { GameState, Point } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { examinable } from '../../src/scene/interaction';
import { wornDisc } from '../../src/scene/presentation/ground';
import { neighborhoodMap } from '../../src/ui/views/campaign';

const nain = roadLayouts['nain-gate'];
const floor = nain.floors![0]!;
const state: GameState = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v7-road-complete.json', 'utf8')),
).state;
const grid = new WalkGrid(layoutObstacles(state), nain.terrain, nain.bounds.min, nain.bounds.max);
const from = (p: Point) => Math.hypot(p.x - floor.x, p.z - floor.z);
const furniture = ['threshing_sledge', 'grain_heap', 'straw_heap'] as const;

describe('A threshing floor is kerbed with stones', () => {
  const plain: Floor = { kind: 'threshing', x: 3, z: -4, radius: 2.4, open: 0.6 };

  it('sets its stones round the rim, a stride apart, and leaves the way in clear', () => {
    const stones = kerbStones(plain);
    const whole = Math.round((Math.PI * 2 * plain.radius) / KERB_STEP);
    // Only the stones that would have stood in the gap are missing.
    expect(stones.length).toBeLessThan(whole);
    expect(stones.length).toBeGreaterThanOrEqual(whole - Math.ceil(KERB_GAP / KERB_STEP) - 1);
    const gate = {
      x: plain.x + Math.cos(plain.open) * plain.radius,
      z: plain.z + Math.sin(plain.open) * plain.radius,
    };
    for (const stone of stones) {
      expect(
        Math.abs(Math.hypot(stone.x - plain.x, stone.z - plain.z) - plain.radius),
      ).toBeLessThan(0.08);
      expect(Math.hypot(stone.x - gate.x, stone.z - gate.z)).toBeGreaterThan(KERB_GAP / 2 - 0.12);
      expect(stone.size).toBeGreaterThanOrEqual(0.24);
      expect(stone.size).toBeLessThanOrEqual(0.36);
    }
    // Next to next round the rim is a stride, except across the gap.
    const gaps = stones.map((stone, i) => {
      const next = stones[(i + 1) % stones.length]!;
      return Math.hypot(next.x - stone.x, next.z - stone.z);
    });
    expect(gaps.filter((gap) => gap > KERB_STEP * 1.5)).toHaveLength(1);
    expect(Math.max(...gaps)).toBeGreaterThan(KERB_GAP - 0.3);
    for (const gap of gaps.filter((gap) => gap <= KERB_STEP * 1.5))
      expect(gap).toBeGreaterThan(KERB_STEP * 0.6);
    // The same kerb on every visit, and another at another floor.
    expect(kerbStones({ ...plain })).toEqual(stones);
    expect(kerbStones({ ...plain, x: 9 }).map((s) => s.turn)).not.toEqual(
      stones.map((s) => s.turn),
    );
    // Turned about, the gap goes with it.
    const turned = kerbStones({ ...plain, open: plain.open + Math.PI });
    expect(turned.some((s) => Math.hypot(s.x - gate.x, s.z - gate.z) < KERB_STEP)).toBe(true);
  });

  it('knows its own ground, and keeps a clear spot on the spread crop', () => {
    expect(onFloor(plain, plain)).toBe(true);
    expect(onFloor(plain, { x: plain.x + 2.5, z: plain.z })).toBe(false);
    expect(onFloor(plain, { x: plain.x + 2.5, z: plain.z }, 0.2)).toBe(true);
    const mark = floorMark(plain);
    expect(Math.hypot(mark.x - plain.x, mark.z - plain.z)).toBeCloseTo(plain.radius * 0.62, 6);
    expect(FLOOR_RINGS.map((ring) => ring.to)).toEqual(
      [...FLOOR_RINGS.map((ring) => ring.to)].sort((a, b) => a - b),
    );
    expect(FLOOR_RINGS.at(-1)!.to).toBe(1);
  });

  it('is painted as rings that follow the ground beneath', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const height = (p: Point) => 0.3 + p.z * 0.07;
    const mesh = wornDisc(scene, 'round', plain, plain.radius, height, FLOOR_RINGS, 24);
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const colors = mesh.getVerticesData(VertexBuffer.ColorKind)!;
    expect(positions.length / 3).toBe(FLOOR_RINGS.length * 24 * 4);
    expect(colors.length / 4).toBe(positions.length / 3);
    let furthest = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const p = { x: positions[i]!, z: positions[i + 2]! };
      // A finger's width above the ground wherever it lies, on a slope as on the flat.
      expect(positions[i + 1]! - height(p)).toBeGreaterThan(0.02);
      expect(positions[i + 1]! - height(p)).toBeLessThan(0.035);
      furthest = Math.max(furthest, Math.hypot(p.x - plain.x, p.z - plain.z));
    }
    // The rim wavers a little about the radius and never strays far past it.
    expect(furthest).toBeGreaterThan(plain.radius * 0.97);
    expect(furthest).toBeLessThan(plain.radius * 1.04);
    // Fans at the middle, quads beyond: no hole and no face drawn twice.
    expect(mesh.getTotalIndices()).toBe(24 * 3 + (FLOOR_RINGS.length - 1) * 24 * 6);
    // It is ground to walk on.
    expect(mesh.metadata).toEqual({ ground: true });
    expect(mesh.isPickable).toBe(true);
    engine.dispose();
  });

  it('answers Examine as itself while staying ground', () => {
    const painted = {
      metadata: { ground: true, examine: 'threshing-floor' },
      isVisible: true,
      isEnabled: () => true,
    };
    expect(examinable(painted)).toBe(THRESHING_FLOOR_EXAMINE);
    expect(THRESHING_FLOOR_EXAMINE.name).toBe('Threshing floor');
    for (const asset of furniture) expect(sceneryExamine(asset)?.text.length).toBeGreaterThan(20);
  });
});

describe('Nain threshes outside its gate', () => {
  it('lays the floor on open ground beside the road, entered from the road', () => {
    // All of it is ground the traveler may stand on.
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const rim = {
        x: floor.x + Math.cos(a) * floor.radius,
        z: floor.z + Math.sin(a) * floor.radius,
      };
      expect(nain.terrain(rim), JSON.stringify(rim)).toBe(true);
    }
    // Outside the gate, and its gap faces the road.
    expect(floor.z + floor.radius).toBeLessThan(-1);
    expect(Math.cos(floor.open) * Math.sign(-floor.x)).toBeCloseTo(1, 6);
    for (const [a, b, width] of nain.paths)
      for (let t = 0; t <= 1; t += 0.05) {
        const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        expect(from(p) - floor.radius - width * 0.63, JSON.stringify(p)).toBeGreaterThan(1);
      }
  });

  it('crowds nobody: no place, meeting point, animal or older scenery is on it', () => {
    for (const place of [
      ...roadPlaces['nain-gate'],
      ...roadGateways.filter((g) => g.from === 'nain-gate'),
      ...roadGateways.filter((g) => g.to === 'nain-gate').map((g) => ({ id: g.id, ...g.arrival })),
    ])
      expect(from(place) - floor.radius, place.id).toBeGreaterThan(2);
    for (const route of Object.values(COMPANY_PATHS))
      for (const stop of route)
        if (stop.region === 'nain-gate')
          expect(from(stop) - floor.radius, stop.name).toBeGreaterThan(2);
    for (const animal of regionWildlife('nain-gate'))
      expect(from(animal) - animal.roam - floor.radius, animal.id).toBeGreaterThan(1);
    for (const obstacle of nain.obstacles)
      expect(
        from(obstacle) - Math.max(obstacle.width, obstacle.depth) / 2 - floor.radius,
        JSON.stringify(obstacle),
      ).toBeGreaterThan(0.5);
    for (const decor of nain.decor)
      if (!(furniture as readonly string[]).includes(decor.asset))
        expect(from(decor) - floor.radius, decor.asset).toBeGreaterThan(1);
  });

  it('keeps its sledge and grain on the floor and its straw forked out over the kerb', () => {
    const piece = (asset: string) => nain.decor.find((d) => d.asset === asset)!;
    expect(onFloor(floor, piece('threshing_sledge'), -0.9)).toBe(true);
    expect(onFloor(floor, piece('grain_heap'), -0.8)).toBe(true);
    const straw = from(piece('straw_heap')) - floor.radius;
    expect(straw).toBeGreaterThan(0.4);
    expect(straw).toBeLessThan(1.5);
    for (const asset of furniture) {
      const decor = piece(asset);
      // Each closes the one cell it stands on, in the game's own grid, and no more.
      expect(Number.isInteger(decor.x) && Number.isInteger(decor.z), asset).toBe(true);
      expect(decor.blocks).toEqual({ width: 1, depth: 1 });
      expect(grid.walkable(decor)).toBe(false);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        expect(grid.walkable({ x: decor.x + dx!, z: decor.z + dz! }), asset).toBe(true);
      // Sunk a little, so nothing shows under it on the downhill side.
      expect(decor.y).toBeLessThan(0);
      expect(decor.y).toBeGreaterThan(-0.08);
    }
    // No two pieces touch, and the clear spot is clear.
    const mark = floorMark(floor);
    for (const asset of furniture) {
      expect(Math.hypot(mark.x - piece(asset).x, mark.z - piece(asset).z), asset).toBeGreaterThan(
        1.4,
      );
      for (const other of furniture)
        if (other !== asset)
          expect(
            Math.hypot(piece(asset).x - piece(other).x, piece(asset).z - piece(other).z),
          ).toBeGreaterThan(1.9);
    }
    expect(onFloor(floor, mark, -0.5)).toBe(true);
    expect(grid.walkable(mark)).toBe(true);
  });

  it('is walked onto from the road, across, and round every piece', () => {
    const road = { x: 0, z: -9 };
    const closed = furniture.map((asset) => nain.decor.find((d) => d.asset === asset)!);
    for (let x = Math.ceil(floor.x - floor.radius); x <= floor.x + floor.radius; x++)
      for (let z = Math.ceil(floor.z - floor.radius); z <= floor.z + floor.radius; z++) {
        const cell = { x, z };
        if (!onFloor(floor, cell)) continue;
        const shut = closed.some((d) => d.x === x && d.z === z);
        expect(grid.walkable(cell), JSON.stringify(cell)).toBe(!shut);
        if (shut) continue;
        const path = smoothPath(grid, road, findPath(grid, road, cell));
        expect(path.at(-1), JSON.stringify(cell)).toEqual(cell);
      }
  });

  it('loads its furniture and its kerb with Nain alone, and shows on the map as a round', () => {
    const loaded = explorationAssets('nain-gate');
    for (const asset of [...furniture, 'rock']) expect(loaded).toContain(asset);
    for (const region of [
      'galilean-road',
      'roadside-farm',
      'capernaum-lanes',
    ] as ExplorationRegion[])
      for (const asset of furniture) expect(explorationAssets(region), region).not.toContain(asset);
    for (const large of [false, true]) {
      const svg = neighborhoodMap(state, large)!;
      const drawn = svg.match(/<circle class="map-floor"[^>]+>/g)!;
      expect(drawn).toHaveLength(1);
      // 192 units for 32 m: six to the meter, north at the top.
      expect(drawn[0]).toContain(`cx="${(floor.x + 16) * 6}"`);
      expect(drawn[0]).toContain(`cy="${(16 - floor.z) * 6}"`);
      expect(drawn[0]).toContain(`r="${floor.radius * 6}"`);
      expect(svg.indexOf('map-floor')).toBeLessThan(svg.indexOf('<path'));
    }
    const elsewhere = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8')),
    ).state;
    expect(neighborhoodMap(elsewhere, false)).not.toContain('map-floor');
  });
});
