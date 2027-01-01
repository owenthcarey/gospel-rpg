import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { heldAssets } from '../../src/content/life/presentation';
import { HELD_ITEMS } from '../../src/game/campaign/types';
import { Actor } from '../../src/scene/actors/actor';
import { LifeActivity } from '../../src/scene/actors/life';
import { AssetLibrary, type Model } from '../../src/scene/assets';
import { handGrip } from '../../src/scene/presentation/attachments';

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
afterEach(() => engine?.dispose());

/** Edges of everything drawn under a node, in the world's meters. */
function edges(root: TransformNode): [Vector3, Vector3][] {
  return root.getChildMeshes().flatMap((mesh) => {
    const world = mesh.computeWorldMatrix(true),
      data = mesh.getVerticesData('position') ?? [],
      indices = mesh.getIndices() ?? [];
    const at = (i: number) =>
      Vector3.TransformCoordinates(Vector3.FromArray(data, indices[i]! * 3), world);
    return Array.from({ length: indices.length }, (_, i): [Vector3, Vector3] => [
      at(i),
      at(i % 3 === 2 ? i - 2 : i + 1),
    ]);
  });
}
const apart = (point: Vector3, [a, b]: [Vector3, Vector3]) => {
  const along = b.subtract(a);
  const t = Vector3.Dot(point.subtract(a), along) / (along.lengthSquared() || 1);
  return Vector3.Distance(point, a.add(along.scale(Math.max(0, Math.min(1, t)))));
};

/**
 * The cord, the folded mat, the brace and the cart's handle hung up to a hand's breadth beneath
 * the hands that carried them, the handle's ends inside the robe, and nothing held the scoop.
 */
it.each(HELD_ITEMS)('puts the %s in the hands that carry it', async (id) => {
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  const scene = new Scene(engine),
    library = new AssetLibrary(scene);
  await library.load([...new Set(['traveler' as const, ...Object.values(heldAssets)])], () => {});
  const player = new Actor(library.instantiate('traveler', 'player'));
  const life = new LifeActivity(library, player, 'galilean-road');
  const { root } = (life as unknown as { held: Map<string, Model> }).held.get(id)!;
  root.setEnabled(true);
  player.sampleAt('Carry', 0);
  player.root.computeWorldMatrix(true);
  const space = new TransformNode('test-space', scene);
  const drawn = edges(root);
  const gaps = (['left', 'right'] as const)
    .map((side) => handGrip(player, side, space))
    .map((hand) => Math.min(...drawn.map((edge) => apart(hand, edge))))
    .sort((a, b) => a - b);
  // A scoop is held by its handle, in one hand; everything else in both.
  const held = id === 'channel-scoop' ? gaps[0]! : gaps[1]!;
  expect(held).toBeLessThan(0.075);
});
