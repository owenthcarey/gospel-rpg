import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { AssetLibrary, sceneAssets } from '../../src/scene/assets';
import { examinable } from '../../src/scene/interaction';
import { sceneryExaminations } from '../../src/content/scenery-examine';
import { GROUND_COVER, assets } from '../../src/content/assets';
import { GroundCover } from '../../src/scene/environment/cover';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StylePlugin, WIND_SHAPES } from '../../src/scene/environment/matte';

vi.mock('@babylonjs/core/Loading/sceneLoader', async (original) => {
  const actual = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return {
    ...actual,
    // Keep the real importer and production options; replace only network transport.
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
afterEach(() => engine?.dispose());

function studio() {
  engine = new NullEngine();
  const scene = new Scene(engine);
  return { scene, library: new AssetLibrary(scene) };
}

describe('matte model imports', () => {
  it('loads the complete catalog without constructing a PBR lookup texture', async () => {
    const { scene, library } = studio();
    const progress = vi.fn();
    await library.load(
      assets.map((asset) => asset.id),
      progress,
    );
    expect(progress).toHaveBeenCalledTimes(assets.length);
    expect(progress).toHaveBeenLastCalledWith(assets.length, assets.length);
    expect(new Set(scene.metadata.assetInventory)).toEqual(
      new Set(assets.map((asset) => asset.id)),
    );
    expect(scene.environmentBRDFTexture).toBeFalsy();
    expect(scene.textures).toHaveLength(0);
    expect(scene.materials).toHaveLength(assets.length);
    expect(scene.materials.every((material) => material instanceof StandardMaterial)).toBe(true);
    library.dispose();
    expect(scene.materials).toHaveLength(0);
    expect(scene.geometries).toHaveLength(0);
  });

  it('shares the matte and converted colors while preserving foliage styling', async () => {
    const { scene, library } = studio();
    await library.load(['olive'], () => {});
    const first = library.instantiate('olive', 'first');
    const second = library.instantiate('olive', 'second');
    const mesh = first.root.getChildMeshes().find((child) => child.getTotalVertices())!;
    const clone = second.root.getChildMeshes().find((child) => child.getTotalVertices())!;
    expect(mesh.material).toBe(clone.material);
    expect(mesh.getVerticesData(VertexBuffer.ColorKind)).toEqual(
      clone.getVerticesData(VertexBuffer.ColorKind),
    );
    const material = mesh.material as StandardMaterial;
    expect(material).toBeInstanceOf(StandardMaterial);
    expect(material.backFaceCulling).toBe(false);
    expect(material.diffuseColor.asArray()).toEqual([1, 1, 1]);
    expect(material.specularColor.asArray()).toEqual([0, 0, 0]);
    expect(material.alpha).toBe(1);
    expect(material.metadata).toEqual({ assetId: 'olive' });
    const plugin = material.pluginManager?.getPlugin('WayStyle') as StylePlugin;
    expect(plugin).toBeInstanceOf(StylePlugin);
    expect(plugin.wind).toEqual(WIND_SHAPES.olive);

    // Check the actual exported color stream, rather than comparing two copies
    // of the same implementation. The source is linear; the shared matte is display-space.
    const bytes = readFileSync('public/assets/models/olive.glb');
    const jsonLength = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
    const accessor = gltf.accessors[gltf.meshes[0].primitives[0].attributes.COLOR_0];
    const bufferView = gltf.bufferViews[accessor.bufferView];
    const offset = 28 + jsonLength + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const colors = mesh.getVerticesData(VertexBuffer.ColorKind)!;
    const stride = accessor.type === 'VEC4' ? 4 : 3;
    expect([5121, 5123, 5126]).toContain(accessor.componentType);
    const componentBytes =
      accessor.componentType === 5121 ? 1 : accessor.componentType === 5123 ? 2 : 4;
    if (componentBytes !== 4) expect(accessor.normalized).toBe(true);
    expect(colors).toHaveLength(accessor.count * stride);
    for (let i = 0; i < colors.length; i++) {
      const component = i % stride;
      const vertexOffset =
        Math.floor(i / stride) * (bufferView.byteStride ?? stride * componentBytes);
      const valueOffset = offset + vertexOffset + component * componentBytes;
      const linear =
        componentBytes === 1
          ? bytes.readUInt8(valueOffset) / 255
          : componentBytes === 2
            ? bytes.readUInt16LE(valueOffset) / 65535
            : bytes.readFloatLE(valueOffset);
      expect(colors[i]).toBeCloseTo(
        component === 3 ? linear : Math.pow(Math.max(0, linear), 1 / 2.2),
        6,
      );
    }
    first.root.dispose();
    second.root.dispose();
    library.dispose();
    expect(scene.materials).toHaveLength(0);
  });
});

/**
 * A pointer between a drying net's cords went through it to the sand behind: the corner read
 * Walk here and a click walked past the net. A spring's scoop rack, open slats on legs, let half
 * the pointer through the same way. A classic clickbox is the whole model.
 */
describe('things of open work', () => {
  it.each([
    // The net hangs upright and is seen from in front; the rack's slats are seen from above.
    ['nets', 'front'],
    ['supply_rack', 'above'],
  ] as const)('%s answers for its gaps, and draws nothing there', async (asset, view) => {
    const { scene, library } = studio();
    await library.load([asset], () => {});
    const thing = library.instantiate(asset, asset, 'target');
    const scenery = library.instantiate(asset, 'scenery-' + asset);
    scenery.root.position.x = 6;
    const camera = new FreeCamera('eye', new Vector3(0, 1, -6), scene);
    camera.setTarget(new Vector3(0, 1, 0));
    scene.render();
    const model = thing.root
      .getChildMeshes()
      .find((m) => m.getTotalVertices() && !m.metadata?.clickbox)!;
    const { minimumWorld: min, maximumWorld: max } = model.getBoundingInfo().boundingBox;
    const ray = (a: number, b: number) =>
      view === 'front'
        ? new Ray(new Vector3(a, b, min.z - 5), new Vector3(0, 0, 1), 20)
        : new Ray(new Vector3(a, max.y + 5, b), new Vector3(0, -1, 0), 20);
    const [aFrom, aTo] = [min.x + 0.05, max.x - 0.05];
    const [bFrom, bTo] =
      view === 'front' ? [min.y + 0.05, max.y - 0.05] : [min.z + 0.05, max.z - 0.05];
    // A ray straight through the model's frame that touches none of it.
    let gap: Ray | undefined;
    for (let a = aFrom; a <= aTo && !gap; a += 0.02)
      for (let b = bFrom; b <= bTo && !gap; b += 0.02)
        if (!scene.pickWithRay(ray(a, b), (m) => m === model)?.hit) gap = ray(a, b);
    expect(gap).toBeDefined();
    expect(scene.pickWithRay(gap!)?.pickedMesh?.metadata?.interactionId).toBe('target');
    // Beside the frame, the pointer still finds nothing of it.
    expect(scene.pickWithRay(ray(min.x - 1, (bFrom + bTo) / 2))?.hit).toBe(false);
    // The box is never drawn, a copy that is only scenery has none, and the count of drawn
    // models is unchanged.
    const boxes = scene.meshes.filter((m) => m.metadata?.clickbox);
    expect(boxes.map((m) => m.metadata.interactionId)).toEqual(['target']);
    expect(scene.getActiveMeshes().data).not.toContain(boxes[0]);
    expect(sceneAssets(scene)[asset]).toMatchObject({ placed: 2, enabled: 2 });
  });

  it('lets open-work scenery answer Examine across its frame, and walking through its gaps', async () => {
    const { scene, library } = studio();
    await library.load(['fish_rack'], () => {});
    const rack = library.instantiate('fish_rack', 'cove-rack');
    library.sceneryShell(rack.root, 'fish_rack');
    new FreeCamera('eye', new Vector3(0, 1, -6), scene).setTarget(new Vector3(0, 1, 0));
    scene.render();
    const drawn = rack.root
      .getChildMeshes()
      .filter((m) => m.getTotalVertices() && !m.metadata?.clickbox);
    const { min, max } = rack.root.getHierarchyBoundingVectors();
    const ray = (x: number, y: number) =>
      new Ray(new Vector3(x, y, min.z - 5), new Vector3(0, 0, 1), 20);
    let gap: Ray | undefined;
    for (let x = min.x + 0.05; x <= max.x - 0.05 && !gap; x += 0.02)
      for (let y = min.y + 0.05; y <= max.y - 0.05 && !gap; y += 0.02)
        if (!scene.pickWithRay(ray(x, y), (m) => drawn.includes(m as never))?.hit) gap = ray(x, y);
    expect(gap).toBeDefined();
    // The right-click that looks for scenery finds the rack in its gap, as the rack.
    const hit = scene.pickWithRay(gap!, (m) => Boolean(examinable(m)));
    expect(examinable(hit!.pickedMesh!)).toBe(sceneryExaminations.fish_rack);
    // An ordinary click passes through the gap to the ground behind it.
    expect(scene.pickWithRay(gap!)?.hit).toBe(false);
    const boxes = scene.meshes.filter((m) => m.metadata?.clickbox);
    expect(boxes.length).toBeGreaterThan(0);
    for (const box of boxes) expect(scene.getActiveMeshes().data).not.toContain(box);
    expect(sceneAssets(scene).fish_rack).toMatchObject({ placed: 1, enabled: 1 });
  });

  it('lets every shrub and clump of flowers answer Examine as a whole plant, and no tuft or pebble', async () => {
    const { scene, library } = studio();
    await library.load([...GROUND_COVER], () => {});
    const cover = new GroundCover(library, {
      radius: 20,
      height: () => 0,
      allowed: () => true,
      density: 2,
    });
    cover.build('high');
    new FreeCamera('eye', new Vector3(0, 12, -12), scene).setTarget(Vector3.Zero());
    scene.render();
    const boxes = () => scene.meshes.filter((m) => m.metadata?.clickbox) as Mesh[];
    expect(
      boxes()
        .map((box) => box.metadata.examine)
        .sort(),
    ).toEqual(['flowers', 'shrub']);
    const extent = (mesh: Mesh) => {
      const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
      const low = [Infinity, Infinity, Infinity],
        high = [-Infinity, -Infinity, -Infinity];
      positions.forEach((value, i) => {
        low[i % 3] = Math.min(low[i % 3]!, value);
        high[i % 3] = Math.max(high[i % 3]!, value);
      });
      return [...low, ...high];
    };
    for (const box of boxes()) {
      const id = box.metadata.examine as 'shrub' | 'flowers';
      const plant = scene.meshes.find((m) => m.metadata?.assetId === id) as Mesh;
      // The plants themselves stay silent: a pick would find one base copy, and only its leaves.
      expect(examinable(plant)).toBeUndefined();
      expect(examinable(box)).toBe(sceneryExaminations[id]);
      // One box the size of one plant around every copy, never drawn and deaf to plain clicks.
      expect(box.thinInstanceCount).toBe(plant.thinInstanceCount);
      expect(box.thinInstanceCount).toBeGreaterThan(3);
      extent(box).forEach((value, i) => expect(value).toBeCloseTo(extent(plant)[i]!, 4));
      expect([box.visibility, box.isPickable]).toEqual([0, false]);
      expect(scene.getActiveMeshes().data).not.toContain(box);
      // The right-click's look down through the middle of the nearest copy finds that copy.
      const middle = cover.nearest(id, { x: 0, z: 0 })!;
      const down = new Ray(new Vector3(middle.x, 6, middle.z), Vector3.Down(), 12);
      const hit = scene.pickWithRay(down, (m) => m === box)!;
      expect(hit.hit).toBe(true);
      expect(hit.pickedPoint!.y).toBeGreaterThan(middle.y);
      expect(hit.pickedPoint!.y).toBeLessThan(1);
      expect(scene.pickWithRay(down)?.hit).toBe(false);
      // Well clear of every copy there is nothing to find, so the box is no bigger than a plant.
      const away = new Ray(new Vector3(60, 6, 60), Vector3.Down(), 12);
      expect(scene.pickWithRay(away, (m) => m === box)?.hit).toBe(false);
      // A plant a butterfly may fly in front of is passed over for the next one along.
      const next = cover.nearest(id, { x: 0, z: 0 }, [{ x: middle.x, z: middle.z }])!;
      expect(Math.hypot(next.x - middle.x, next.z - middle.z)).toBeGreaterThanOrEqual(2.5);
    }
    // Pebbles lie only beside a path, so this pathless field has tufts alone.
    const tufts = scene.meshes.find((m) => m.metadata?.assetId === 'grass_tuft') as Mesh;
    expect(tufts.thinInstanceCount).toBeGreaterThan(boxes()[0]!.thinInstanceCount);
    expect(examinable(tufts)).toBeUndefined();
    // Rebuilding for another quality replaces the boxes; leaving the region takes them away.
    const first = boxes();
    cover.build('low');
    expect(first.every((box) => box.isDisposed())).toBe(true);
    expect(boxes().length).toBeLessThanOrEqual(2);
    cover.dispose();
    expect(boxes()).toHaveLength(0);
    expect(cover.nearest('shrub', { x: 0, z: 0 })).toBeUndefined();
  });
});
