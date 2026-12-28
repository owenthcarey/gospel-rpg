import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { NAIN_ASSETS } from '../../src/content/assets';
import { crowdDress } from '../../src/content/crowd-dress';
import { roadLayouts } from '../../src/content/road/layouts';
import { NAIN_SCENES, type NainSceneId } from '../../src/game/road/types';
import { DEFAULT_SETTINGS } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import type { Actor } from '../../src/scene/actors/actor';
import { NainRegion } from '../../src/scene/regions/nain';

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

let engine: NullEngine, region: NainRegion, now: number;
const at = (id: NainSceneId) => {
  const { state } = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8')),
  );
  state.road.chapter.checkpoint = id;
  return state;
};
const cast = () => [...(region as unknown as { actors: Map<string, Actor> }).actors];
const people = () => cast().filter(([name, a]) => /neighbor/.test(name) && a.root.isEnabled());
/** Play the scene on for `seconds`, as its frames would. */
const play = (seconds: number) => {
  for (let k = 0; k < seconds * 10; k++) {
    now += 100;
    region.renderFrame();
  }
};
beforeEach(async () => {
  now = 1000;
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('performance', { now: () => now });
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  const canvas = { clientWidth: 1440, clientHeight: 900, dataset: {} };
  engine.getRenderingCanvas = () => canvas as unknown as HTMLCanvasElement;
  region = new NainRegion(engine, at('approach'));
  await region.load(() => {});
  region.applySettings({ ...DEFAULT_SETTINGS, quality: 'high', reducedMotion: false });
  region.setPaused(false);
});
afterEach(() => {
  region.dispose();
  engine.dispose();
  vi.unstubAllGlobals();
});

/**
 * The account was staged at a gate with four houses on a lawn behind it, though the traveler has
 * just walked up to that gate, with its well, awnings, trees and threshing floor. Five people
 * followed the widow and five came with Jesus, and after six seconds all stood stock still.
 */
describe('The account at the gate of Nain', () => {
  it('stands in the town the traveler walks up to, moved as one', () => {
    const town = roadLayouts['nain-gate'].decor.filter((p) => p.asset !== 'fig_tree');
    for (const p of town) expect(NAIN_ASSETS, p.asset).toContain(p.asset);
    const gate = region.scene.getTransformNodeByName('nain-town:town_gate')!.position;
    const own = town.find((p) => p.asset === 'town_gate')!;
    // A single model keeps its node; the rest are merged by kind, one batch for each.
    for (const asset of new Set(town.map((p) => p.asset))) {
      const placed = town.filter((p) => p.asset === asset);
      if (placed.length > 1) {
        expect(region.scene.getMeshByName('scenery-batch:' + asset), asset).toBeTruthy();
        continue;
      }
      const node = region.scene.getTransformNodeByName('nain-town:' + asset)!.position;
      expect(node.x - gate.x, asset).toBeCloseTo(placed[0]!.x - own.x, 5);
      expect(node.z - gate.z, asset).toBeCloseTo(placed[0]!.z - own.z, 5);
    }
    expect(region.scene.getMeshByName('threshing-floor')).toBeTruthy();
  });

  // Luke 7:11–12: "a great multitude went with him"; "many people of the city were with her".
  it('brings a crowd with him and a crowd with her, none standing in another', () => {
    for (const id of NAIN_SCENES) {
      region.update(at(id));
      play(6);
      const crowd = people().map(([, a]) => a.root.position);
      expect(crowd.filter((p) => p.z > 2).length, id).toBeGreaterThanOrEqual(12);
      expect(crowd.filter((p) => p.z < -1).length, id).toBeGreaterThanOrEqual(12);
      const standing = cast().filter(([name, a]) => a.root.position.y < 0.3 && name !== 'son');
      for (let i = 0; i < standing.length; i++)
        for (let j = i + 1; j < standing.length; j++) {
          // He touches the bier at its bearer's elbow; the crowd keeps clear of everyone.
          if (![standing[i]!, standing[j]!].some(([name]) => /neighbor/.test(name))) continue;
          const [a, b] = [standing[i]![1].root.position, standing[j]![1].root.position];
          expect(
            Math.hypot(a.x - b.x, a.z - b.z),
            `${id}: ${standing[i]![0]} and ${standing[j]![0]}`,
          ).toBeGreaterThan(0.7);
        }
    }
  });

  it('dresses the women who stand together differently', () => {
    for (const group of ['city-neighbor-', 'road-neighbor-']) {
      const worn = [1, 4].map((i) => crowdDress('hannah', group + i));
      expect(worn.every((dress) => dress !== undefined)).toBe(true);
      expect(new Set(worn).size).toBe(2);
    }
  });

  it('leaves nobody frozen while it is read on, nor breathing in step', () => {
    region.update(at('command'));
    play(8);
    const frame = (actor: Actor) => (actor as unknown as { sampledFrame: number }).sampledFrame;
    const before = people().map(([, a]) => frame(a));
    expect(new Set(before.map((f) => f.toFixed(2))).size).toBeGreaterThan(8);
    play(0.7);
    const after = people().map(([, a]) => frame(a));
    for (const [i, f] of after.entries()) expect(f).not.toBeCloseTo(before[i]!, 2);
    // Jesus keeps his hand on the bier, and paused, all hold still.
    expect(cast().find(([name]) => name === 'jesus')![1].playback.clip).toBe('TouchFrame');
    region.setPaused(true);
    play(1);
    expect(people().map(([, a]) => frame(a))).toEqual(after);
  });
});
