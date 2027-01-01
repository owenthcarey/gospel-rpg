import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ROOF_ASSETS } from '../../src/content/assets';
import { houseLayout } from '../../src/content/campaign/layouts';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { ROOF_SCENES, type RoofSceneId } from '../../src/game/campaign/types';
import { DEFAULT_SETTINGS } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { Ray } from '@babylonjs/core/Culling/ray';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Actor } from '../../src/scene/actors/actor';
import { handGrip } from '../../src/scene/presentation/attachments';
import { NainRegion } from '../../src/scene/regions/nain';
import { RoofRegion } from '../../src/scene/regions/roof';
import { posedVertices } from '../helpers/posed-geometry';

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

let engine: NullEngine, region: RoofRegion | NainRegion | undefined;
afterEach(() => {
  region?.dispose();
  region = undefined;
  engine?.dispose();
  vi.unstubAllGlobals();
});
const at = (id: RoofSceneId) => {
  const state = structuredClone(
    parseSave(JSON.parse(readFileSync('tests/fixtures/saves/v5-interrupted-roof.json', 'utf8')))
      .state,
  );
  state.campaign.roof.checkpoint = id;
  return state;
};
function studio() {
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  engine.getRenderingCanvas = () =>
    ({ clientWidth: 1440, clientHeight: 900, dataset: {} }) as unknown as HTMLCanvasElement;
  return engine;
}
async function open(quality: 'high' | 'low' = 'high') {
  studio();
  const roof = new RoofRegion(engine, at('house'), quality);
  region = roof;
  await roof.load(() => {});
  roof.applySettings({ ...DEFAULT_SETTINGS, quality });
  return roof;
}
const shadows = (view: unknown) => (name: string) =>
  (
    view as { stage: { contact: { casters: { node: { name: string }; length: number }[] } } }
  ).stage.contact.casters.find((c) => c.node.name === name);
const shown = (roof: RoofRegion) =>
  [...(roof as unknown as { actors: Map<string, Actor> }).actors].filter(([, a]) =>
    a.root.isEnabled(),
  );

/**
 * The account was staged in a bare earth-floored box on an empty lawn, though the traveler walks
 * into it from the paved and furnished gathering house, among the homes of Capernaum, and is
 * returned there after it.
 */
