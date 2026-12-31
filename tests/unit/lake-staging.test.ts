import { nearestDistance, posedVertices } from '../helpers/posed-geometry';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StormRegion } from '../../src/scene/regions/storm';
import { handGrip } from '../../src/scene/presentation/attachments';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { AssetLibrary } from '../../src/scene/assets';
import { Actor } from '../../src/scene/actors/actor';
import { TravelerBoat } from '../../src/scene/actors/boat';
import { stormStart } from '../helpers/lake';
import { OPEN_WATER } from '../../src/content/lake/hulls';
import { STORM_SCENES } from '../../src/game/lake/types';
import { STORM_TIMING } from '../../src/content/lake/storm-timing';
import { transition } from '../../src/game/quest';
import { compositionArea } from '../../src/game/presence';
import { Matrix } from '@babylonjs/core/Maths/math.vector';

// Use the real importer, shipped geometry, skins, clips and scene compositions.
// Only transport and the canvas are replaced; no GPU is needed to measure contact.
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

let engine: NullEngine | undefined;
let scene: Scene | undefined;
afterEach(() => {
  scene?.dispose();
  engine?.dispose();
});
function vertices(root: TransformNode, joint: string): Vector3[] {
  for (const node of root.getChildTransformNodes()) node.computeWorldMatrix(true);
  const result: Vector3[] = [];
  for (const mesh of root.getChildMeshes().filter((m) => m.skeleton)) {
    mesh.skeleton!.prepare(true);
    const points = mesh.getPositionData(true)!;
    const joints = mesh.getVerticesData('matricesIndices')!;
    for (let i = 0; i < points.length / 3; i++) {
      if (mesh.skeleton!.bones[joints[i * 4]!]!.name !== joint) continue;
      result.push(
        Vector3.TransformCoordinates(
          Vector3.FromArray(points, i * 3),
          mesh.computeWorldMatrix(true),
        ),
      );
    }
  }
  expect(result.length).toBeGreaterThan(0);
  return result;
}

function points(root: TransformNode): Vector3[] {
  for (const node of root.getChildTransformNodes()) node.computeWorldMatrix(true);
  return [...(root instanceof Mesh ? [root] : []), ...root.getChildMeshes()].flatMap((mesh) => {
    mesh.skeleton?.prepare(true);
    const data = mesh.getPositionData(Boolean(mesh.skeleton));
    return data
      ? Array.from({ length: data.length / 3 }, (_, i) =>
          Vector3.TransformCoordinates(
            Vector3.FromArray(data, i * 3),
            mesh.computeWorldMatrix(true),
          ),
        )
      : [];
  });
}
function bounds(pts: Vector3[]) {
  return {
    min: [
      Math.min(...pts.map((p) => p.x)),
      Math.min(...pts.map((p) => p.y)),
      Math.min(...pts.map((p) => p.z)),
    ],
    max: [
      Math.max(...pts.map((p) => p.x)),
      Math.max(...pts.map((p) => p.y)),
      Math.max(...pts.map((p) => p.z)),
    ],
  };
}
function setup(): NullEngine {
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  engine.getRenderingCanvas = () => ({ clientWidth: 1440, clientHeight: 900 }) as HTMLCanvasElement;
  return engine;
}
function baked(scene: Scene) {
  return scene.meshes
    .filter((m) => m.isEnabled() && m.isVisible && m.getTotalVertices())
    .map((mesh) => {
      mesh.skeleton?.prepare(true);
      const data = mesh.getPositionData(Boolean(mesh.skeleton))!;
      const xyz = Array.from({ length: data.length / 3 }, (_, i) => {
        const p = Vector3.TransformCoordinates(
          Vector3.FromArray(data, i * 3),
          mesh.computeWorldMatrix(true),
        );
        return [p.x, -p.z, p.y];
      });
      const mat = mesh.material as unknown as { diffuseColor?: { asArray(): number[] } };
      return {
        name: mesh.name,
        faceColors: Array.from({ length: mesh.getTotalIndices() / 3 }, (_, i) => {
          const material = mesh.subMeshes
            .find((sub) => i * 3 >= sub.indexStart && i * 3 < sub.indexStart + sub.indexCount)
            ?.getMaterial() as unknown as {
            albedoColor?: { asArray(): number[] };
            diffuseColor?: { asArray(): number[] };
          };
          return material?.albedoColor?.asArray() ?? material?.diffuseColor?.asArray() ?? [1, 1, 1];
        }),
        vertices: xyz,
        indices: Array.from(mesh.getIndices()!),
        colors: Array.from(mesh.getVerticesData('color') ?? []),
        color: mat?.diffuseColor?.asArray() ?? [1, 1, 1],
      };
    });
}
const review: Record<string, unknown> = {};
afterEach(() => {
  if (process.env.LAKE_REVIEW_OUTPUT)
    writeFileSync(process.env.LAKE_REVIEW_OUTPUT, JSON.stringify(review));
});

