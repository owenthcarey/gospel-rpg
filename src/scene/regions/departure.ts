import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { GROUND_COVER, type ActorAsset, type AssetId } from '../../content/assets';
import { REEDS_OUT, bankReach } from '../../content/lake/coast';
import { pathDistance } from '../../content/terrain';
import type { Point } from '../../game/types';
import { Actor } from '../actors/actor';
import type { AssetLibrary } from '../assets';
import type { ContactShadows } from '../environment/contact';
import { GroundCover } from '../environment/cover';
import { Fire } from '../environment/fire';
import { shoreGround, shorelineBank, wornPaths } from '../presentation/ground';

export const DEPARTURE_ASSETS: readonly AssetId[] = [
  'farm_shelter',
  'campfire',
  'olive',
  'cypress',
  'bench',
  'fish_rack',
  'reed_bank',
  'amphora',
  'villager',
  'hannah',
  ...GROUND_COVER,
];
interface Standing extends Point {
  asset: AssetId;
  y?: number;
  rotation?: number;
  scale?: number;
}
/** Meters inland and to either side. Here `z` runs up the shore from the water's edge. */
const DEPTH = 45,
  BREADTH = 66,
  /** The sand along the water. */
  BEACH = 0.9;
/** The water's edge, bending in and out along the shore as the cove's does. */
export const departureEdge = (x: number): number =>
  Math.sin(x * 0.21 + 0.6) * 0.9 + Math.sin(x * 0.083) * 1.3;
/** The lake's level under its boats and along this shore. */
export const WATER_LEVEL = -0.2;
/** A bed of reeds in the shallows, its mud half under water, lying along the shore there. */
const reedsAt = (x: number, scale = 1): Standing => ({
  asset: 'reed_bank',
  x,
  z: departureEdge(x) - bankReach(WATER_LEVEL) - REEDS_OUT,
  y: WATER_LEVEL - 0.03,
  rotation: -Math.atan(departureEdge(x + 0.5) - departureEdge(x - 0.5)),
  scale,
});
/** The cove's shelter, its driftwood fire, fish rack and trees. */
export const COVE: readonly Standing[] = [
  { asset: 'farm_shelter', x: -13.5, z: 11 },
  { asset: 'bench', x: -12.5, z: 7.8 },
  { asset: 'campfire', x: -8.6, z: 8.6, rotation: 2.2 },
  { asset: 'fish_rack', x: -15.5, z: 4.2, rotation: 0.05 },
  { asset: 'amphora', x: -13.6, z: 3.6, scale: 0.9 },
  reedsAt(-19),
  reedsAt(6.5, 0.9),
  { asset: 'olive', x: -18.5, z: 8, scale: 1.4 },
  { asset: 'olive', x: -3.5, z: 13.5, scale: 1.15 },
  { asset: 'olive', x: 5, z: 9, scale: 1.25 },
  { asset: 'olive', x: -24, z: 15, scale: 1.2 },
  { asset: 'olive', x: -11, z: 21, scale: 1.3 },
  { asset: 'olive', x: 13, z: 12, scale: 1.2 },
  { asset: 'olive', x: -31, z: 9, scale: 1.1 },
  { asset: 'cypress', x: -7.5, z: 17.5, scale: 1.2 },
  { asset: 'cypress', x: 9, z: 18, scale: 1.1 },
  { asset: 'cypress', x: -27, z: 22, scale: 1.25 },
  { asset: 'rock', x: -25, z: -0.4, scale: 2 },
  { asset: 'rock', x: -22, z: -2.6, scale: 1.3 },
  { asset: 'cove_headland', x: 17, z: 0.4, scale: 2 },
  { asset: 'rock', x: 27, z: -1, scale: 2 },
];
export const WAYS: [Point, Point, number][] = [
  [{ x: -7, z: 2.6 }, { x: -7.4, z: 7.4 }, 2.2],
  [{ x: -14, z: 7 }, { x: 0.5, z: 7.2 }, 1.8],
];
/** Mark 4:36: "Leaving the multitude". They stand along the water to see the boats go. */
const MULTITUDE: readonly (readonly [number, number])[] = [
  [-7.2, 2],
  [-5.6, 2.6],
  [-8.7, 2.5],
  [-6.4, 3.3],
  [-9.9, 1.9],
  [-4.2, 2],
  [-8, 3.7],
  [-10.6, 3.1],
  [-3, 2.9],
  [-5.2, 4.1],
  [-11.8, 2.2],
  [-1.7, 2.2],
];

