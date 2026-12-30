import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Ray } from '@babylonjs/core/Culling/ray';
import { AssetLibrary } from '../../src/scene/assets';
import { ScenerySightline, SEEN_WHOLE } from '../../src/scene/environment/occlusion';
import { stylePlugin } from '../../src/scene/environment/matte';
import { World } from '../../src/scene/world';
import { examinable } from '../../src/scene/interaction';
import { PausedCadence } from '../../src/scene/presentation/cadence';
import { newGame } from '../../src/game/types';
import { obstacles, isLand } from '../../src/content/region';
import { WalkGrid } from '../../src/game/pathfinding';
import type { Placement } from '../../src/content/region';

vi.mock('@babylonjs/core/Loading/sceneLoader', async (original) => {
  const actual = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return {
    ...actual,
    LoadAssetContainerAsync: (
      source: string,
      scene: Scene,
      options?: import('@babylonjs/core/Loading/sceneLoader').LoadAssetContainerOptions,
    ) =>
      actual.LoadAssetContainerAsync(
        new Uint8Array(readFileSync('public/assets/models/' + source.split('/').at(-1))),
        scene,
        { ...options, pluginExtension: '.glb' },
      ),
  };
});

let engine: NullEngine;
afterEach(() => {
  vi.unstubAllGlobals();
  engine?.dispose();
});
function studio() {
  engine = new NullEngine();
  return new Scene(engine);
}

describe('house sightlines', () => {
  it.each([0.95, 1.3])('detects a narrow obstruction of the torso or head at %sm', (height) => {
    const scene = studio();
    const box = CreateBox('narrow obstruction', { width: 2, depth: 1, height: 0.12 }, scene);
    box.position.y = height;
    const sightline = new ScenerySightline();
    expect(sightline.blocks([box], new Vector3(0, 1, -10), new Vector3(0, 0, 10))).toBe(true);
    box.position.x = 3;
    expect(sightline.blocks([box], new Vector3(0, 1, -10), new Vector3(0, 0, 10))).toBe(false);
  });

  it('counts what hides only the legs when someone should be seen whole', () => {
    const scene = studio();
    const box = CreateBox('low crown', { width: 2, depth: 1, height: 0.12 }, scene);
    box.position.y = 0.65;
    const sightline = new ScenerySightline();
    const camera = new Vector3(0, 1, -10),
      person = new Vector3(0, 0, 10);
    expect(sightline.blocks([box], camera, person)).toBe(false);
    expect(sightline.blocks([box], camera, person, SEEN_WHOLE)).toBe(true);
    box.position.y = -0.4;
    expect(sightline.blocks([box], camera, person, SEEN_WHOLE)).toBe(false);
  });

  it('lets a trace go as the camera comes near, a wall before a crown', () => {
    const scene = studio();
    const box = CreateBox('wall', { width: 4, depth: 2, height: 3 }, scene);
    box.computeWorldMatrix(true);
    const sightline = new ScenerySightline();
    const at = (z: number, kind: 'solid' | 'foliage') =>
      sightline.trace([box], new Vector3(0, 0, z), kind);
    // Its near face stands a meter from its middle.
    expect([-30, -11, -8.5, -6, -1].map((z) => at(z, 'solid'))).toEqual([1, 1, 0.5, 0, 0]);
    expect([-30, -7, -5.5, -4, -1].map((z) => at(z, 'foliage'))).toEqual([1, 1, 0.5, 0, 0]);
  });

  it('ignores a rotated bounding-box corner and geometry beyond the traveler', () => {
    const scene = studio();
    const box = CreateBox('diagonal wall', { width: 8, depth: 0.3, height: 3 }, scene);
    box.position.y = 1.5;
    box.rotation.y = Math.PI / 4;
    const sightline = new ScenerySightline();
    const camera = new Vector3(2.85, 1, -5);
    const player = new Vector3(2.85, 0, -2.9);
    box.computeWorldMatrix(true);
    const to = player.add(new Vector3(0, 0.9, 0));
    const delta = to.subtract(camera);
    const ray = new Ray(camera, delta.normalize(), Vector3.Distance(camera, to));
    const bounds = box.getBoundingInfo().boundingBox;
    expect(ray.intersectsBoxMinMax(bounds.minimumWorld, bounds.maximumWorld)).toBe(true);
    expect(sightline.blocks([box], camera, player)).toBe(false);
    expect(sightline.blocks([box], new Vector3(0, 1, -10), new Vector3(0, 0, 10))).toBe(true);
    expect(sightline.blocks([box], new Vector3(0, 1, -10), new Vector3(0, 0, -5))).toBe(false);
  });

  it('follows parent rotation, scale and elevation, and ignores disabled scenery', () => {
    const scene = studio();
    const root = new TransformNode('placed house', scene);
    const box = CreateBox('wall', { width: 2, depth: 5, height: 3 }, scene);
    box.parent = root;
    box.position.y = 1.5;
    root.position.set(5, 2, 0);
    root.rotation.y = Math.PI / 2;
    root.scaling.setAll(1.3);
    const sightline = new ScenerySightline();
    const camera = new Vector3(5, 3, -10);
    const player = new Vector3(5, 2, 10);
    expect(sightline.blocks([box], camera, player)).toBe(true);
    root.position.x = 10;
    expect(sightline.blocks([box], camera, player)).toBe(false);
    root.position.x = 5;
    root.setEnabled(false);
    expect(sightline.blocks([box], camera, player)).toBe(false);
  });
});

