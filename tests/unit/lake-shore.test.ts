import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { SAND_REACH } from '../../src/content/region';
import { transition } from '../../src/game/quest';
import { SCENE_IDS } from '../../src/game/episode/types';
import { DEFAULT_SETTINGS } from '../../src/game/types';
import type { Actor } from '../../src/scene/actors/actor';
import { LakeRegion } from '../../src/scene/regions/lake';
import { onLake } from '../helpers/journey';

vi.mock('@babylonjs/core/Loading/sceneLoader', async (original) => {
  const actual = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return {
    ...actual,
    LoadAssetContainerAsync: (
      source: string,
      scene: import('@babylonjs/core/scene').Scene,
      options?: import('@babylonjs/core/Loading/sceneLoader').LoadAssetContainerOptions,
    ) =>
      actual.LoadAssetContainerAsync(
        new Uint8Array(readFileSync('public/assets/models/' + source.split('/').at(-1))),
        scene,
        { ...options, pluginExtension: '.glb' },
      ),
  };
});

let engine: NullEngine, lake: LakeRegion;
beforeEach(async () => {
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  const canvas = { clientWidth: 1440, clientHeight: 900, dataset: {} };
  engine.getRenderingCanvas = () => canvas as unknown as HTMLCanvasElement;
  lake = new LakeRegion(engine, onLake());
  await lake.load(() => {});
});
afterEach(() => {
  lake.dispose();
  engine.dispose();
  vi.unstubAllGlobals();
});
const inside = () => lake as unknown as { actors: Map<string, Actor>; extras: Actor[] };
const show = (quality: 'high' | 'low') =>
  lake.applySettings({ ...DEFAULT_SETTINGS, quality, reducedMotion: true });

/**
 * The account opened on eight people and three houses standing on sand that ran back from the
 * water for thirty metres, though the traveler watches it from Capernaum's own narrow beach,
 * with the village's green, its trees and its shore road behind.
 */
describe('The shore of Into the deep', () => {
  it('is a beach with the village and its green behind it, as at Capernaum', () => {
    const land = lake.scene.getMeshByName('lake-shore') as Mesh;
    const at = land.getVerticesData(VertexBuffer.PositionKind)!;
    const color = land.getVerticesData(VertexBuffer.ColorKind)!;
    let sand = 0,
      green = 0;
    for (let i = 0; i < at.length / 3; i++) {
      const x = at[i * 3]!;
      const [r, g] = [color[i * 4]!, color[i * 4 + 1]!];
      if (x > -12 - SAND_REACH + 0.01) {
        sand++;
        expect(r, `sand at ${x}`).toBeGreaterThan(g);
      } else if (x < -12 - SAND_REACH - 0.01) {
        green++;
        expect(g, `turf at ${x}`).toBeGreaterThan(r);
      }
    }
    expect(sand).toBeGreaterThan(200);
    expect(green).toBeGreaterThan(1000);
    expect(lake.scene.getMeshByName('lake-shore-ways')).toBeTruthy();
    for (const asset of ['house', 'olive', 'cypress', 'palm'])
      expect(lake.scene.getMeshByName('scenery-batch:' + asset), asset).toBeTruthy();
  });

  // Luke 5:1: "the multitude pressed on him and heard the word of God".
  it('presses a crowd about him, nobody standing in anybody or in the village', () => {
    let state = onLake();
    const solid = lake.scene.meshes.filter(
      (m) => m.name.startsWith('scenery-batch:') && !/olive|palm|cypress/.test(m.name),
    );
    const vertices = solid.flatMap((mesh) => {
      const at = mesh.getVerticesData(VertexBuffer.PositionKind)!;
      return Array.from({ length: at.length / 3 }, (_, i) => [
        at[i * 3]!,
        at[i * 3 + 1]!,
        at[i * 3 + 2]!,
      ]).filter(([, y]) => y! < 1.6);
    });
    expect(vertices.length).toBeGreaterThan(100);
    show('high');
    for (const id of SCENE_IDS) {
      lake.update(state);
      lake.renderFrame();
      if (['gathering', 'teaching', 'return'].includes(id)) {
        const crowd = inside().extras.filter((a) => a.root.isEnabled());
        expect(crowd.length, id).toBeGreaterThanOrEqual(16);
        const four = [...inside().actors.values()].filter((a) => !a.root.parent);
        const people = [...crowd, ...four].map((a) => a.root);
        for (const [i, a] of people.entries()) {
          for (const b of people.slice(i + 1))
            expect(
              Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z),
              `${id}: ${a.name} and ${b.name}`,
            ).toBeGreaterThan(0.6);
          for (const [x, , z] of vertices)
            expect(
              Math.hypot(a.position.x - x!, a.position.z - z!),
              `${id}: ${a.name} at the village`,
            ).toBeGreaterThan(0.3);
        }
      }
      if (id !== SCENE_IDS.at(-1))
        state = transition(state, { type: 'advance-scene', checkpoint: id });
    }
  });

  it('keeps a crowd on every side of him at low quality', () => {
    lake.update(onLake());
    show('low');
    lake.renderFrame();
    const at = inside().actors.get('jesus')!.root.position;
    const crowd = inside().extras.filter((a) => a.root.isEnabled());
    expect(crowd.length).toBeGreaterThanOrEqual(8);
    expect(crowd.some((a) => a.root.position.z < at.z - 1)).toBe(true);
    expect(crowd.some((a) => a.root.position.z > at.z + 0.8)).toBe(true);
    expect(crowd.some((a) => a.root.position.x < at.x - 1)).toBe(true);
  });
});