describe('The house the roof is dug through', () => {
  it('is the gathering house the traveler came in by, floor and furnishings', async () => {
    const roof = await open();
    expect(roof.scene.getMeshByName('house-floor')!.getTotalVertices()).toBeGreaterThan(1000);
    expect(roof.scene.getMeshByName('inhabited-room-textiles')).toBeTruthy();
    const stores = houseLayout.decor.filter((p) => ['lampstand', 'amphora'].includes(p.asset));
    expect(stores.length).toBeGreaterThanOrEqual(2);
    for (const p of stores)
      expect(
        roof.scene.transformNodes.some(
          (n) => Math.hypot(n.position.x - p.x, n.position.z - p.z) < 0.01,
        ),
        p.asset,
      ).toBe(true);
    // The lamp on the stand is lit, as it is in the room.
    expect(roof.scene.getMeshByName('fire-flames')).toBeTruthy();
    for (const p of [...stores, ...capernaumScenery['gathering-house']!])
      expect(ROOF_ASSETS, p.asset).toContain(p.asset);
  });

  it('stands among other homes, none of them between a shot and its people', async () => {
    const roof = await open();
    const homes = roof.scene.transformNodes.filter((n) =>
      /^house-scenery:house(_large)?$/.test(n.name),
    );
    expect(homes.length).toBeGreaterThanOrEqual(4);
    for (const id of ROOF_SCENES) {
      roof.update(at(id));
      const camera = roof.scene.activeCamera!;
      camera.getViewMatrix(true);
      const eye = camera.globalPosition;
      for (const [name, actor] of shown(roof)) {
        const to = actor.root.position;
        for (const home of homes) {
          const dx = to.x - eye.x,
            dz = to.z - eye.z;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((home.position.x - eye.x) * dx + (home.position.z - eye.z) * dz) /
                (dx * dx + dz * dz),
            ),
          );
          expect(
            Math.hypot(home.position.x - eye.x - dx * t, home.position.z - eye.z - dz * t),
            `${id}: ${home.name} before ${name}`,
          ).toBeGreaterThan(3);
        }
      }
    }
  });

  // Mark 2:2: "so that there was no more room, not even around the door".
  it('is full of listeners, who leave the floor the mat comes down to', async () => {
    const roof = await open();
    for (const id of ROOF_SCENES) {
      roof.update(at(id));
      const people = shown(roof).filter(([name]) => /listener|neighbor/.test(name));
      expect(people.length, id).toBeGreaterThanOrEqual(24);
      const seated = people.filter(([name]) => name.startsWith('floor-listener-'));
      for (const [name, actor] of seated) {
        const { x, y, z } = actor.root.position;
        expect(Math.abs(x) < 5.4 && Math.abs(z) < 5.4, `${id}: ${name} inside the walls`).toBe(
          true,
        );
        // Let down so the robe meets the floor, the legs under it.
        expect(y).toBeLessThan(-0.3);
        // From the roof on, the middle and the way from it to the door are clear.
        if (id !== 'house' && id !== 'bearers')
          expect(Math.abs(x) > 1.8 || z > 3.8, `${id}: ${name} off the mat`).toBe(true);
      }
      if (id === 'house')
        expect(seated.filter(([, a]) => Math.abs(a.root.position.x) < 1).length).toBe(4);
      const cast = shown(roof);
      for (let i = 0; i < cast.length; i++)
        for (let j = i + 1; j < cast.length; j++) {
          const [a, b] = [cast[i]![1].root.position, cast[j]![1].root.position];
          if (Math.abs(a.y - b.y) > 2) continue;
          expect(
            Math.hypot(a.x - b.x, a.z - b.z),
            `${id}: ${cast[i]![0]} and ${cast[j]![0]}`,
          ).toBeGreaterThan(0.7);
        }
    }
  });

  it('keeps half the crowd at the lower quality, on both sides of the room', async () => {
    const roof = await open('low');
    const seated = shown(roof).filter(([name]) => name.startsWith('floor-listener-'));
    expect(seated.length).toBe(6);
    roof.update(at('forgiven'));
    const xs = seated.map(([, a]) => a.root.position.x);
    expect(xs.filter((x) => x < 0).length).toBeGreaterThanOrEqual(2);
    expect(xs.filter((x) => x > 0).length).toBeGreaterThanOrEqual(2);
  });

  /**
   * The mat stopped a hand's breadth over the floor, and he lay from its middle on, his head and
   * shoulders past its end with the foot half of it bare.
   */
  it('lets the mat down onto the floor, with the man lying along it', async () => {
    const roof = await open();
    const { actors, mat } = roof as unknown as {
      actors: Map<string, Actor>;
      mat: { root: Actor['root'] };
    };
    const man = actors.get('patient')!.root;
    const span = (points: { x: number; y: number; z: number }[], k: 'x' | 'y' | 'z') =>
      [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))] as const;
    for (const id of ['bearers', 'forgiven', 'question', 'authority'] as const) {
      roof.update(at(id));
      const bed = posedVertices(mat.root),
        lying = ['head', 'leg_left'].flatMap((joint) => posedVertices(man, joint));
      const [foot, head] = span(lying, 'z'),
        [near, far] = span(bed, 'z');
      expect(foot, id).toBeGreaterThan(near);
      expect(head, id).toBeLessThan(far);
      expect(Math.abs(foot - near - (far - head)), id).toBeLessThan(0.05);
      // His heels are on the reed, not over it or sunk through it.
      const heels = span(posedVertices(man, 'leg_left'), 'y')[0] - mat.root.position.y;
      expect(heels, id).toBeGreaterThan(0.06);
      expect(heels, id).toBeLessThan(0.1);
      if (id !== 'bearers') expect(Math.abs(span(bed, 'y')[0]), id).toBeLessThan(0.01);
    }
    // He gets up from the place he lay in.
    const lay = man.position.clone();
    roof.update(at('rise'));
    expect(man.position.subtract(lay).length()).toBeLessThan(0.05);
  });

  /** They held their hands out to a mat a forearm away, and the ropes came up at their feet. */
  it('puts the mat’s poles and its ropes in the four bearers’ hands', async () => {
    const roof = await open();
    const { actors, mat, ropes, scene } = roof as unknown as {
      actors: Map<string, Actor>;
      mat: { root: TransformNode };
      ropes: Mesh[];
      scene: Scene;
    };
    const space = new TransformNode('test-space', scene);
    const hands = (i: number) =>
      (['left', 'right'] as const).map((side) => handGrip(actors.get('bearer-' + i)!, side, space));
    roof.update(at('bearers'));
    const { x, y, z } = mat.root.position;
    for (let i = 0; i < 4; i++) {
      const near = hands(i).map((hand) => {
        // The poles run the mat's length, half a meter either side of its middle.
        const beyond = Math.max(Math.abs(hand.z - z) - 1.1, 0);
        return Math.hypot(Math.abs(hand.x - x) - 0.5, hand.y - y - 0.06, beyond);
      });
      expect(Math.min(...near), 'bearer ' + i).toBeLessThan(0.07);
    }
    roof.update(at('roof'));
    for (let i = 0; i < 4; i++) {
      const data = ropes[i]!.getVerticesData('position')!;
      const cord = Array.from({ length: data.length / 3 }, (_, n) =>
        Vector3.FromArray(data, n * 3),
      );
      for (const hand of hands(i))
        expect(Math.min(...cord.map((p) => p.subtract(hand).length()))).toBeLessThan(0.03);
      // Its other end is at the mat's own corner.
      const foot = Math.min(...cord.map((p) => p.y));
      expect(Math.abs(foot - mat.root.position.y - 0.06)).toBeLessThan(0.05);
    }
  });

  /**
   * Mark 2:4: five seconds on, the man let down through the roof had sunk from sight behind its
   * edge, and whoever read on looked at four men holding ropes into an empty hole.
   */
  it('keeps the man in sight through the opening for as long as the scene is read', async () => {
    const roof = await open();
    const staged = roof as unknown as {
      actors: Map<string, Actor>;
      roof: { root: TransformNode };
      time: number;
      compose(dt: number): void;
    };
    roof.update(at('roof'));
    const { root } = staged.actors.get('patient')!;
    const planes = staged.roof.root.getChildMeshes().filter((m) => m.getTotalVertices() > 0);
    let last = Infinity;
    for (const time of [0, 1, 2, 4, 6, 10, 60]) {
      staged.time = time;
      staged.compose(0);
      const camera = roof.scene.activeCamera!;
      camera.computeWorldMatrix();
      for (const mesh of planes) mesh.computeWorldMatrix(true);
      for (const joint of ['head', 'body']) {
        const points = posedVertices(root, joint);
        const hidden = points.filter((p) => {
          const toward = camera.globalPosition.subtract(p);
          const ray = new Ray(p, toward.normalizeToNew(), toward.length());
          return planes.some((mesh) => ray.intersectsMesh(mesh as Mesh).hit);
        });
        expect(hidden.length / points.length, `${joint} at ${time}s`).toBeLessThan(0.1);
      }
      // Lower at each look, until he is well beneath the roof.
      expect(root.position.y).toBeLessThanOrEqual(last);
      last = root.position.y;
    }
    expect(last).toBeLessThan(2.6);
  });

  /**
   * The mat was let down in seven seconds, and the four went on paying out cord above it for as
   * long as the page lay open, every hand in step with the other three.
   */
  it('has the four let the cord out only while the mat goes down, each in his own time', async () => {
    const roof = await open();
    const { actors, mat } = roof as unknown as {
      actors: Map<string, Actor>;
      mat: { root: TransformNode };
    };
    const staged = roof as unknown as { time: number; compose(dt: number): void };
    /** How high each one's right hand is, over his own feet. */
    const hands = () =>
      [0, 1, 2, 3].map((i) => {
        const bearer = actors.get('bearer-' + i)!;
        return handGrip(bearer, 'right', bearer.root).y;
      });
    roof.update(at('roof'));
    roof.setPaused(false);
    const play = (from: number, to: number) => {
      const seen: number[][] = [];
      for (let time = from; time < to; time += 0.05) {
        staged.time = time;
        staged.compose(0.05);
        seen.push([...hands(), mat.root.position.y]);
      }
      return seen;
    };
    const travel = (seen: number[][], i: number) =>
      Math.max(...seen.map((row) => row[i]!)) - Math.min(...seen.map((row) => row[i]!));
    const lowering = play(0.05, 3);
    for (let i = 0; i < 4; i++) expect(travel(lowering, i), `bearer ${i}`).toBeGreaterThan(0.15);
    // No two of them move as one.
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 2],
      [1, 3],
      [2, 3],
    ] as const)
      expect(Math.max(...lowering.map((row) => Math.abs(row[a]! - row[b]!)))).toBeGreaterThan(0.04);
    play(3, 7.5);
    const hangs = play(7.5, 30);
    expect(travel(hangs, 4), 'the mat').toBeLessThan(0.001);
    for (let i = 0; i < 4; i++) expect(travel(hangs, i), `bearer ${i}`).toBeLessThan(0.001);
  });

  /** Read on while Jesus held out his hand, and the hand was at his side in the next picture. */
  it('raises and lowers a hand between scenes, rather than finding it up or down', async () => {
    const roof = await open();
    const staged = roof as unknown as {
      actors: Map<string, Actor>;
      time: number;
      paused: boolean;
      compose(dt: number): void;
    };
    staged.paused = false;
    const jesus = staged.actors.get('jesus')!;
    const hands = () => {
      const points = posedVertices(jesus.root, 'forearm_right').concat(
        posedVertices(jesus.root, 'forearm_left'),
      );
      return points.reduce((sum, p) => sum.addInPlace(p), Vector3.Zero()).scale(1 / points.length);
    };
    const step = () => {
      staged.time += 0.04;
      staged.compose(0.04);
      return hands();
    };
    const rest = step();
    let last = rest;
    const move = (steps: number, scene: string) => {
      for (let k = 0; k < steps; k++) {
        const now = step();
        expect(Vector3.Distance(now, last), `${scene} ${k}`).toBeLessThan(0.07);
        last = now;
      }
    };
    roof.update(at('forgiven'));
    move(25, 'forgiven');
    expect(Vector3.Distance(last, rest)).toBeGreaterThan(0.1);
    roof.update(at('question'));
    move(12, 'question');
    expect(Vector3.Distance(last, rest)).toBeLessThan(0.05);
  });

  /** He went out backwards, his mat held before him toward the teacher, and trod in place outside. */
  it('has him turn to his mat, take it up, and walk home facing the way he goes', async () => {
    const roof = await open();
    const staged = roof as unknown as {
      actors: Map<string, Actor>;
      time: number;
      compose(dt: number): void;
    };
    const { root } = staged.actors.get('patient')!;
    /** The way he faces, as the way he would go by it. */
    const facing = () => ({ x: -Math.sin(root.rotation.y), z: -Math.cos(root.rotation.y) });
    let last = root.position.clone();
    const play = (from: number, to: number, seen: (time: number, moved: Vector3) => void) => {
      for (let time = from; time < to; time += 0.05) {
        staged.time = time;
        staged.compose(0.05);
        seen(time, root.position.subtract(last));
        last = root.position.clone();
      }
    };
    roof.update(at('rise'));
    roof.setPaused(false);
    last = root.position.clone();
    play(0, 9, (time, moved) => {
      expect(moved.length(), time.toFixed(2)).toBeLessThan(0.1);
      // Stooping, he faces the mat that lies toward the teacher.
      if (time > 1.85 && time < 2.55) expect(facing().z).toBeGreaterThan(0.95);
      if (moved.z < -0.01) expect(facing().z).toBeLessThan(-0.95);
    });
    expect(root.position.z).toBeCloseTo(-7.5, 5);
    roof.update(at('amazement'));
    play(0, 14, (time, moved) => {
      expect(moved.length(), time.toFixed(2)).toBeLessThan(0.1);
      const { x, z } = facing(),
        ahead = (x * moved.x + z * moved.z) / (Math.hypot(moved.x, moved.z) || 1);
      if (time > 0.1 && time < 10.5) expect(ahead, time.toFixed(2)).toBeGreaterThan(0.1);
    });
    expect(root.position.z).toBeCloseTo(-20, 5);
  });

  /**
   * Read on while he was still getting up, he was found already at the door, six meters off with
   * the mat in his hands, and those in the doorway turned about in a frame.
   */
  it('has him finish rising and walk out though the account is read on early', async () => {
    for (const early of [0.3, 0.9, 1.9, 2.8, 4.5, 5]) {
      region?.dispose();
      const roof = await open();
      const staged = roof as unknown as { time: number; compose(dt: number): void };
      roof.update(at('forgiven'));
      const watched = shown(roof).filter(([name]) => /^(patient|doorway-listener-\d)$/.test(name));
      expect(watched).toHaveLength(6);
      const seen = () =>
        watched.map(([, { root }]) => ({ at: root.position.clone(), turn: root.rotation.y }));
      let last: ReturnType<typeof seen> | undefined;
      const play = (id: RoofSceneId, seconds: number) => {
        roof.update(at(id));
        roof.setPaused(false);
        for (let time = 0.025; time <= seconds; time += 0.025) {
          // A frame is drawn between any two of these, and settles where everyone stands.
          watched[0]![1].root.getScene().incrementRenderId();
          staged.time = time;
          staged.compose(0.025);
          const drawn = seen();
          drawn.forEach(({ at: now, turn }, i) => {
            if (!last) return;
            const what = `${watched[i]![0]}, ${id} at ${time.toFixed(3)}s, read on at ${early}s`;
            expect(now.subtract(last[i]!.at).length(), what).toBeLessThan(0.1);
            const turned = turn - last[i]!.turn;
            expect(Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))), what).toBeLessThan(
              0.6,
            );
          });
          last = drawn;
        }
      };
      play('authority', 0.5);
      play('rise', early);
      play('amazement', 20);
      const man = watched.find(([name]) => name === 'patient')![1];
      expect(man.root.position.z, `${early}`).toBeLessThan(-7.5);
      expect(man.playback.clip).toBe('MatCarry');
      // Come home down the lane he stands facing along it. On his mark he turned right about.
      expect(man.root.position.z, `${early}`).toBeCloseTo(-20, 1);
      expect(Math.cos(man.root.rotation.y), `${early}`).toBeGreaterThan(0.99);
    }
  }, 60_000);

  /**
   * The mottled grass about the house stopped on a straight line 18 m out, with flat green past
   * it, and the street ended on the same line.
   */
  it('stands on ground that runs on into the land about it, street and all', async () => {
    const check = (scene: Scene, floor: string, ways: string, reserve: number, far: number) => {
      const ground = scene.getMeshByName(floor) as Mesh,
        hills = scene.getMeshByName('backdrop-terrain') as Mesh;
      const painted = (mesh: Mesh) => {
        const at = mesh.getVerticesData('position')!,
          colors = mesh.getVerticesData('color')!,
          out = new Map<string, number[]>();
        for (let k = 0; k < at.length / 3; k++)
          out.set(
            `${Math.round(at[k * 3]!)},${Math.round(at[k * 3 + 2]!)}`,
            [0, 1, 2].map((c) => colors[k * 4 + c]!),
          );
        return out;
      };
      const [near, past] = [painted(ground), painted(hills)];
      let met = 0;
      for (const [key, colors] of past) {
        const [x, z] = key.split(',').map(Number) as [number, number];
        if (z !== -reserve || Math.abs(x) > 18 || !near.has(key)) continue;
        met++;
        colors.forEach((c, k) => expect(near.get(key)![k], key).toBeCloseTo(c, 2));
      }
      expect(met).toBeGreaterThan(6);
      const at = scene.getMeshByName(ways)!.getVerticesData('position')!;
      let south = 0;
      for (let k = 2; k < at.length; k += 3) south = Math.min(south, at[k]!);
      expect(south).toBeLessThan(-far);
    };
    const roof = await open();
    check(roof.scene, 'house-surroundings', 'lanes-by-the-house', 18, 45);
    roof.dispose();
    region = undefined;
    const nain = new NainRegion(engine, at('house'), 'high');
    region = nain;
    check(nain.scene, 'nain-earth', 'gate-road', 21, 45);
  }, 60_000);

  it('puts a shadow under everyone standing, and one the mat’s length under the man on it', async () => {
    const roof = await open('low');
    const casts = shadows(roof);
    roof.update(at('forgiven'));
    expect(casts('jesus')).toBeTruthy();
    expect(casts('neighbor-0')).toBeTruthy();
    expect(casts('patient')).toBeUndefined();
    expect(casts('lowered-mat')!.length).toBeGreaterThan(1.5);
    roof.update(at('amazement'));
    expect(casts('patient')).toBeTruthy();
  });
});

it('does the same at the gate of Nain, for the bier and the young man given back', async () => {
  const state = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8')),
  ).state;
  region = new NainRegion(studio(), state, 'low');
  await region.load(() => {});
  const casts = shadows(region);
  expect(casts('jesus')).toBeTruthy();
  expect(casts('son')).toBeUndefined();
  expect(casts('procession-frame')!.length).toBeGreaterThan(1.5);
  const after = structuredClone(state);
  after.road.chapter.checkpoint = 'wonder';
  region.update(after);
  expect(casts('son')).toBeTruthy();
});