describe('shipped exterior house fading', () => {
  it('uses a reduced-motion camera reset on its first rendered frame', async () => {
    const scene = studio();
    const library = new AssetLibrary(scene);
    await library.load(['house_large'], () => {});
    vi.stubGlobal('document', { hidden: false });
    const camera = new ArcRotateCamera('reset view', 0.4, 0.78, 33, new Vector3(-13, 0, 2), scene);
    const fixture = Object.assign(Object.create(World.prototype), {
      engine,
      scene,
      library,
      camera,
      canvas: { dataset: {} },
      state: newGame(),
      actors: new Map(),
      boats: [],
      cutaways: [],
      occluders: [],
      fadedMeshes: new Set(),
      scenerySightline: new ScenerySightline(),
      player: new TransformNode('traveler', scene),
      actorPlayer: { playback: { clip: 'Idle', frame: 0, action: '' } },
      stage: { setView() {}, tick() {} },
      dataCache: new Map(),
      cadence: new PausedCadence(),
      keys: new Set(),
      reducedMotion: true,
      active: false,
      paused: false,
      pendingRotation: 0,
      lastRender: 0,
      following: { due: () => false },
      simulate() {},
      fitCamera() {},
      tickArrival() {},
      hullRipples: () => [],
    });
    fixture.player.position.set(-13, 0, 0);
    const house = fixture.place({
      asset: 'house_large',
      x: -13,
      z: -4,
      rotation: -Math.PI / 2,
    }) as TransformNode;
    const mesh = house.getChildMeshes().find((m) => m.getTotalVertices())!;
    const render = vi.spyOn(scene, 'render').mockImplementation(() => {});
    fixture.renderFrame();
    expect(stylePlugin(mesh.material!).fade).toBe(1);
    camera.alpha = -Math.PI / 2;
    fixture.renderFrame();
    expect(stylePlugin(mesh.material!).fade).toBe(0.18);
    camera.alpha = 0.4;
    fixture.renderFrame();
    expect(stylePlugin(mesh.material!).fade).toBe(1);
    render.mockRestore();
    library.dispose();
  });

  it.each([false, true])(
    'restores each house after player/camera movement; reduced motion %s',
    async (still) => {
      const scene = studio();
      const library = new AssetLibrary(scene);
      await library.load(['house_large'], () => {});
      const fixture = Object.assign(Object.create(World.prototype), {
        scene,
        library,
        state: newGame(),
        actors: new Map(),
        boats: [],
        occluders: [],
        fadedMeshes: new Set(),
        scenerySightline: new ScenerySightline(),
        player: new TransformNode('traveler', scene),
        camera: { position: new Vector3(-23.095, 23.46, -18.898) },
        reducedMotion: still,
      });
      const place = (p: Placement, id?: string): TransformNode => fixture.place(p, id);
      const blocked = place(
        { asset: 'house_large', x: -13, z: -4, rotation: -Math.PI / 2 },
        'house-target',
      );
      const other = place({ asset: 'house_large', x: 3, z: 13, rotation: 0.08, scale: 1.3 });
      const mesh = blocked.getChildMeshes().find((m) => m.getTotalVertices())!;
      const untouched = other.getChildMeshes().find((m) => m.getTotalVertices())!;
      const bounds = mesh.getBoundingInfo().boundingBox;
      const positions = mesh.getVerticesData('position')!;
      const geometry = (mesh as import('@babylonjs/core/Meshes/mesh').Mesh).geometry;
      const picking = { flag: mesh.isPickable, metadata: mesh.metadata };
      fixture.player.position.set(-13, 0, 0);
      const update = () => {
        for (let i = 0; i < 20; i++) fixture.updateOcclusion(0.05);
      };
      expect(mesh.material).not.toBe(untouched.material);
      expect(fixture.occluders.map((o: { kind: string }) => o.kind)).toEqual(['solid', 'solid']);
      update();
      expect(stylePlugin(mesh.material!).fade).toBeCloseTo(0.18, 2);
      expect(stylePlugin(untouched.material!).fade).toBe(1);

      // Ray picking still hits the unchanged opaque geometry while the shader dissolves it.
      const origin = fixture.camera.position;
      const target = fixture.player.position.add(new Vector3(0, 0.9, 0));
      const delta = target.subtract(origin);
      expect(
        new Ray(origin, delta.normalize(), Vector3.Distance(origin, target)).intersectsMesh(
          mesh,
          true,
        ).hit,
      ).toBe(true);
      expect({ flag: mesh.isPickable, metadata: mesh.metadata }).toEqual(picking);
      expect((mesh as import('@babylonjs/core/Meshes/mesh').Mesh).geometry).toBe(geometry);
      expect(mesh.getVerticesData('position')).toEqual(positions);
      expect(mesh.getBoundingInfo().boundingBox).toBe(bounds);
      const grid = new WalkGrid(obstacles, isLand);
      expect(grid.walkable({ x: -13, z: 0 })).toBe(true);
      expect(grid.walkable({ x: -13, z: -4 })).toBe(false);

      fixture.player.position.set(-19, 0, 0);
      update();
      expect(stylePlugin(mesh.material!).fade).toBeCloseTo(1, 2);
      fixture.player.position.set(-13, 0, 0);
      update();
      expect(stylePlugin(mesh.material!).fade).toBeCloseTo(0.18, 2);
      fixture.camera.position.set(-13, 20, 20);
      update();
      expect(stylePlugin(mesh.material!).fade).toBeCloseTo(1, 2);
      if (still) {
        fixture.camera.position.set(-23.095, 23.46, -18.898);
        fixture.updateOcclusion(0);
        expect(stylePlugin(mesh.material!).fade).toBe(0.18);
        // Right behind its wall the trace would only be dots over all that lies beyond.
        fixture.camera.position.set(-13, 3, -9);
        fixture.updateOcclusion(0);
        expect(stylePlugin(mesh.material!).fade).toBe(0);
      }
      library.dispose();
    },
  );
});