/** The shore the boats have put out from, drawn back from them as they go. */
export class DepartureShore {
  readonly root: TransformNode;
  private people: Actor[] = [];
  private fire?: Fire;
  private cover?: GroundCover;
  private grown?: 'high' | 'low';
  constructor(
    private scene: Scene,
    material: (name: string, hex: string) => StandardMaterial,
  ) {
    this.root = new TransformNode('departure-shore', scene);
    // Built as every lake shore is, with its water to the east, and turned to face the boats.
    const land = new TransformNode('departure-land', scene);
    land.parent = this.root;
    land.rotation.y = Math.PI / 2;
    const edge = (z: number) => -departureEdge(z);
    const ground = shoreGround(scene, 'departure-ground', {
      reserve: { minX: -DEPTH, maxX: 4, minZ: -BREADTH, maxZ: BREADTH },
      style: 'shore',
      shoreline: edge,
      beach: BEACH,
    });
    ground.material = material('departure-earth', '#ffffff');
    const bank = shorelineBank(scene, 'departure-bank', edge, -BREADTH, BREADTH);
    const ways = wornPaths(scene, 'departure-ways', WAYS);
    for (const mesh of [ground, bank]) mesh.parent = land;
    ways.parent = this.root;
    for (const mesh of [ground, bank, ways]) mesh.isPickable = false;
  }
  build(library: AssetLibrary, contact: ContactShadows): void {
    for (const p of COVE) {
      const { root } = library.instantiate(p.asset, 'departure:' + p.asset);
      root.parent = this.root;
      root.position.set(p.x, p.y ?? (['rock', 'cove_headland'].includes(p.asset) ? -0.1 : 0), p.z);
      root.rotation.y = p.rotation ?? 0;
      root.scaling.setAll(p.scale ?? 1);
    }
    const hearth = COVE.find((p) => p.asset === 'campfire')!;
    this.cover = new GroundCover(library, {
      center: { x: -4, z: 20 },
      radius: 30,
      seed: 6,
      height: () => 0,
      parent: this.root,
      pathDistance: (p) => pathDistance(p, WAYS),
      allowed: (p) =>
        p.z > departureEdge(p.x) + BEACH + 0.6 &&
        p.z < DEPTH - 2 &&
        !COVE.some(
          ({ asset, x, z, scale = 1 }) =>
            Math.hypot(p.x - x, p.z - z) <
            (asset === 'farm_shelter' ? 2.4 : asset === 'cove_headland' ? 2 * scale : 0.9 * scale),
        ) &&
        Math.hypot(p.x - hearth.x, p.z - hearth.z) > 1.8,
    });
    this.fire = new Fire(this.scene, hearth, 0);
    this.fire.flames.parent = this.fire.glow.parent = this.root;
    for (const [i, [x, z]] of MULTITUDE.entries()) {
      const asset: ActorAsset = i % 3 === 1 ? 'hannah' : 'villager';
      const actor = new Actor(library.instantiate(asset, 'departure-neighbor-' + i));
      actor.root.parent = this.root;
      actor.root.position.set(x, 0, z);
      contact.add(actor.root);
      this.people.push(actor);
    }
  }
  /** The cove's grass and flowers, which go with the shore. */
  grow(quality: 'high' | 'low'): void {
    if (!this.cover || this.grown === quality) return;
    this.grown = quality;
    this.cover.build(quality);
  }
  /** `z` is where the water's edge lies. */
  place(z: number, time: number, reduced: boolean, low: boolean): void {
    this.root.position.z = z;
    this.fire?.tick(time, reduced);
    this.people.forEach((actor, i) => {
      actor.root.setEnabled(!low || i % 2 === 0);
      // The model's front is its local -z: they look out along the water to his boat.
      actor.root.rotation.y = Math.atan2(actor.root.position.x, actor.root.position.z + z);
      const length = actor.clipDuration('Idle');
      actor.sampleAt('Idle', reduced ? 0 : ((time + i * 0.7) % length) / length);
    });
  }
  dispose(): void {
    for (const actor of this.people) actor.dispose();
    this.cover?.dispose();
    this.fire?.dispose();
    this.root.dispose();
  }
}
