import { describe, expect, it } from 'vitest';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { InteractionFeedback } from '../../src/scene/interaction';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { World } from '../../src/scene/world';

/** A drawn piece of scenery as a pick sees it, and how far along the view it lies. */
const piece = (assetId: string, distance: number, placement?: string) => ({
  distance,
  mesh: {
    name: assetId,
    metadata: { assetId, placement },
    isVisible: true,
    isEnabled: () => true,
  } as unknown as AbstractMesh,
});

/**
 * The interaction layer's own look and touch over a scene that picks the nearest piece its
 * predicate accepts, as a ray through the pointer does.
 */
function looking(pieces: ReturnType<typeof piece>[], faded: AbstractMesh[] = []) {
  const feedback = Object.assign(Object.create(InteractionFeedback.prototype), {
    input: {
      canvas: { getBoundingClientRect: () => ({ left: 0, top: 0 }) },
      scene: {
        pick: (_x: number, _y: number, accepts: (mesh: AbstractMesh) => boolean) => {
          const hit = [...pieces]
            .sort((a, b) => a.distance - b.distance)
            .find(({ mesh }) => accepts(mesh));
          return hit ? { hit: true, pickedMesh: hit.mesh, distance: hit.distance } : { hit: false };
        },
      },
      paused: () => false,
      faded: () => new Set(faded),
      touchable: (mesh: AbstractMesh) => mesh.metadata.assetId === 'villager',
      touch: (mesh: AbstractMesh) =>
        mesh.metadata.assetId === 'villager' ? { verb: 'Talk-to', act() {} } : undefined,
    },
  }) as {
    scenery(x: number, y: number, ground?: number): { examine: { name: string } } | undefined;
    touchAt(x: number, y: number, within?: number): { name: string; verb: string } | undefined;
  };
  return feedback;
}

describe('scenery drawn thin in front of the traveler', () => {
  const crown = piece('olive', 20);
  const neighbor = piece('villager', 24, 'home-company-1');
  const jar = piece('amphora', 26);

  it('hides what stands behind it while it is drawn whole', () => {
    const view = looking([crown, neighbor]);
    expect(view.scenery(100, 100)?.examine).toBe(sceneryExamine('olive'));
    expect(view.touchAt(100, 100)).toBeUndefined();
  });

  it('is looked through and greeted through once it has faded', () => {
    const view = looking([crown, neighbor, jar], [crown.mesh]);
    expect(view.scenery(100, 100)?.examine.name).toBe('Villager');
    expect(view.touchAt(100, 100)).toMatchObject({ name: 'Villager', verb: 'Talk-to' });
    // The nearest thing behind it answers, not the one behind that.
    const nearer = piece('amphora', 22);
    const behind = looking([crown, nearer, neighbor], [crown.mesh]);
    expect(behind.scenery(100, 100)?.examine).toBe(sceneryExamine('amphora'));
    expect(behind.touchAt(100, 100)).toBeUndefined();
  });

  it('still answers for itself where nothing else is seen through it', () => {
    expect(looking([crown], [crown.mesh]).scenery(100, 100)?.examine).toBe(sceneryExamine('olive'));
    // What lies behind it under the ground is not seen: the ground is nearer than it.
    const view = looking([crown, neighbor], [crown.mesh]);
    expect(view.scenery(100, 100, 22)?.examine).toBe(sceneryExamine('olive'));
    expect(view.touchAt(100, 100, 22)).toBeUndefined();
  });

  it('looks once, as before, when nothing is faded', () => {
    let picks = 0;
    const view = looking([crown, neighbor]);
    const { scene } = (
      view as unknown as { input: { scene: { pick: (...a: never[]) => unknown } } }
    ).input;
    const pick = scene.pick;
    scene.pick = (...args: never[]) => {
      picks++;
      return pick(...args);
    };
    view.scenery(100, 100);
    expect(picks).toBe(1);
  });
});

describe('what the world counts as faded', () => {
  it('names a crown or a wall once it is more gone than there, and no longer when it returns', () => {
    const meshes = (name: string) => [{ name: name + '-a' }, { name: name + '-b' }];
    const tree = { kind: 'foliage', meshes: meshes('tree'), fade: [{ fade: 1 }], amount: 1 };
    const house = { kind: 'solid', meshes: meshes('house'), fade: [{ fade: 1 }], amount: 1 };
    const far = { kind: 'foliage', meshes: meshes('far'), fade: [{ fade: 1 }], amount: 1 };
    let hiding = [tree, house];
    const world = Object.assign(Object.create(World.prototype), {
      camera: { position: new Vector3(0, 10, -10) },
      player: { position: new Vector3() },
      occluders: [tree, house, far],
      fadedMeshes: new Set(),
      scenerySightline: {
        blocks: (of: unknown) => hiding.some((o) => o.meshes === of),
        trace: () => 1,
      },
      reducedMotion: false,
    }) as unknown as { updateOcclusion(elapsed: number): void; fadedMeshes: Set<unknown> };
    // The first frame of a fade: thinner, but still more there than gone.
    world.updateOcclusion(0.016);
    expect(tree.amount).toBeLessThan(1);
    expect(world.fadedMeshes.size).toBe(0);
    for (let frame = 0; frame < 60; frame++) world.updateOcclusion(0.016);
    expect(tree.amount).toBeCloseTo(0.3, 2);
    expect(house.amount).toBeCloseTo(0.18, 2);
    expect(tree.fade[0]!.fade).toBe(tree.amount);
    expect(world.fadedMeshes).toEqual(new Set([...tree.meshes, ...house.meshes]));
    // The traveler walks out from behind the tree: its crown is whole again and answers first.
    hiding = [house];
    for (let frame = 0; frame < 60; frame++) world.updateOcclusion(0.016);
    expect(tree.amount).toBeCloseTo(1, 2);
    expect([...world.fadedMeshes]).toEqual(house.meshes);
  });
});
