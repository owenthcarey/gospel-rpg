import { describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { World } from '../../src/scene/world';
import { examinable } from '../../src/scene/interaction';
import { sceneryExaminations } from '../../src/content/scenery-examine';
import { JETTY } from '../../src/content/region';

describe('Capernaum’s jetty', () => {
  it('answers Examine as the cove’s jetty does, deck and posts alike, and is still walked over', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    // The real builder, with adapters for the stage's materials and the shadow pass only.
    const world = Object.assign(Object.create(World.prototype), {
      scene,
      stage: { material: (name: string) => new StandardMaterial(name, scene) },
      shadow: { addShadowCaster: vi.fn() },
    });
    world.makeDocks();
    new FreeCamera('eye', new Vector3(10, 8, -6), scene).setTarget(new Vector3(10, 0, JETTY.z));
    scene.render();
    const deck = scene.getMeshByName('jetty-planks')!,
      posts = scene.getMeshByName('jetty-posts')!;
    for (const part of [deck, posts]) {
      // It is built in code, so it names the modelled jetty whose line it shares.
      expect(examinable(part)).toBe(sceneryExaminations.landing_pier);
      expect(part.metadata.assetId).toBeUndefined();
      expect(part.isPickable).toBe(false);
    }
    const down = (x: number, z: number) => new Ray(new Vector3(x, 5, z), Vector3.Down(), 10);
    // Over the eighth plank: the planks lie a finger apart, and a look between them sees water.
    const middle = down(7.7 + 7 * 0.35, JETTY.z);
    // The right-click's look finds the deck; a plain click passes to the ground it stands on.
    expect(scene.pickWithRay(middle, (mesh) => Boolean(examinable(mesh)))?.pickedMesh).toBe(deck);
    expect(scene.pickWithRay(middle)?.hit).toBe(false);
    // A post standing proud of the deck answers too, and the water beside the deck does not.
    expect(scene.pickWithRay(down(8.2, 2), (mesh) => Boolean(examinable(mesh)))?.pickedMesh).toBe(
      posts,
    );
    expect(
      scene.pickWithRay(down(10, JETTY.z + JETTY.depth), (mesh) => Boolean(examinable(mesh)))?.hit,
    ).toBe(false);
    engine.dispose();
  });
});