describe('actual imported lake geometry', () => {
  it('supports the rower’s seat and feet, and keeps both hands on exported oars throughout the stroke', async () => {
    scene = new Scene(setup());
    const lib = new AssetLibrary(scene);
    await lib.load(['boat', 'traveler', 'oar'], () => {});
    const actor = new Actor(lib.instantiate('traveler', 'rower'));
    const parent = new TransformNode('parent', scene),
      boat = new TravelerBoat(lib, parent, actor);
    const distances: number[] = [];
    const bladeHeights: number[] = [];
    for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      boat.pose(true, phase === 0 ? 0 : 0.3, false);
      for (const side of ['left', 'right'] as const) {
        const hand = vertices(actor.root, 'forearm_' + side);
        const oar = points(
          scene.getTransformNodeByName('traveler-oar-' + (side === 'left' ? -1 : 1))!,
        );
        const nearest = nearestDistance(hand, oar);
        distances.push(nearest);
        if (side === 'left') bladeHeights.push(Math.min(...oar.map((p) => p.y)));
        expect(nearest, side + ' hand touches its oar at ' + phase).toBeLessThan(0.1);
      }
      const seat = bounds(points(scene.getMeshByName('rower-seat')!));
      const pelvis = actor.model.socket('body').getAbsolutePosition();
      expect(Math.abs(pelvis.y - seat.max[1]!)).toBeLessThan(0.04);
      expect(pelvis.z).toBeGreaterThan(seat.min[2]!);
      expect(pelvis.z).toBeLessThan(seat.max[2]!);
      // The ordinary hull floor is at +0.07, above the flat exploration water; soles rest against it.
      for (const side of ['left', 'right'])
        expect(Math.abs(bounds(vertices(actor.root, 'leg_' + side)).min[1]! - 0.07)).toBeLessThan(
          0.05,
        );
    }
    // Each blade goes round: into the water ahead, aft through it, and forward through the air.
    // It only slid down one slope and up it again, dragging forward through the water.
    const blade = () => {
      const oar = scene!.getTransformNodeByName('traveler-oar--1')!;
      return Vector3.TransformCoordinates(new Vector3(0, 0, 1.6), oar.computeWorldMatrix(true));
    };
    boat.pose(false, 0, false);
    boat.pose(true, 0, false);
    let last = blade();
    const taken: number[] = [];
    for (let k = 1; k <= 48; k++) {
      const took = boat.pose(true, 0.05, false),
        now = blade();
      if (took) {
        taken.push(k);
        // The boat goes toward +z: the blades are taken as far that way as they reach.
        expect(now.z).toBeGreaterThan(last.z - 0.001);
      }
      const gone = now.z - last.z;
      if (gone < -0.05) expect(now.y, `drawn aft at ${k}`).toBeLessThan(OPEN_WATER + 0.03);
      if (gone > 0.05) expect(now.y, `brought forward at ${k}`).toBeGreaterThan(OPEN_WATER);
      last = now;
    }
    // Once in each stroke of 1.2 seconds, at three quarters of the way round.
    expect(taken).toEqual([18, 42]);
    expect(Math.min(...bladeHeights)).toBeLessThan(0);
    expect(Math.max(...bladeHeights)).toBeGreaterThan(0);
    review.oarBladeHeights = bladeHeights;
    boat.pose(false, 0, true);
    review.rower = baked(scene);
    review.handOarDistances = distances;
    lib.dispose();
  });
  it('supports Jesus’ head on the cushion and torso on the stern platform, with disciples clear of the reclining figure', async () => {
    const region = new StormRegion(setup(), stormStart());
    scene = region.scene;
    await region.load(() => {});
    const jesus = scene.getTransformNodeByName('storm-jesus')!;
    const head = bounds(vertices(jesus, 'head')),
      body = bounds(vertices(jesus, 'body'));
    const cushion = bounds(points(scene.getTransformNodeByName('stern-cushion')!));
    const platform = bounds(points(scene.getMeshByName('stern-platform')!));
    expect(Math.abs(head.min[1]! - cushion.max[1]!)).toBeLessThan(0.025);
    expect(head.min[2]).toBeLessThan(cushion.max[2]!);
    expect(head.max[2]).toBeGreaterThan(cushion.min[2]!);
    expect(Math.abs(body.min[1]! - platform.max[1]!)).toBeLessThan(0.025);
    for (const name of ['storm-simon', 'storm-john']) {
      const other = bounds(vertices(scene.getTransformNodeByName(name)!, 'body'));
      expect(other.max[2]!).toBeLessThan(body.min[2]! - 0.3);
    }
    review.stern = baked(scene);
    review.sleepingContact = { head, cushion, body, platform };
    region.dispose();
  });
  /** The flash lit the hulls and everyone in them, and left the sea about them as dark as before. */
  it('lights the water with the lightning that lights the boat', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    scene = region.scene;
    await region.load(() => {});
    for (const checkpoint of STORM_SCENES.slice(0, 2))
      state = transition(state, { type: 'storm-next', checkpoint });
    region.update(state);
    const staged = region as unknown as {
      time: number;
      compose(): void;
      water: { material: { _colors3: Record<string, { r: number; g: number; b: number }> } };
    };
    const at = (time: number) => {
      staged.time = time;
      staged.compose();
      const { r, g, b } = staged.water.material._colors3.deepColor!;
      return {
        sea: r + g + b,
        sky: region.scene.lights.reduce((sum, light) => sum + light.intensity, 0),
      };
    };
    // Well after the squall has built: at its darkest, and at the height of a flash.
    const seen = Array.from({ length: 200 }, (_, i) => at(4 + i * 0.1)).sort(
      (a, b) => a.sky - b.sky,
    );
    const dark = seen[0]!,
      flash = seen.at(-1)!;
    expect(flash.sky).toBeGreaterThan(dark.sky * 1.1);
    expect(flash.sea).toBeGreaterThan(dark.sea * 1.25);
    // Dark for most of the time between.
    expect(seen[150]!.sea).toBeCloseTo(dark.sea, 5);
    at(20);
    // It keeps its own time: reading on, or opening the storm anew, does not set it off.
    state = transition(state, { type: 'storm-next', checkpoint: 'storm' });
    region.update(state);
    const opened = [0, 0.1, 0.2, 0.3, 0.4, 0.5].map((time) => at(time).sky);
    for (const sky of opened) expect(sky).toBeCloseTo(dark.sky, 5);
    region.dispose();
    engine!.dispose();
    const anew = new StormRegion(setup(), state);
    scene = anew.scene;
    await anew.load(() => {});
    const fresh = anew as unknown as { time: number; compose(): void };
    for (const time of [0, 0.3]) {
      fresh.time = time;
      fresh.compose();
      const sky = anew.scene.lights.reduce((sum, light) => sum + light.intensity, 0);
      expect(sky).toBeCloseTo(dark.sky, 5);
    }
    anew.dispose();
  });
  /**
   * "Several disciples aboard" were two, and at the waking John knelt on the floorboards with a
   * thwart through his body.
   */
  it('seats three disciples in the boat, apart from one another and from the shipped oars', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    scene = region.scene;
    await region.load(() => {});
    const boat = region.scene.getTransformNodeByName('gospel-storm-boat')!;
    const actor = (id: string) => region.scene.getTransformNodeByName('storm-' + id)!;
    const thwart = bounds(points(region.scene.getMeshByName('storm-middle-seat')!));
    const hull = bounds(
      boat
        .getChildMeshes()
        .filter((mesh) => mesh.metadata?.assetId === 'boat')
        .flatMap((mesh) => points(mesh)),
    );
    for (const next of STORM_SCENES) {
      const id = state.lake.chapter.checkpoint ?? 'evening';
      const [simon, james, john] = ['simon', 'james', 'john'].map((who) =>
        bounds(vertices(actor(who), 'body')),
      );
      // Side by side in the bow, neither in the other, with John a pace behind them.
      expect(simon!.min[0]! - james!.max[0]!, id).toBeGreaterThan(0.05);
      expect(john!.min[2]! - Math.max(simon!.max[2]!, james!.max[2]!), id).toBeGreaterThan(0.5);
      for (const side of [-1, 1]) {
        const oar = points(region.scene.getTransformNodeByName('storm-oar-' + side)!);
        // Under the rail, and clear of everyone.
        expect(Math.min(...oar.map((p) => Math.abs(p.x))), id).toBeGreaterThan(0.6);
        for (const who of ['simon', 'james', 'john', 'jesus'])
          expect(
            nearestDistance(oar, posedVertices(actor(who))),
            `${id}: ${who} and an oar`,
          ).toBeGreaterThan(0.04);
      }
      for (const who of ['simon', 'james', 'john']) {
        const all = bounds(posedVertices(actor(who)));
        expect(all.min[0]!, `${id}: ${who}`).toBeGreaterThan(hull.min[0]!);
        expect(all.max[0]!, `${id}: ${who}`).toBeLessThan(hull.max[0]!);
      }
      // Bending over him, John is on the boards and not through them.
      if (id === 'waking') expect(john!.min[1]!).toBeGreaterThan(thwart.max[1]!);
      // Seated and turned to the stern, his feet are before the platform, not through it.
      else {
        const legs = ['leg_left', 'leg_right'].flatMap((leg) => vertices(actor('john'), leg));
        const platform = bounds(points(region.scene.getMeshByName('stern-platform')!));
        expect(Math.max(...legs.map((p) => p.z)), id).toBeLessThan(platform.min[2]!);
      }
      state = transition(state, { type: 'storm-next', checkpoint: next });
      region.update(state);
    }
    region.dispose();
  });
  /** The scene has him stand "with one arm extended"; both hung at his sides as he spoke. */
  it('stretches out his arm over the water at the command, and lowers it in the calm', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    scene = region.scene;
    await region.load(() => {});
    const go = (checkpoint: string) => {
      while (state.lake.chapter.checkpoint !== checkpoint) {
        const next = state.lake.chapter.checkpoint ?? 'evening';
        state = transition(state, { type: 'storm-next', checkpoint: next });
        region.update(state);
      }
    };
    const timed = region as unknown as { time: number; compose(): void };
    const jesus = region.scene.getTransformNodeByName('storm-jesus')!;
    /** How far his hand is held out from his shoulder, and how far below it, in meters. */
    const hand = (time: number) => {
      timed.time = time;
      timed.compose();
      const low = bounds(vertices(jesus, 'forearm_left')),
        body = bounds(vertices(jesus, 'body'));
      return { out: body.min[2]! - low.min[2]!, height: low.max[1]! - body.max[1]!, low };
    };
    go('command');
    const spoken = hand(6);
    expect(spoken.out).toBeGreaterThan(0.25);
    expect(spoken.height).toBeGreaterThan(-0.3);
    expect(hand(30).low).toEqual(spoken.low);
    go('calm');
    // From where it was held, down to his side with no jump between frames.
    let last = hand(0).low.min;
    expect(Math.abs(last[2]! - spoken.low.min[2]!)).toBeLessThan(0.03);
    for (let time = 0.05; time < 2; time += 0.05) {
      const now = hand(time).low.min;
      expect(Math.hypot(...now.map((v, i) => v - last[i]!)), time.toFixed(2)).toBeLessThan(0.12);
      last = now;
    }
    expect(hand(2).out).toBeLessThan(0.1);
    region.dispose();
  });
  /**
   * Mark 4:38 and 4:41: the three spun about on their thwarts between one frame and the next, John
   * from his seat to his knees, and said "Who then is this?" to one another without a glance.
   */
  it('has John climb to his knees to wake him, and the disciples turn to one another at the last', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    const stage = (scene = region.scene);
    await region.load(() => {});
    const timed = region as unknown as { time: number; compose(): void };
    const middle = (name: string, joint: string) => {
      const { min, max } = bounds(vertices(stage.getTransformNodeByName(name)!, joint));
      return min.map((v, i) => (v + max[i]!) / 2);
    };
    /** Which way a head looks. */
    const looks = (name: string) => {
      const head = stage
        .getTransformNodeByName(name)!
        .getChildTransformNodes()
        .find((node) => node.name.endsWith('head'))!;
      head.computeWorldMatrix(true);
      const ahead = Vector3.TransformNormal(new Vector3(0, 0, 1), head.getWorldMatrix());
      return ahead.normalize();
    };
    const names = ['storm-simon', 'storm-john', 'storm-james'];
    const seen = () => names.map((name) => ({ at: middle(name, 'head'), to: looks(name) }));
    let last = seen();
    for (const next of STORM_SCENES.slice(0, -1)) {
      state = transition(state, { type: 'storm-next', checkpoint: next });
      region.update(state);
      const id = state.lake.chapter.checkpoint!;
      for (let time = 0; time <= 2; time += 0.05) {
        timed.time = time;
        timed.compose();
        const now = seen();
        now.forEach(({ at, to }, i) => {
          const when = `${names[i]} ${id} ${time.toFixed(2)}`;
          expect(Math.hypot(...at.map((v, n) => v - last[i]!.at[n]!)), when).toBeLessThan(0.12);
          expect(Math.acos(Math.min(1, Vector3.Dot(to, last[i]!.to))), when).toBeLessThan(0.2);
        });
        last = now;
      }
      if (id === 'waking') {
        // Toward the stern, where Jesus lies.
        for (const { to } of last) expect(to.z).toBeGreaterThan(0.9);
        // Up on his knees, above the two still in their seats.
        expect(last[1]!.at[1]! - last[0]!.at[1]!).toBeGreaterThan(0.2);
      }
      if (id === 'question') {
        const [simon, , james] = last;
        // They sit side by side, and each looks across at the other.
        expect(Math.sign(simon!.to.x)).toBe(Math.sign(james!.at[0]! - simon!.at[0]!));
        expect(Math.sign(james!.to.x)).toBe(Math.sign(simon!.at[0]! - james!.at[0]!));
        expect(Math.abs(simon!.to.x)).toBeGreaterThan(0.6);
      }
    }
    region.dispose();
  }, 60_000);
  it('sits the disciples facing the stern, as rowers do, with the shipped oars inside the hull', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    const stage = (scene = region.scene);
    await region.load(() => {});
    const forward = (name: string) => {
      const node = stage.getTransformNodeByName(name)!;
      node.computeWorldMatrix(true);
      return Vector3.TransformNormal(new Vector3(0, 0, 1), node.getWorldMatrix()).z;
    };
    const facing = () => ({
      jesus: Math.sign(forward('storm-jesus')),
      simon: Math.sign(forward('storm-simon')),
      john: Math.sign(forward('storm-john')),
    });
    const evening = facing();
    expect(evening.simon).toBe(evening.john);
    const boat = bounds(points(stage.getTransformNodeByName('gospel-storm-boat')!));
    for (const side of [-1, 1]) {
      const oar = bounds(points(stage.getTransformNodeByName('storm-oar-' + side)!));
      expect(oar.min[0]!).toBeGreaterThan(boat.min[0]!);
      expect(oar.max[0]!).toBeLessThan(boat.max[0]!);
    }
    for (const next of STORM_SCENES) {
      state = transition(state, { type: 'storm-next', checkpoint: next });
      region.update(state);
      const checkpoint = state.lake.chapter.checkpoint ?? 'evening';
      const now = facing();
      expect(now.simon, checkpoint).toBe(evening.simon);
      expect(now.john, checkpoint).toBe(evening.john);
      // Risen, Jesus faces the disciples who face him.
      if (['command', 'calm', 'question'].includes(checkpoint))
        expect(now.jesus, checkpoint).toBe(-now.simon);
    }
    region.dispose();
  });
  /**
   * Mark 4:39. At "Peace! Be still!" he stood at once a metre forward of the cushion he had
   * lain on the frame before; he now rises from it as he speaks.
   */
  it('raises Jesus from the cushion as he rebukes the wind, rather than standing him at once', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    const stage = (scene = region.scene);
    await region.load(() => {});
    for (const next of STORM_SCENES.slice(0, STORM_SCENES.indexOf('command'))) {
      state = transition(state, { type: 'storm-next', checkpoint: next });
      region.update(state);
    }
    expect(state.lake.chapter.checkpoint).toBe('command');
    const timed = region as unknown as { time: number; compose(): void };
    const jesus = stage.getTransformNodeByName('storm-jesus')!;
    const head = () => bounds(vertices(jesus, 'head'));
    const cushion = bounds(points(stage.getTransformNodeByName('stern-cushion')!));
    // Still at the cushion as the command begins.
    expect(jesus.position.z).toBeLessThan(0.2);
    expect(head().min[1]! - cushion.max[1]!).toBeLessThan(0.3);
    let last = jesus.position.clone();
    let lastHead = head().max[1]!;
    for (let time = 0.05; time <= 2.001; time += 0.05) {
      timed.time = time;
      timed.compose();
      const now = jesus.position.clone();
      const top = head().max[1]!;
      expect(Vector3.Distance(now, last), `${time.toFixed(2)}`).toBeLessThan(0.08);
      expect(Math.abs(top - lastHead), `head at ${time.toFixed(2)}`).toBeLessThan(0.25);
      last = now;
      lastHead = top;
    }
    // Then standing at the stern, well clear of the cushion, to speak.
    expect(jesus.position.z).toBeCloseTo(0.79, 5);
    expect(head().min[1]! - cushion.max[1]!).toBeGreaterThan(0.8);
    region.dispose();
  });
  /** Mark 4:37: the squall arose between one frame and the next, darkness, rain and all. */
  /** Mark 4:39: he rebuked the wind, and the wind ceased; the calm comes at his word, not before it. */
  it('holds the storm while Jesus rises, then lets it cease smoothly at his rebuke', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    scene = region.scene;
    await region.load(() => {});
    const timed = region as unknown as { time: number; rough: number; compose(): void };
    for (const next of STORM_SCENES.slice(0, STORM_SCENES.indexOf('command'))) {
      state = transition(state, { type: 'storm-next', checkpoint: next });
      timed.time = 8;
      timed.compose();
      region.update(state);
    }
    expect(state.lake.chapter.checkpoint).toBe('command');
    const rough = (time: number) => {
      timed.time = time;
      timed.compose();
      return timed.rough;
    };
    // Still the full storm while he rises from the cushion.
    const { rise, calm } = STORM_TIMING;
    for (const share of [0, 0.3, 0.7, 1]) expect(rough(share * rise), `${share}`).toBe(1);
    let last = 1;
    for (let time = rise + 0.05; time <= rise + calm + 0.3; time += 0.05) {
      const now = rough(time);
      expect(now, `${time.toFixed(2)}`).toBeLessThanOrEqual(last);
      expect(last - now, `${time.toFixed(2)}`).toBeLessThan(0.03);
      last = now;
    }
    expect(rough(rise + calm + 0.1)).toBe(0);
    region.dispose();
  });
  it('builds the squall over seconds when the crossing moves on into it, and restores it whole', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    scene = region.scene;
    await region.load(() => {});
    for (const next of STORM_SCENES.slice(0, STORM_SCENES.indexOf('storm'))) {
      state = transition(state, { type: 'storm-next', checkpoint: next });
      region.update(state);
    }
    expect(state.lake.chapter.checkpoint).toBe('storm');
    const timed = region as unknown as { time: number; rough: number; compose(): void };
    expect(timed.rough).toBeLessThan(0.05);
    // Mark 4:37: the boat fills as the waves beat in, rather than holding its depth at once.
    const flood = region.scene.getMeshByName('water-inside-hull')!;
    expect(!flood.isEnabled() || flood.position.y < 0.15).toBe(true);
    let last = timed.rough;
    for (let time = 0.05; time <= 3.001; time += 0.05) {
      timed.time = time;
      timed.compose();
      expect(timed.rough - last, `${time.toFixed(2)}`).toBeLessThan(0.05);
      expect(timed.rough).toBeGreaterThanOrEqual(last);
      // Halfway through, the hull is only half filled.
      if (Math.abs(time - 1.5) < 0.01) expect(flood.position.y).toBeLessThan(0.3);
      last = timed.rough;
    }
    expect(timed.rough).toBe(1);
    expect(flood.isEnabled()).toBe(true);
    expect(flood.position.y).toBeCloseTo(0.39, 5);
    region.dispose();
    // A journey restored in the storm opens in it.
    const restored = new StormRegion(setup(), state);
    scene = restored.scene;
    await restored.load(() => {});
    expect((restored as unknown as { rough: number }).rough).toBe(1);
    restored.dispose();
  });
  /**
   * Read on before a scene had played out, the wind was at once at its height or gone, the other
   * crews' oars out or shipped, and Jesus, still getting up, found standing.
   */
  it('goes on from where the wind, the oars and Jesus were when the storm is read on early', async () => {
    for (const wait of [0.3, 0.9, 1.9, 2.6]) {
      let state = stormStart();
      const region = new StormRegion(setup(), state);
      scene = region.scene;
      await region.load(() => {});
      const timed = region as unknown as { time: number; rough: number; compose(): void };
      const parts = scene.transformNodes.filter((node) =>
        /^(storm-(jesus|simon|john|james)|other-boat-\d-oar-(left|right))$/.test(node.name),
      );
      expect(parts).toHaveLength(8);
      const seen = () => ({
        rough: timed.rough,
        at: parts.map((node) => {
          const world = node.computeWorldMatrix(true);
          return [Vector3.Zero(), new Vector3(0, 0, 1)].map((p) =>
            Vector3.TransformCoordinates(p, world),
          );
        }),
      });
      let last = seen(),
        most = 0;
      for (const checkpoint of STORM_SCENES.slice(0, -1)) {
        state = transition(state, { type: 'storm-next', checkpoint });
        region.update(state);
        for (let t = 0.025; t <= wait; t += 0.025) {
          timed.time = t;
          timed.compose();
          const drawn = seen(),
            what = `${state.lake.chapter.checkpoint} at ${t.toFixed(3)}s, read on every ${wait}s`;
          expect(Math.abs(drawn.rough - last.rough), what).toBeLessThan(0.05);
          drawn.at.forEach((points, i) =>
            points.forEach((point, k) =>
              expect(
                Vector3.Distance(point, last.at[i]![k]!),
                `${what}: ${parts[i]!.name}`,
              ).toBeLessThan(0.12),
            ),
          );
          most = Math.max(most, drawn.rough);
          last = drawn;
        }
      }
      // However it is hurried, there is a storm to rebuke once he has had the time to rise.
      if (wait > STORM_TIMING.rise) expect(most, `${wait}`).toBe(1);
      region.dispose();
    }
  }, 60_000);

  /** Mark 4:36: other boats were also with him. They vanished as the view drew in to the waking. */
  it('keeps the other boats on the water through every scene', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    const stage = (scene = region.scene);
    await region.load(() => {});
    const boats = [0, 1].map((i) => stage.getTransformNodeByName('other-small-boat-' + i)!);
    for (const next of STORM_SCENES) {
      for (const boat of boats) expect(boat.isEnabled(), next).toBe(true);
      state = transition(state, { type: 'storm-next', checkpoint: next });
      region.update(state);
    }
    region.dispose();
  });
  /** Mark 4:36's company is shown where the scene names it, not left behind the reading panel. */
  it.each([
    [1440, 900],
    [390, 844],
    [844, 390],
  ] as const)(
    'frames both other boats and their crews beside the %i×%i reading panel when they are named',
    async (width, height) => {
      for (const id of ['boats', 'calm'] as const) {
        let state = stormStart();
        for (const next of STORM_SCENES) {
          if (next === id) break;
          state = transition(state, { type: 'storm-next', checkpoint: next });
        }
        expect(state.lake.chapter.checkpoint).toBe(id);
        const engine = setup();
        engine.getRenderingCanvas = () =>
          ({ clientWidth: width, clientHeight: height }) as HTMLCanvasElement;
        const region = new StormRegion(engine, state);
        const stage = (scene = region.scene);
        // The reading panel as the browser lays it out: beside the scene on a desktop, below it
        // on a phone, and across the right on a phone held sideways.
        const panel =
          height < 500
            ? { left: 326, right: width - 12, top: 76, bottom: height - 10 }
            : width > 700
              ? { left: width * 0.54, right: width - 12, top: 80, bottom: height - 12 }
              : { left: 10, right: width - 10, top: height * 0.48, bottom: height - 10 };
        region.setReadingBounds(panel);
        await region.load(() => {});
        const camera = stage.activeCamera!;
        stage.render();
        const area = compositionArea(width, height, panel);
        for (const name of [
          'other-small-boat-0',
          'other-small-boat-1',
          'other-boat-rower-0',
          'other-boat-rower-1',
        ]) {
          const node = stage.getTransformNodeByName(name)!;
          const p = Vector3.Project(
            node.getAbsolutePosition(),
            Matrix.Identity(),
            stage.getTransformMatrix(),
            camera.viewport.toGlobal(width, height),
          );
          expect(p.x, `${id} ${name}`).toBeGreaterThan(area.left);
          expect(p.x, `${id} ${name}`).toBeLessThan(area.right);
          expect(p.y, `${id} ${name}`).toBeGreaterThan(area.top);
          expect(p.y, `${id} ${name}`).toBeLessThan(area.bottom);
        }
        region.dispose();
        scene.dispose();
        engine.dispose();
        scene = undefined;
      }
    },
  );
  /** The swell and the rowers' strokes began again from nothing at each scene, all at a jerk. */
  it('rides the same swell from one scene into the next', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    scene = region.scene;
    await region.load(() => {});
    const timed = region as unknown as { time: number; compose(): void };
    const hulls = ['gospel-storm-boat', 'other-small-boat-0', 'other-small-boat-1'].map((name) =>
      region.scene.getTransformNodeByName(name)!,
    );
    const ride = () => hulls.map((hull) => ({ y: hull.position.y, roll: hull.rotation.z }));
    for (const next of STORM_SCENES.slice(0, -1)) {
      // Read on at the crest, where starting over shows the most.
      timed.time = 7.4;
      timed.compose();
      const last = ride();
      state = transition(state, { type: 'storm-next', checkpoint: next });
      region.update(state);
      ride().forEach(({ y, roll }, i) => {
        expect(Math.abs(y - last[i]!.y), `after ${next}: ${i}`).toBeLessThan(0.01);
        expect(Math.abs(roll - last[i]!.roll), `after ${next}: ${i}`).toBeLessThan(0.01);
      });
    }
    region.dispose();
  });
  /** The crews' hands were on the oars in one picture and in their laps in the next, and back. */
  it('has the other crews let go their oars in the squall, and reach for them in the calm', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    scene = region.scene;
    await region.load(() => {});
    const timed = region as unknown as {
      time: number;
      compose(): void;
      crews: { actor: Actor; boat: TransformNode }[];
    };
    const hands = () =>
      timed.crews.flatMap(({ actor, boat }) =>
        (['left', 'right'] as const).map((side) => handGrip(actor, side, boat)),
      );
    let last = hands();
    for (const next of STORM_SCENES.slice(0, -1)) {
      state = transition(state, { type: 'storm-next', checkpoint: next });
      region.update(state);
      for (let k = 0; k <= 100; k++) {
        timed.time = k * 0.05;
        timed.compose();
        const now = hands();
        now.forEach((hand, i) =>
          expect(
            Vector3.Distance(hand, last[i]!),
            `after ${next} at ${timed.time.toFixed(2)}: ${i}`,
          ).toBeLessThan(0.1),
        );
        last = now;
      }
    }
    region.dispose();
  });
  /** As the wind drops, the crews nearby put their oars out again rather than having them pop out. */
  it('swings the other crews’ oars out over the gunwales as the calm comes', async () => {
    let state = stormStart();
    const region = new StormRegion(setup(), state);
    const stage = (scene = region.scene);
    await region.load(() => {});
    const timed = region as unknown as { time: number; compose(): void };
    for (const next of STORM_SCENES.slice(0, STORM_SCENES.indexOf('command'))) {
      state = transition(state, { type: 'storm-next', checkpoint: next });
      timed.time = 8;
      timed.compose();
      region.update(state);
    }
    const oars = [0, 1].flatMap((i) =>
      (['left', 'right'] as const).map((side) =>
        stage.getTransformNodeByName(`other-boat-${i}-oar-${side}`)!,
      ),
    );
    // The blade end, 1.3 m out along the loom from the pivot.
    const blade = () =>
      oars.map((oar) =>
        Vector3.TransformCoordinates(new Vector3(0, 0, 1.3), oar.computeWorldMatrix(true)),
      );
    timed.time = 0;
    timed.compose();
    let last = blade();
    for (let time = 0.05; time <= 4.501; time += 0.05) {
      timed.time = time;
      timed.compose();
      const now = blade();
      for (const [k, p] of now.entries())
        expect(
          Vector3.Distance(p, last[k]!),
          `${oars[k]!.name} at ${time.toFixed(2)}`,
        ).toBeLessThan(0.3);
      last = now;
    }
    region.dispose();
  });
});

