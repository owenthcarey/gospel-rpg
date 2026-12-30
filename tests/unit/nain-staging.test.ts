import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Actor } from '../../src/scene/actors/actor';
import { handGrip } from '../../src/scene/presentation/attachments';
import { NainRegion } from '../../src/scene/regions/nain';
import { roadStart, roadAction } from '../helpers/road';
import { gateway } from '../helpers/campaign';
import { transition } from '../../src/game/quest';
import { NAIN_SCENES } from '../../src/game/road/types';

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
let region: NainRegion | undefined;
afterEach(() => {
  region?.dispose();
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

describe('Nain imported-geometry staging', () => {
  it('puts both hands of all four bearers and Jesus’ right hand against the supported rails', async () => {
    engine = new NullEngine();
    // NullEngine's default uniform limit is intentionally tiny; this is CPU geometry inspection.
    engine.getCaps().maxVertexUniformVectors = 1024;
    engine.getRenderingCanvas = () =>
      ({ clientWidth: 1440, clientHeight: 900 }) as HTMLCanvasElement;
    let state = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    for (const checkpoint of NAIN_SCENES.slice(0, 3))
      state = transition(state, { type: 'nain-next', checkpoint });
    region = new NainRegion(engine, state);
    await region.load(() => {});
    for (const [name, side, joints] of [
      ['bearer-0', -1, ['forearm_left', 'forearm_right']],
      ['bearer-1', 1, ['forearm_left', 'forearm_right']],
      ['bearer-2', -1, ['forearm_left', 'forearm_right']],
      ['bearer-3', 1, ['forearm_left', 'forearm_right']],
      ['jesus', -1, ['forearm_right']],
    ] as const) {
      const root = region.scene.getTransformNodeByName(name)!;
      for (const joint of joints) {
        const points = vertices(root, joint).filter((p) => Math.abs(p.z) <= 1.65);
        const nearest = Math.min(...points.map((p) => Math.hypot(p.x - side * 0.6, p.y - 0.84)));
        expect(nearest, name + '/' + joint + ' touches the rail').toBeLessThan(0.09);
      }
    }
  });

  it('keeps everyone standing apart in every tableau, with Jesus clear of the bearers as he meets the widow', async () => {
    engine = new NullEngine();
    engine.getCaps().maxVertexUniformVectors = 1024;
    engine.getRenderingCanvas = () =>
      ({ clientWidth: 1440, clientHeight: 900 }) as HTMLCanvasElement;
    let state = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    region = new NainRegion(engine, state);
    await region.load(() => {});
    const at = (name: string) => region!.scene.getTransformNodeByName(name)!.position;
    const apart = (a: string, b: string) => Math.hypot(at(a).x - at(b).x, at(a).z - at(b).z);
    for (const checkpoint of NAIN_SCENES) {
      region.update(state);
      expect(state.road.chapter.checkpoint).toBe(checkpoint);
      const shown = ['jesus', 'mother', 'son', ...[0, 1, 2, 3].map((i) => 'bearer-' + i)];
      const crowd = Array.from({ length: 10 }, (_, i) => 'neighbor-' + i);
      // The son lies on the bier among the bearers until he is restored.
      const lying = !['restored', 'wonder'].includes(checkpoint);
      for (const a of [...shown, ...crowd])
        for (const b of [...shown, ...crowd])
          if (a < b && !(lying && (a === 'son' || b === 'son')))
            expect(apart(a, b), `${checkpoint}: ${a} and ${b}`).toBeGreaterThan(0.6);
      if (checkpoint === 'procession' || checkpoint === 'compassion')
        for (let i = 0; i < 4; i++)
          expect(apart('jesus', 'bearer-' + i), checkpoint).toBeGreaterThan(0.8);
      if (!lying)
        for (const [a, b] of [
          ['jesus', 'son'],
          ['son', 'mother'],
          ['jesus', 'mother'],
        ] as const)
          expect(apart(a, b), `${checkpoint}: ${a} and ${b}`).toBeGreaterThan(0.8);
      if (checkpoint !== 'wonder') state = transition(state, { type: 'nain-next', checkpoint });
    }
  });

  /**
   * The camera eases from one shot to the next, and the cast jumped to their new places as it
   * began: the followers four metres up the road at once, the bier and its bearers three metres
   * aside halfway through the son's restoring. They walk there instead, and pass clear.
   */
  it('walks the cast between tableaux, never through one another', async () => {
    engine = new NullEngine();
    engine.getCaps().maxVertexUniformVectors = 1024;
    engine.getRenderingCanvas = () =>
      ({ clientWidth: 1440, clientHeight: 900 }) as HTMLCanvasElement;
    let state = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    region = new NainRegion(engine, state);
    await region.load(() => {});
    const staged = region as unknown as { time: number; compose(): void };
    const at = (name: string) => region!.scene.getTransformNodeByName(name)!.position.clone();
    const cast = [
      'jesus',
      'mother',
      'son',
      ...[0, 1, 2, 3].map((i) => 'bearer-' + i),
      ...Array.from({ length: 10 }, (_, i) => 'neighbor-' + i),
    ];
    for (const checkpoint of NAIN_SCENES.slice(0, -1)) {
      const before = Object.fromEntries(cast.map((n) => [n, at(n)]));
      state = transition(state, { type: 'nain-next', checkpoint });
      region.update(state);
      const next = state.road.chapter.checkpoint!;
      let last = before;
      for (let t = 0; t <= 6; t += 0.05) {
        staged.time = t;
        staged.compose();
        const now = Object.fromEntries(cast.map((n) => [n, at(n)]));
        if (t === 0)
          // Nobody is anywhere new the moment the shot begins to change.
          for (const n of cast)
            expect(Math.hypot(now[n]!.x - before[n]!.x, now[n]!.z - before[n]!.z), n).toBeLessThan(
              0.05,
            );
        // The son lies on the bier, or sits up on it, until he steps down to his mother.
        const onBier = Math.abs(now.son!.y) > 0.05;
        for (const a of cast)
          for (const b of cast)
            if (a < b && !(onBier && (a === 'son' || b === 'son')))
              expect(
                Math.hypot(now[a]!.x - now[b]!.x, now[a]!.z - now[b]!.z),
                `${next} at ${t.toFixed(2)}s: ${a} and ${b}`,
              ).toBeGreaterThan(0.55);
        // Each twentieth of a second is a walking step, never a jump.
        for (const n of cast)
          expect(
            Math.hypot(now[n]!.x - last[n]!.x, now[n]!.z - last[n]!.z),
            `${next} at ${t.toFixed(2)}s: ${n}`,
          ).toBeLessThan(0.12);
        last = now;
      }
    }
  });

  /**
   * The four glided sideways out of the gate and off to the roadside with their legs still, and
   * the bier dropped from their hands to the grass between one frame and the next.
   */
  it('has the four walk with the bier in their hands, and set it down', async () => {
    engine = new NullEngine();
    engine.getCaps().maxVertexUniformVectors = 1024;
    engine.getRenderingCanvas = () =>
      ({ clientWidth: 1440, clientHeight: 900 }) as HTMLCanvasElement;
    let state = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    region = new NainRegion(engine, state);
    await region.load(() => {});
    const staged = region as unknown as {
      time: number;
      compose(): void;
      actors: Map<string, Actor>;
      frame: { root: TransformNode };
    };
    const bier = staged.frame.root.position;
    const space = new TransformNode('test-space', region.scene);
    let walked = 0,
      stooped = 0;
    for (const checkpoint of NAIN_SCENES.slice(0, -1)) {
      state = transition(state, { type: 'nain-next', checkpoint });
      region.update(state);
      let last = bier.clone();
      const strides = new Map<string, number>();
      for (let t = 0; t <= 6; t += 0.05) {
        staged.time = t;
        staged.compose();
        const when = `${state.road.chapter.checkpoint} at ${t.toFixed(2)}s`;
        const step = Math.hypot(bier.x - last.x, bier.z - last.z);
        expect(Math.abs(bier.y - last.y), when).toBeLessThan(0.13);
        for (const i of [0, 1, 2, 3]) {
          const bearer = staged.actors.get('bearer-' + i)!,
            { clip, frame } = bearer.playback;
          if (step > 0.001) {
            walked++;
            expect(clip, when).toBe('Carry');
            expect(frame, when).not.toBe(strides.get(bearer.root.name));
          }
          if (clip === 'PickUp') stooped++;
          strides.set(bearer.root.name, frame);
          if (clip !== 'Carry') continue;
          const reach = (['left', 'right'] as const).map((side) => {
            const hand = handGrip(bearer, side, space);
            return Math.hypot(Math.abs(hand.x - bier.x) - 0.6, hand.y - bier.y);
          });
          expect(Math.min(...reach), when).toBeLessThan(0.17);
        }
        last = bier.clone();
      }
    }
    expect(walked).toBeGreaterThan(100);
    expect(stooped).toBeGreaterThan(20);
    expect(bier.y).toBeCloseTo(0.08, 5);
  });

  it('runs the town wall from the gate to its corners and back, with no loose end in view', async () => {
    engine = new NullEngine();
    engine.getCaps().maxVertexUniformVectors = 1024;
    engine.getRenderingCanvas = () =>
      ({ clientWidth: 1440, clientHeight: 900 }) as HTMLCanvasElement;
    region = new NainRegion(engine, roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter'));
    await region.load(() => {});
    // The wall is one merged mesh: read where its stones stand.
    const wall = region.scene.getMeshByName('scenery-batch:low_wall')!;
    const at = wall.getVerticesData(VertexBuffer.PositionKind)!;
    const stones = Array.from({ length: at.length / 3 }, (_, i) => ({
      x: at[i * 3]!,
      z: at[i * 3 + 2]!,
    }));
    /** The widest gap between stones along one run of the wall, from one end to the other. */
    const gap = (along: number[], from: number, to: number) =>
      [from, ...along.filter((v) => v > from && v < to), to]
        .sort((a, b) => a - b)
        .reduce((widest, v, i, all) => Math.max(widest, i ? v - all[i - 1]! : 0), 0);
    const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
    const corner = Math.max(...stones.map((p) => p.x)),
      back = Math.max(...stones.map((p) => p.z));
    for (const side of [-1, 1]) {
      const own = stones.filter((p) => Math.sign(p.x) === side);
      // End to end from the gate's tower to the corner, and back along the flank.
      const front = own.filter((p) => near(p.z, 6)).map((p) => Math.abs(p.x));
      expect(gap(front, 4.6, corner)).toBeLessThan(1);
      const flank = own.filter((p) => near(Math.abs(p.x), corner)).map((p) => p.z);
      expect(gap(flank, 6, back)).toBeLessThan(1);
      // Behind the far houses it closes, corner to corner.
      const rear = own.filter((p) => near(p.z, back)).map((p) => Math.abs(p.x));
      expect(gap(rear, 0, corner)).toBeLessThan(1);
    }
    // Past the farthest house behind the gate.
    expect(back).toBeGreaterThan(23 + 2.5);
  });
});
