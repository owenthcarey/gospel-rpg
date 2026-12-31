import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROOF_SCENES } from '../../src/game/campaign/types';
import { transition } from '../../src/game/quest';
import { SCENE_IDS } from '../../src/game/episode/types';
import { DEFAULT_SETTINGS, type GameState } from '../../src/game/types';
import { STORM_SCENES } from '../../src/game/lake/types';
import { NAIN_SCENES } from '../../src/game/road/types';
import { parseSave } from '../../src/persistence/schema';
import type { Actor } from '../../src/scene/actors/actor';
import { LakeRegion } from '../../src/scene/regions/lake';
import { NainRegion } from '../../src/scene/regions/nain';
import { RoofRegion } from '../../src/scene/regions/roof';
import { StormRegion } from '../../src/scene/regions/storm';
import type { RegionView } from '../../src/scene/regions/types';
import { action, district, gateway } from '../helpers/campaign';
import { stormStart } from '../helpers/lake';
import { roadAction, roadStart } from '../helpers/road';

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

let region: RegionView | undefined;
let engine: NullEngine;
let now = 1000;
afterEach(() => {
  region?.dispose();
  region = undefined;
  engine?.dispose();
  vi.unstubAllGlobals();
});
async function open<V extends RegionView>(
  make: new (engine: NullEngine, state: GameState) => V,
  state: GameState,
): Promise<V> {
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('performance', { now: () => now });
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  const canvas = { clientWidth: 1440, clientHeight: 900, dataset: {} };
  engine.getRenderingCanvas = () => canvas as unknown as HTMLCanvasElement;
  const view = new make(engine, state);
  region = view;
  await view.load(() => {});
  view.update(state);
  view.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
  view.setPaused(false);
  frames(view, 1000);
  // As the reader presses “Pause motion”.
  view.setStill!(true);
  view.setPaused(true);
  return view;
}
function frames(view: RegionView, ms: number): void {
  for (let at = 0; at < ms; at += 25) {
    now += 25;
    view.renderFrame();
  }
}
const place = (scene: Scene, name: string) => {
  const node = scene.getTransformNodeByName(name)!;
  node.computeWorldMatrix(true);
  return node.getAbsolutePosition().clone();
};
/** Where the view and everyone in it are. */
const picture = (scene: Scene) => [
  scene.activeCamera!.globalPosition.clone(),
  ...scene.transformNodes
    .filter((node) => node.name.endsWith(':head') && node.isEnabled())
    .map((node) => place(scene, node.name)),
];
/** That the picture is a new one, holds still, and goes on from there without a leap. */
function holds(view: RegionView, before: Vector3[], what: string): void {
  frames(view, 200);
  const shown = picture(view.scene);
  expect(
    Vector3.Distance(shown[0]!, before[0]!),
    `${what}: the view is of the page turned to`,
  ).toBeGreaterThan(0.5);
  frames(view, 1500);
  picture(view.scene).forEach((at, i) =>
    expect(Vector3.Distance(at, shown[i]!), `${what}: ${i} holds still`).toBeLessThan(0.001),
  );
}

/**
 * With the motion stopped, a first reading went on over the picture of the page it was stopped
 * at: “He arose” over a man lying down, and the storm over calm water.
 */
describe('Pages turned to with the motion stopped', () => {
  it('shows the man walking out with his mat', async () => {
    let state = action(gateway(district(), 'to-house'), 'roof-enter');
    const roof = await open(RoofRegion, state);
    const patient = () =>
      (roof as unknown as { actors: Map<string, Actor> }).actors.get('patient')!;
    for (const checkpoint of ROOF_SCENES.slice(0, -1)) {
      const before = picture(roof.scene);
      state = transition(state, { type: 'roof-next', checkpoint });
      roof.update(state);
      const id = state.campaign.roof.checkpoint!;
      holds(roof, before, id);
      if (['roof', 'forgiven', 'question', 'authority'].includes(id))
        expect(patient().playback.clip, id).toBe('Recline');
      if (id === 'rise' || id === 'amazement') {
        expect(patient().playback.clip, id).toBe('MatCarry');
        expect(patient().root.position.y).toBe(0);
        expect(patient().root.position.z, id).toBeLessThan(-2);
        // Not yet out of sight.
        expect(patient().root.position.z, id).toBeGreaterThan(-9);
      }
    }
    // Let go on, he walks from where he was seen to be.
    const last = patient().root.position.clone();
    roof.setStill(false);
    roof.setPaused(false);
    frames(roof, 100);
    const gone = Vector3.Distance(patient().root.position, last);
    expect(gone).toBeGreaterThan(0);
    expect(gone).toBeLessThan(0.3);
  }, 60_000);

  it('shows the storm, and then the calm', async () => {
    let state = stormStart();
    const storm = await open(StormRegion, state);
    const seen: Record<string, number> = {};
    for (const checkpoint of STORM_SCENES.slice(0, -1)) {
      const before = picture(storm.scene);
      state = transition(state, { type: 'storm-next', checkpoint });
      storm.update(state);
      const id = state.lake.chapter.checkpoint!;
      holds(storm, before, id);
      const { rough, actors } = storm as unknown as { rough: number; actors: Actor[] };
      seen[id] = rough;
      const lies = ['boats', 'storm', 'waking'].includes(id);
      expect(actors[0]!.playback.clip, id).toBe(
        lies ? 'Recline' : id === 'command' ? 'Command' : 'Idle',
      );
    }
    expect(seen).toEqual({ boats: 0, storm: 1, waking: 1, command: 0, calm: 0, question: 0 });
  }, 60_000);

  it('shows the young man given back to his mother', async () => {
    let state = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    const nain = await open(NainRegion, state);
    const actors = (nain as unknown as { actors: Map<string, Actor> }).actors;
    for (const checkpoint of NAIN_SCENES.slice(0, -1)) {
      const before = picture(nain.scene);
      state = transition(state, { type: 'nain-next', checkpoint });
      nain.update(state);
      const id = state.road.chapter.checkpoint!;
      holds(nain, before, id);
      const apart = Vector3.Distance(
        actors.get('son')!.root.position,
        actors.get('mother')!.root.position,
      );
      if (id === 'restored' || id === 'wonder') expect(apart, id).toBeLessThan(1.2);
      else expect(actors.get('son')!.playback.clip, id).toBe('Recline');
    }
  }, 60_000);

  it('shows the boats where they have come to', async () => {
    let state = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8')),
    ).state;
    const lake = await open(LakeRegion, state);
    const still = new Map<string, Vector3[]>();
    const from = SCENE_IDS.indexOf(state.episode.checkpoint!);
    for (const id of SCENE_IDS.slice(from, -1)) {
      state = transition(state, { type: 'advance-scene', checkpoint: id });
      lake.update(state);
      frames(lake, 200);
      const boats = () => [0, 1].map((i) => place(lake.scene, 'lake-boat-' + i));
      const shown = boats();
      frames(lake, 1500);
      boats().forEach((at, i) => expect(Vector3.Distance(at, shown[i]!), id).toBeLessThan(0.001));
      still.set(state.episode.checkpoint!, shown);
    }
    // “Boats brought to land”: both have come a long way in from the deep.
    const [deep, land] = [still.get('calling')!, still.get('return')!];
    for (const i of [0, 1])
      expect(Vector3.Distance(deep[i]!, land[i]!), `boat ${i}`).toBeGreaterThan(5);
  }, 60_000);
});
