import { strideRate } from '../../src/game/run';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROOF_SCENES } from '../../src/game/campaign/types';
import { angleDelta } from '../../src/game/presence';
import { transition } from '../../src/game/quest';
import { SCENE_IDS } from '../../src/game/episode/types';
import { DEFAULT_SETTINGS, type GameState } from '../../src/game/types';
import { STORM_SCENES } from '../../src/game/lake/types';
import { NAIN_SCENES } from '../../src/game/road/types';
import { parseSave } from '../../src/persistence/schema';
import type { Actor } from '../../src/scene/actors/actor';
import { handGrip } from '../../src/scene/presentation/attachments';
import { LakeRegion } from '../../src/scene/regions/lake';
import { NainRegion } from '../../src/scene/regions/nain';
import { RoofRegion } from '../../src/scene/regions/roof';
import { StormRegion } from '../../src/scene/regions/storm';
import type { RegionView } from '../../src/scene/regions/types';
import { action, district, gateway } from '../helpers/campaign';
import { stormStart } from '../helpers/lake';
import { posedVertices } from '../helpers/posed-geometry';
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
  return view;
}
/** As the reader presses “Pause motion”. */
function stop<V extends RegionView>(view: V): V {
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
    const roof = stop(await open(RoofRegion, state));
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
    const storm = stop(await open(StormRegion, state));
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
    const nain = stop(await open(NainRegion, state));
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
    const lake = stop(await open(LakeRegion, state));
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

/**
 * A crowd raised its hands as one every two seconds, for as long as the page lay open, and three
 * men washed their nets stroke for stroke.
 */
/** How far two readings rise and fall together: 1 in step, -1 opposite, 0 apart. */
function alike(a: number[], b: number[]): number {
  const from = (of: number[]) => {
    const middle = of.reduce((sum, v) => sum + v, 0) / of.length;
    return of.map((v) => v - middle);
  };
  const [x, y] = [from(a), from(b)];
  const by = (p: number[], q: number[]) => p.reduce((sum, v, k) => sum + v * q[k]!, 0);
  return by(x, y) / Math.sqrt(by(x, x) * by(y, y));
}
describe('A company in an account', () => {
  const people = (view: RegionView) => (view as unknown as { actors: Map<string, Actor> }).actors;
  /** How high each one's hands are over his own feet, every 50 ms. */
  function hands(view: RegionView, who: string[], ms: number): number[][] {
    const seen: number[][] = who.map(() => []);
    for (let at = 0; at < ms; at += 50) {
      frames(view, 50);
      who.forEach((name, i) => {
        const actor = people(view).get(name)!;
        seen[i]!.push(
          handGrip(actor, 'left', actor.root).y,
          handGrip(actor, 'right', actor.root).y,
        );
      });
    }
    return seen;
  }
  const travel = (seen: number[]) =>
    [0, 1].map((side) => {
      const one = seen.filter((_, i) => i % 2 === side);
      return Math.max(...one) - Math.min(...one);
    });
  function outOfStep(seen: number[][], who: string[], by: number): void {
    seen.forEach((a, i) =>
      seen.slice(i + 1).forEach((b, k) => {
        const apart = Math.max(...a.map((y, n) => Math.abs(y - b[n]!)));
        expect(apart, `${who[i]} and ${who[i + 1 + k]}`).toBeGreaterThan(by);
      }),
    );
  }

  /** Called aboard, the fishermen went from their knees to a full stride in a sixth of a second. */
  it('has the fishermen get up off their knees before they walk aboard', async () => {
    let state = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8')),
    ).state;
    state.episode.checkpoint = 'gathering';
    const lake = await open(LakeRegion, state);
    frames(lake, 1_000);
    const three = ['simon', 'james', 'john'].map((id) => people(lake).get(id)!);
    const head = ({ root }: Actor) => {
      const all = posedVertices(root, 'head');
      return all.reduce((sum, v) => sum + v.y, 0) / all.length;
    };
    const knelt = three.map(head);
    state = transition(state, { type: 'advance-scene', checkpoint: 'gathering' });
    lake.update(state);
    const upBy: number[] = [];
    let was = three.map(head);
    for (let k = 0; k < 90; k++) {
      frames(lake, 25);
      const now = three.map(head);
      for (const [i, { playback }] of three.entries()) {
        if (playback.clip !== 'Walk' || upBy[i] !== undefined) continue;
        upBy[i] = was[i]! - knelt[i]!;
      }
      was = now;
    }
    // Each is most of the way to his feet as he takes his first step.
    for (const [i, by] of upBy.entries()) expect(by, `the ${i}th`).toBeGreaterThan(0.3);
    expect(upBy).toHaveLength(3);
  }, 60_000);

  /** Brought to land, all four went from sitting to a full stride in a sixth of a second. */
  it('has the four stand up in the boats before they walk ashore', async () => {
    let state = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8')),
    ).state;
    state.episode.checkpoint = 'calling';
    const lake = await open(LakeRegion, state);
    frames(lake, 1_000);
    const four = ['jesus', 'simon', 'james', 'john'].map((id) => people(lake).get(id)!);
    const head = ({ root }: Actor) => {
      const all = posedVertices(root, 'head');
      return all.reduce((sum, v) => sum + v.y, 0) / all.length;
    };
    state = transition(state, { type: 'advance-scene', checkpoint: 'calling' });
    lake.update(state);
    let was = four.map(head);
    const ways = () => four.map(({ root }) => root.absoluteRotationQuaternion.toEulerAngles().y);
    let faced = ways(),
      turned = four.map(() => 0);
    const stepped: number[] = [],
      stood: number[] = [];
    for (let k = 0; k < 400; k++) {
      frames(lake, 25);
      for (const [i, { playback }] of four.entries())
        if (playback.clip === 'Walk') stepped[i] ??= was[i]!;
        else if (playback.clip === 'Listen') stood[i] ??= head(four[i]!);
      was = four.map(head);
      // Turning to the sand as they stand, they gather pace rather than start at their fastest.
      const now = ways(),
        turns = now.map((y, i) => Math.abs(angleDelta(faced[i]!, y)));
      for (const [i, { playback }] of four.entries())
        if (playback.clip === 'Idle')
          expect(turns[i]! - turned[i]!, `the ${i}th at ${k * 25} ms`).toBeLessThan(0.08);
      faced = now;
      turned = turns;
    }
    expect(Object.keys(stepped)).toHaveLength(4);
    expect(Object.keys(stood)).toHaveLength(4);
    for (const [i, height] of stepped.entries())
      expect(stood[i]! - height, `the ${i}th`).toBeLessThan(0.12);
  }, 60_000);

  /**
   * At Nain everyone reached his place in the same three seconds: those at the back of the crowd
   * ran at up to 3.7 meters a second and stopped dead, and one went straight through a disciple.
   */
  it('has the crowd at Nain walk to its places, and nobody through another', async () => {
    let state = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    const nain = await open(NainRegion, state);
    frames(nain, 2_000);
    state = transition(state, { type: 'nain-next', checkpoint: NAIN_SCENES[0]! });
    nain.update(state);
    // The young man is carried among the four, over the bier's own ground.
    const all = [...people(nain)].filter(([name, { root }]) => name !== 'son' && root.isEnabled());
    const at = () =>
      all.map(([name]) => {
        const { x, z } = people(nain).get(name)!.root.position;
        return new Vector3(x, 0, z);
      });
    let last = at(),
      paces = all.map(() => 0);
    const most = all.map(() => 0);
    for (let ms = 25; ms <= 7_500; ms += 25) {
      frames(nain, 25);
      const now = at();
      const next = now.map((p, i) => Vector3.Distance(p, last[i]!) / 0.025);
      for (const [i, [name]] of all.entries()) {
        expect(next[i]!, `${name} at ${ms} ms`).toBeLessThan(1.9);
        expect(Math.abs(next[i]! - paces[i]!), `${name} at ${ms} ms`).toBeLessThan(0.3);
        most[i] = Math.max(most[i]!, next[i]!);
        for (let j = 0; j < i; j++)
          expect(
            Vector3.Distance(now[i]!, now[j]!),
            `${name} and ${all[j]![0]} at ${ms} ms`,
          ).toBeGreaterThan(0.5);
      }
      last = now;
      paces = next;
    }
    expect(most.filter((pace) => pace > 1).length).toBeGreaterThan(10);
    // All have come to a stand.
    expect(Math.max(...paces)).toBe(0);
  }, 60_000);

  /**
   * The healed man went from standing to a full walk in one frame, stopped dead at the door, and
   * stood there in the middle of a stride, one leg out before him, for as long as it was read.
   */
  it('has the healed man set off gently, and stand at the door on both feet', async () => {
    let state = action(gateway(district(), 'to-house'), 'roof-enter');
    for (const checkpoint of ROOF_SCENES.slice(0, ROOF_SCENES.indexOf('rise')))
      state = transition(state, { type: 'roof-next', checkpoint });
    const roof = await open(RoofRegion, state);
    const patient = people(roof).get('patient')!;
    const walk = (seconds: number) => {
      let last = patient.root.position.clone(),
        pace = 0,
        most = 0;
      for (let ms = 25; ms <= seconds * 1000; ms += 25) {
        frames(roof, 25);
        const at = patient.root.position.clone();
        const next = Math.hypot(at.x - last.x, at.z - last.z) / 0.025;
        expect(Math.abs(next - pace), `${state.campaign.roof.checkpoint} ${ms} ms`).toBeLessThan(
          0.3,
        );
        last = at;
        pace = next;
        most = Math.max(most, pace);
      }
      return { pace, most };
    };
    const out = walk(10);
    expect(out.most).toBeCloseTo(1.3, 1);
    expect(out.pace).toBe(0);
    expect(patient.root.position.z).toBeCloseTo(-7.5, 5);
    // The carrying walk's own first frame, and breathing in it.
    expect(patient.playback.clip).toBe('MatCarry');
    expect(patient.playback.frame).toBe(0);
    const before = posedVertices(patient.root);
    frames(roof, 1_000);
    const after = posedVertices(patient.root);
    expect(Math.max(...after.map((v, i) => Vector3.Distance(v, before[i]!)))).toBeGreaterThan(
      0.001,
    );
    // And home from there.
    state = transition(state, { type: 'roof-next', checkpoint: 'rise' });
    roof.update(state);
    expect(walk(3).most).toBeCloseTo(1.3, 1);
  }, 60_000);

  /**
   * Going aboard and ashore, the four set off and stopped dead at up to 2.2 meters a second, their
   * legs going at the pace of a stroll whatever it was, so that their feet slid over the sand.
   */
  it('has the four walk aboard and ashore at a walk, their legs keeping pace', async () => {
    let state = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8')),
    ).state;
    for (const checkpoint of ['gathering', 'calling'] as const) {
      state = structuredClone(state);
      state.episode.checkpoint = checkpoint;
      const lake = await open(LakeRegion, state);
      frames(lake, 3_000);
      lake.update(transition(state, { type: 'advance-scene', checkpoint }));
      const four = [...people(lake)].filter(([id]) =>
        ['jesus', 'simon', 'james', 'john'].includes(id),
      );
      const last = new Map<string, { at: Vector3; pace: number; elapsed: number }>();
      const walked = new Set<string>();
      for (let ms = 25; ms <= 11_000; ms += 25) {
        frames(lake, 25);
        for (const [id, actor] of four) {
          const label = `${checkpoint} ${id} ${ms} ms`;
          if (actor.playback.clip !== 'Walk') {
            last.delete(id);
            continue;
          }
          const at = actor.root.position.clone(),
            elapsed = actor.snapshotPose().elapsed,
            was = last.get(id);
          const pace = was ? Vector3.Distance(at, was.at) / 0.025 : 0;
          if (was) {
            walked.add(id);
            expect(pace, label).toBeLessThan(1.85);
            expect(Math.abs(pace - was.pace), label).toBeLessThan(0.35);
            expect((elapsed - was.elapsed) / 0.025, label).toBeCloseTo(strideRate(pace), 0);
          }
          last.set(id, { at, pace, elapsed });
        }
      }
      expect(walked.size, checkpoint).toBe(4);
      lake.dispose();
    }
  }, 60_000);

  /**
   * Read on in the middle of a walk or a voyage, the crowd at Nain and both boats on the lake, one
   * of them going at 4 meters a second, stopped dead for a frame and then set off again.
   */
  it('keeps the crowd and the boats going when the account is read on early', async () => {
    const steady = (view: RegionView, moving: () => Vector3[], most: number, label: string) => {
      let last = moving(),
        paces: number[] | undefined;
      return (ms: number) => {
        let fastest = 0;
        for (let k = 25; k <= ms; k += 25) {
          frames(view, 25);
          const now = moving(),
            next = now.map((p, i) => Vector3.Distance(p, last[i]!) / 0.025);
          for (const [i, pace] of next.entries())
            if (paces)
              expect(Math.abs(pace - paces[i]!), `${label}, the ${i}th, ${k} ms`).toBeLessThan(
                most,
              );
          fastest = Math.max(fastest, ...next);
          paces = next;
          last = now;
        }
        return fastest;
      };
    };
    let state = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    const nain = await open(NainRegion, state);
    frames(nain, 1_000);
    const crowd = [...people(nain)].filter(([name]) => /neighbor/.test(name));
    const walk = steady(
      nain,
      () => crowd.map(([, { root }]) => root.position.clone()),
      0.35,
      'at Nain',
    );
    for (const checkpoint of NAIN_SCENES.slice(0, 3)) {
      state = transition(state, { type: 'nain-next', checkpoint });
      nain.update(state);
      expect(walk(1_000), checkpoint).toBeGreaterThan(1);
    }
    nain.dispose();
    state = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8')),
    ).state;
    state.episode.checkpoint = 'teaching';
    const lake = await open(LakeRegion, state);
    frames(lake, 1_000);
    const hulls = [0, 1].map((i) => lake.scene.getTransformNodeByName('lake-boat-' + i)!);
    const sail = steady(lake, () => hulls.map((h) => h.position.clone()), 0.8, 'on the lake');
    let fastest = 0;
    for (const checkpoint of ['teaching', 'invitation', 'answer', 'lowering'] as const) {
      state = transition(state, { type: 'advance-scene', checkpoint });
      lake.update(state);
      fastest = Math.max(fastest, sail(2_600));
    }
    expect(fastest).toBeGreaterThan(3);
  }, 60_000);

  /** Come to the house, all four bearers went from mid-stride to standing in a single frame. */
  it('brings the four who carry the mat to a halt, and has them breathe', async () => {
    let state = action(gateway(district(), 'to-house'), 'roof-enter');
    const roof = await open(RoofRegion, state);
    state = transition(state, { type: 'roof-next', checkpoint: ROOF_SCENES[0]! });
    roof.update(state);
    const four = [0, 1, 2, 3].map((i) => people(roof).get(`bearer-${i}`)!);
    /** Their skins as they lie about each one's own feet. */
    const stances = () =>
      four.map(({ root }) => {
        const into = Matrix.Invert(root.computeWorldMatrix(true));
        return posedVertices(root).map((v) => Vector3.TransformCoordinates(v, into));
      });
    const farthest = (a: Vector3[], b: Vector3[]) =>
      Math.max(...a.map((v, i) => Vector3.Distance(v, b[i]!)));
    const moved = () => {
      const was = stances();
      frames(roof, 25);
      return stances().map((now, i) => farthest(was[i]!, now));
    };
    frames(roof, 2_500);
    let strode = 0;
    for (let k = 0; k < 40; k++)
      for (const by of moved()) {
        strode = Math.max(strode, by);
        expect(by, `${2_500 + k * 25} ms`).toBeLessThan(0.1);
      }
    expect(strode).toBeGreaterThan(0.01);
    // Halted, each breathes in a moment of his own.
    const early = stances();
    frames(roof, 700);
    const later = stances();
    for (const [i, { playback }] of four.entries()) {
      expect(playback).toMatchObject({ clip: 'Carry', frame: 0 });
      expect(farthest(early[i]!, later[i]!)).toBeGreaterThan(0.002);
      expect(farthest(early[i]!, later[i]!)).toBeLessThan(0.05);
    }
  }, 60_000);

  /**
   * On the lake the oars kept a clock of their own, one swing to the arms' two. In both accounts
   * each hand held the oar of the other side, their looms crossed through the rower, and the
   * blades slid down through the water and back up it, never coming out to go forward.
   */
  it('has the rowers and their oars pull together, the blades going round', async () => {
    const pulls = (
      view: RegionView,
      rower: Actor,
      hull: string,
      oars: (side: string) => string,
      goes: 1 | -1,
    ) => {
      const boat = view.scene.getTransformNodeByName(hull)!;
      const pair = (['left', 'right'] as const).map((name) => ({
        name: oars(name),
        side: name === 'left' ? -1 : 1,
        oar: view.scene.getTransformNodeByName(oars(name))!,
        hands: [] as number[],
        along: [] as number[],
        level: [] as number[],
      }));
      for (let k = 0; k < 50; k++) {
        frames(view, 25);
        const into = Matrix.Invert(boat.computeWorldMatrix(true));
        const grips = (['left', 'right'] as const).map((hand) => handGrip(rower, hand, boat));
        for (const { name, side, oar, hands, along, level } of pair) {
          const lies = (reach: number) =>
            Vector3.TransformCoordinates(
              Vector3.TransformCoordinates(new Vector3(0, 0, reach), oar.computeWorldMatrix(true)),
              into,
            );
          const [near, far] = [...grips].sort((p, q) => (q.x - p.x) * side);
          expect(Vector3.Distance(lies(-1.05), near!), `${name} is held`).toBeLessThan(0.02);
          expect(near!.x * side, `${name}: by the hand on its side`).toBeGreaterThan(0.05);
          expect(far!.x * side).toBeLessThan(-0.05);
          const blade = lies(1.6);
          expect(blade.x * side).toBeGreaterThan(0.5);
          hands.push(near!.z);
          along.push(blade.z);
          level.push(blade.y);
        }
      }
      expect(rower.playback.clip).toBe('Row');
      for (const { name, hands, along, level } of pair) {
        // A lever over the gunwale: the blade goes one way as his hands go the other (and swings aft
        // besides, where the other boat lies close).
        expect(alike(hands, along), `${name}: in time`).toBeLessThan(-0.8);
        // Lower while it is drawn astern than while it comes forward again.
        const mean = (way: number) => {
          const those = level.filter((_, k) => k && Math.sign(along[k]! - along[k - 1]!) === way);
          return those.reduce((sum, y) => sum + y, 0) / those.length;
        };
        expect(mean(goes) - mean(-goes), `${name}: goes round`).toBeGreaterThan(0.08);
      }
    };
    let state = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8')),
    ).state;
    state.episode.checkpoint = 'calling';
    const lake = await open(LakeRegion, state);
    frames(lake, 3_000);
    state = transition(state, { type: 'advance-scene', checkpoint: 'calling' });
    lake.update(state);
    // On open water, with neither oar swinging aft to clear the other boat.
    frames(lake, 3_600);
    pulls(lake, people(lake).get('simon')!, 'lake-boat-0', (side) => `boat-0-oar-${side}`, 1);
    lake.dispose();
    const storm = await open(StormRegion, stormStart());
    frames(storm, 3_000);
    const [crew] = (storm as unknown as { crews: { actor: Actor; boat: { name: string } }[] })
      .crews;
    pulls(storm, crew!.actor, crew!.boat.name, (side) => `other-boat-0-oar-${side}`, -1);
  }, 60_000);

  it('is amazed each in his own time, and then stands', async () => {
    let state = action(gateway(district(), 'to-house'), 'roof-enter');
    const roof = await open(RoofRegion, state);
    for (const checkpoint of ROOF_SCENES.slice(0, -1)) {
      state = transition(state, { type: 'roof-next', checkpoint });
      roof.update(state);
      frames(roof, 100);
    }
    const crowd = [...people(roof).keys()].filter((name) =>
      /^(neighbor-[2-7]|doorway-listener-\d)$/.test(name),
    );
    const seen = hands(roof, crowd, 9_000);
    seen.forEach((one, i) => expect(Math.max(...travel(one)), crowd[i]).toBeGreaterThan(0.1));
    outOfStep(seen, crowd, 0.02);
    frames(roof, 3_000);
    // Breathing, and no more.
    hands(roof, crowd, 5_000).forEach((one, i) =>
      expect(Math.max(...travel(one)), crowd[i]).toBeLessThan(0.1),
    );
    for (const name of crowd) expect(people(roof).get(name)!.playback.clip).toBe('Idle');
  }, 60_000);

  it('glorifies God at Nain each in his own time', async () => {
    let state = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    const nain = await open(NainRegion, state);
    for (const checkpoint of NAIN_SCENES.slice(0, -1)) {
      state = transition(state, { type: 'nain-next', checkpoint });
      nain.update(state);
      frames(nain, 100);
    }
    frames(nain, 3_500);
    const crowd = [...people(nain)]
      .filter(([, actor]) => actor.playback.clip === 'Gesture')
      .map(([name]) => name);
    expect(crowd.length).toBeGreaterThan(6);
    outOfStep(hands(nain, crowd, 2_000), crowd, 0.005);
  }, 60_000);

  it('washes its nets each at his own pace, while the teacher pauses and goes on', async () => {
    const state = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8')),
    ).state;
    state.episode.checkpoint = 'gathering';
    const lake = await open(LakeRegion, state);
    const washing = ['simon', 'james', 'john'];
    outOfStep(hands(lake, washing, 3_000), washing, 0.03);
    expect(people(lake).get('jesus')!.playback.clip).toBe('Gesture');
    frames(lake, 6_000);
    expect(people(lake).get('jesus')!.playback.clip).toBe('Idle');
    for (const id of washing) expect(people(lake).get(id)!.playback.clip).toBe('Wash');
    // Luke 5:1: the crowd is there to hear him. He has only paused.
    frames(lake, 4_000);
    expect(people(lake).get('jesus')!.playback.clip).toBe('Gesture');
    frames(lake, 8_000);
    expect(people(lake).get('jesus')!.playback.clip).toBe('Idle');
  }, 60_000);

  it('has the living breathe as they lie, and the widow’s son lie still', async () => {
    /** How far a head moves over his own shoulders and mat, in three seconds. */
    const breathes = (view: RegionView, actor: Actor) => {
      const head = () => {
        actor.root.computeWorldMatrix(true);
        const own = Matrix.Invert(actor.root.getWorldMatrix());
        const points = posedVertices(actor.root, 'head');
        const middle = points.reduce((sum, p) => sum.add(p), Vector3.Zero());
        return Vector3.TransformCoordinates(middle.scale(1 / points.length), own);
      };
      const from = head();
      let furthest = 0;
      for (let at = 0; at < 3_000; at += 100) {
        frames(view, 100);
        furthest = Math.max(furthest, Vector3.Distance(head(), from));
      }
      return furthest;
    };
    let state = action(gateway(district(), 'to-house'), 'roof-enter');
    const roof = await open(RoofRegion, state);
    state = transition(state, { type: 'roof-next', checkpoint: ROOF_SCENES[0]! });
    state = transition(state, { type: 'roof-next', checkpoint: ROOF_SCENES[1]! });
    state = transition(state, { type: 'roof-next', checkpoint: ROOF_SCENES[2]! });
    roof.update(state);
    frames(roof, 1_000);
    const patient = people(roof).get('patient')!;
    expect(patient.playback.clip).toBe('Recline');
    expect(breathes(roof, patient)).toBeGreaterThan(0.004);
    roof.dispose();

    const nain = await open(NainRegion, roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter'));
    const son = people(nain).get('son')!;
    expect(son.playback.clip).toBe('Recline');
    expect(breathes(nain, son)).toBeLessThan(1e-4);
    nain.dispose();

    let lake = stormStart();
    const storm = await open(StormRegion, lake);
    for (const checkpoint of STORM_SCENES.slice(0, STORM_SCENES.indexOf('waking'))) {
      lake = transition(lake, { type: 'storm-next', checkpoint });
      storm.update(lake);
      frames(storm, 100);
    }
    const [asleep] = (storm as unknown as { actors: Actor[] }).actors;
    expect(asleep!.playback.clip).toBe('Recline');
    expect(breathes(storm, asleep!)).toBeGreaterThan(0.004);
    // Risen, and the lake calm, he breathes no faster than anyone who stands.
    for (const checkpoint of ['waking', 'command'] as const) {
      lake = transition(lake, { type: 'storm-next', checkpoint });
      storm.update(lake);
      frames(storm, 8_000);
    }
    expect(asleep!.playback.clip).toBe('Idle');
    const from = asleep!.playback.frame;
    frames(storm, 1_000);
    const { from: first, to } = asleep!.model.animations.find((g) => /Idle$/.test(g.name))!;
    const gone = (asleep!.playback.frame - from + (to - first)) % (to - first);
    expect(gone / (to - first)).toBeCloseTo(1 / asleep!.clipDuration('Idle'), 1);
  }, 60_000);

  it('comes to land and stands there, rather than walking on the spot', async () => {
    const fixture = readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8');
    let state = parseSave(JSON.parse(fixture)).state;
    state.episode.checkpoint = 'calling';
    const lake = await open(LakeRegion, state);
    state = structuredClone(state);
    state.episode.checkpoint = 'return';
    lake.update(state);
    frames(lake, 16_000);
    const four = ['jesus', 'simon', 'james', 'john'];
    for (const id of four) expect(people(lake).get(id)!.playback.clip, id).toBe('Listen');
    outOfStep(hands(lake, four, 3_500), four, 0.002);
  }, 60_000);

  it('lets the net out only until it lies spread, and strains at the full one', async () => {
    const fixture = readFileSync('tests/fixtures/saves/v4-interrupted-lake.json', 'utf8');
    let state = parseSave(JSON.parse(fixture)).state;
    state.episode.checkpoint = 'answer';
    const lake = await open(LakeRegion, state);
    const simon = async (checkpoint: 'lowering' | 'partners') => {
      state = structuredClone(state);
      state.episode.checkpoint = checkpoint;
      lake.update(state);
      const early = hands(lake, ['simon'], 5_000)[0]!;
      frames(lake, 10_000);
      return [early, hands(lake, ['simon'], 4_000)[0]!].map((seen) => Math.max(...travel(seen)));
    };
    const [lowers, holds] = await simon('lowering');
    expect(lowers).toBeGreaterThan(0.1);
    expect(holds).toBeLessThan(0.001);
    const [, strains] = await simon('partners');
    expect(strains).toBeGreaterThan(0.1);
  }, 60_000);
});