describe('a conversation behind a building', () => {
  it.each([
    ['house_large', 0],
    ['market', 1],
  ] as const)('%s hiding only the legs is drawn at %s', async (asset, drawn) => {
    // On a phone a house stood across Joel and the traveler from the waist down.
    const scene = studio();
    const library = new AssetLibrary(scene);
    await library.load([asset], () => {});
    const people = [new Vector3(0, 0, 6), new Vector3(1.2, 0, 6)];
    const fixture = Object.assign(Object.create(World.prototype), {
      scene,
      library,
      state: newGame(),
      actors: new Map(),
      boats: [],
      occluders: [],
      fadedMeshes: new Set(),
      scenerySightline: new ScenerySightline(),
      player: new TransformNode('traveler', scene),
      camera: { position: new Vector3(0.6, 0, -8), isInFrustum: () => true },
      reducedMotion: true,
      conversationView: { occlusionAnchors: people },
    });
    const building: TransformNode = fixture.place({ asset, x: 0.6, z: 0 });
    const meshes = building.getChildMeshes();
    const sightline = new ScenerySightline();
    const eye = fixture.camera.position as Vector3;
    // Raise the camera until it sees over the building to the waist, but not yet to the feet.
    const hides = (heights?: readonly number[]) =>
      people.some((person) => sightline.blocks(meshes, eye, person, heights));
    while (hides() && eye.y < 40) eye.y += 0.05;
    expect(hides()).toBe(false);
    expect(hides(SEEN_WHOLE)).toBe(true);
    fixture.updateOcclusion(0.05);
    const painted = meshes.find((m) => m.getTotalVertices())!;
    expect(stylePlugin(painted.material!).fade).toBe(drawn);
    library.dispose();
  });
});

