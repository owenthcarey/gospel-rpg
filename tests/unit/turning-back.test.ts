import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ROOF_SCENES } from '../../src/game/campaign/types';
import { SCENE_IDS } from '../../src/game/episode/types';
import { STORM_SCENES } from '../../src/game/lake/types';
import { NAIN_SCENES } from '../../src/game/road/types';
import { DEFAULT_SETTINGS, type GameState } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { LakeRegion } from '../../src/scene/regions/lake';
import { NainRegion } from '../../src/scene/regions/nain';
import { RoofRegion } from '../../src/scene/regions/roof';
import { StormRegion } from '../../src/scene/regions/storm';
import type { RegionView } from '../../src/scene/regions/types';

// The real importer, shipped geometry and scene compositions; only transport is replaced.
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

const engines: NullEngine[] = [];
const regions: RegionView[] = [];
afterEach(() => {
  for (const region of regions.splice(0)) region.dispose();
  for (const engine of engines.splice(0)) engine.dispose();
  vi.unstubAllGlobals();
});

const saved = (name: string): GameState =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;
interface Account {
  save: string;
  scenes: readonly string[];
  Region: new (engine: NullEngine, state: GameState) => RegionView;
  set(state: GameState, checkpoint: string): void;
}
const accounts: Record<string, Account> = {
  'Into the deep': {
    save: 'v4-interrupted-lake',
    scenes: SCENE_IDS,
    Region: LakeRegion as never,
    set: (state, id) => (state.episode.checkpoint = id as never),
  },
  'Through the roof': {
    save: 'v5-interrupted-roof',
    scenes: ROOF_SCENES,
    Region: RoofRegion as never,
    set: (state, id) => (state.campaign.roof.checkpoint = id as never),
  },
  'At the gate': {
    save: 'v7-nain-checkpoint',
    scenes: NAIN_SCENES,
    Region: NainRegion as never,
    set: (state, id) => (state.road.chapter.checkpoint = id as never),
  },
  'Peace, be still': {
    save: 'v9-storm-waking',
    scenes: STORM_SCENES,
    Region: StormRegion as never,
    set: (state, id) => (state.lake.chapter.checkpoint = id as never),
  },
};

/**
 * “Previous scene” played the change backward: at Nain Jesus stepped back through a bearer and
 * the young man lay in the air where his bier had yet to be carried; the boats rowed stern first.
 */
describe('Turning back a scene shows it at once, as when it is opened', () => {
  for (const [name, account] of Object.entries(accounts))
    it(
      name,
      async () => {
        let now = 1000;
        vi.stubGlobal('document', {
          hidden: false,
          addEventListener: () => {},
          removeEventListener: () => {},
        });
        vi.stubGlobal('performance', { now: () => now });
        const at = (checkpoint: string) => {
          const state = structuredClone(saved(account.save));
          account.set(state, checkpoint);
          return state;
        };
        const open = async (checkpoint: string) => {
          const engine = new NullEngine();
          engine.getCaps().maxVertexUniformVectors = 1024;
          engine.getRenderingCanvas = () =>
            ({ clientWidth: 1440, clientHeight: 900, dataset: {} }) as unknown as HTMLCanvasElement;
          engines.push(engine);
          const region = new account.Region(engine, at(checkpoint));
          regions.push(region);
          await region.load(() => {});
          region.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
          region.update(at(checkpoint));
          region.setPaused(false);
          region.renderFrame();
          return region;
        };
        const tableau = (region: RegionView) => {
          const camera = region.scene.activeCamera as ArcRotateCamera;
          const cast = region.scene.transformNodes.filter(
            (node: TransformNode) => !node.parent || /boat/.test(node.parent.name),
          );
          return {
            camera: [camera.alpha, camera.beta, camera.radius, ...camera.target.asArray()],
            cast: cast.map((node) => ({ name: node.name, at: node.position.asArray() })),
          };
        };
        const reader = await open(account.scenes.at(-1)!);
        for (const checkpoint of [...account.scenes].reverse().slice(1)) {
          // Read the scene for a while, then turn back.
          for (let k = 0; k < 80; k++) {
            now += 100;
            reader.renderFrame();
          }
          reader.update(at(checkpoint));
          const seen = tableau(reader);
          const opened = tableau(await open(checkpoint));
          for (const [i, value] of seen.camera.entries())
            expect(value, `${checkpoint}: the view`).toBeCloseTo(opened.camera[i]!, 1);
          for (const [i, node] of seen.cast.entries()) {
            const other = opened.cast[i]!;
            expect(node.name).toBe(other.name);
            expect(
              Math.hypot(...node.at.map((v, axis) => v - other.at[axis]!)),
              `${checkpoint}: ${node.name}`,
            ).toBeLessThan(0.1);
          }
        }
      },
      60_000,
    );
});