it('reserves enough navigable clearance for the imported hull at every heading and cell edge', async () => {
  const { lakeLayouts } = await import('../../src/content/lake/layouts');
  const { waterGrid } = await import('../../src/game/lake/navigation');
  scene = new Scene(setup());
  const lib = new AssetLibrary(scene);
  await lib.load(['boat', 'split_rock', 'cove_headland'], () => {});
  const boat = lib.instantiate('boat', 'clearance-boat');
  boat.root.scaling.set(1.35, 1, 1.25);
  const radius = Math.max(...points(boat.root).map((p) => Math.hypot(p.x, p.z)));
  const rocks = lakeLayouts['galilee-water'].decor
    .filter((p) => p.asset === 'split_rock' || p.asset === 'cove_headland')
    .map((p) => {
      const rock = lib.instantiate(p.asset, 'clearance-' + p.asset);
      rock.root.position.set(p.x, 0, p.z);
      rock.root.scaling.setAll(p.scale ?? 1);
      return bounds(points(rock.root));
    });
  const grid = waterGrid();
  for (let x = grid.min; x <= grid.max; x++)
    for (let z = grid.min; z <= grid.max; z++) {
      if (!grid.walkable({ x, z })) continue;
      for (const rock of rocks) {
        const dx = Math.max(rock.min[0]! - x, 0, x - rock.max[0]!);
        const dz = Math.max(rock.min[2]! - z, 0, z - rock.max[2]!);
        // Minimum separation between the whole square cell and the rock bounds.
        expect(
          Math.hypot(Math.max(0, dx - 0.5), Math.max(0, dz - 0.5)),
          `water cell ${x},${z}`,
        ).toBeGreaterThan(radius);
      }
      expect(22 - Math.abs(x) - 0.5).toBeGreaterThan(radius);
    }
  lib.dispose();
});