describe('the gate of Nain', () => {
  it('gives way, as a house does, to a traveler standing just inside its towers', async () => {
    // Talking to Adina by the well, the traveler stood hidden behind a solid gate tower.
    const scene = studio();
    const library = new AssetLibrary(scene);
    await library.load(['town_gate'], () => {});
    const fixture = Object.assign(Object.create(World.prototype), {
      scene,
      library,
      state: newGame(),
      actors: new Map(),
      boats: [],
      occluders: [],
      fadedMeshes: new Set(),
      scenerySightline: new ScenerySightline(),
      player: new TransformNode('traveler', scene),
      camera: { position: new Vector3(-3.4, 10, -12) },
      reducedMotion: true,
    });
    const gate: TransformNode = fixture.place({ asset: 'town_gate', x: 0, z: -0.3 });
    expect(fixture.occluders.map((o: { kind: string }) => o.kind)).toEqual(['solid']);
    const mesh = gate.getChildMeshes().find((m) => m.getTotalVertices())!;
    fixture.player.position.set(-3.4, 0, 1.6);
    fixture.updateOcclusion(0.05);
    expect(stylePlugin(mesh.material!).fade).toBeCloseTo(0.18, 2);
    fixture.player.position.set(-3.4, 0, 8);
    fixture.updateOcclusion(0.05);
    expect(stylePlugin(mesh.material!).fade).toBe(1);
    library.dispose();
  });
});

describe('Capernaum’s boats', () => {
  it('examine as riding on the water or drawn up on the stones, as each lies', async () => {
    // The two at the jetty, afloat and bobbing, said they were drawn up on the stones.
    const scene = studio();
    const library = new AssetLibrary(scene);
    await library.load(['boat'], () => {});
    const fixture = Object.assign(Object.create(World.prototype), {
      scene,
      library,
      state: newGame(),
      actors: new Map(),
      boats: [],
      occluders: [],
      fadedMeshes: new Set(),
    });
    const text = (p: Placement) =>
      examinable(
        (fixture.place(p) as TransformNode).getChildMeshes().find((m) => m.getTotalVertices())!,
      )?.text;
    expect(text({ asset: 'boat', x: 11.7, z: 6 })).toMatch(/riding on the water/);
    expect(text({ asset: 'boat', x: 6.8, z: -5 })).toMatch(/drawn up on the stones/);
    expect(fixture.boats).toHaveLength(1);
    library.dispose();
  });
});
