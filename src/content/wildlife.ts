import type { Point } from '../game/types';
import type { CreatureTraits } from '../game/wildlife';
import type { CreatureAsset } from './assets';
import type { ExplorationRegion } from '../game/campaign/types';

/**
 * The animals of an ordinary Galilean morning: hens about the doorways, goats and sheep on
 * open ground, a donkey waiting by its work. They are imagined scenery, like the houses and
 * trees, and belong to no story.
 */
export interface CreaturePlacement extends Point {
  id: string;
  asset: CreatureAsset;
  /** Meters it may wander from its place; zero for a tethered animal. */
  roam: number;
  /** Young animals are simply smaller. */
  scale?: number;
}

/** How each kind moves and how it sits on the ground. */
export const CREATURE_KINDS: Readonly<
  Record<
    CreatureAsset,
    Pick<CreatureTraits, 'speed' | 'shy' | 'appetite'> & {
      /** Meters covered by one Walk cycle at full size, so hooves do not slide. */
      stride: number;
      /** Blob shadow radius and its stretch along the body. */
      shadow: readonly [radius: number, length: number];
      /** Meters from the ground to the middle of the body at full size. */
      middle: number;
    }
  >
> = {
  goat: { speed: 0.75, shy: 0.9, appetite: 0.4, stride: 0.72, shadow: [0.3, 1.5], middle: 0.45 },
  sheep: { speed: 0.6, shy: 0.9, appetite: 0.55, stride: 0.62, shadow: [0.34, 1.4], middle: 0.45 },
  donkey: { speed: 0.6, shy: 0, appetite: 0.45, stride: 0.95, shadow: [0.44, 1.7], middle: 0.7 },
  hen: { speed: 0.55, shy: 0.8, appetite: 0.6, stride: 0.2, shadow: [0.17, 1.2], middle: 0.16 },
};

const flock = (
  prefix: string,
  asset: CreatureAsset,
  home: Point,
  roam: number,
  spots: readonly (readonly [dx: number, dz: number, scale?: number])[],
): CreaturePlacement[] =>
  spots.map(([dx, dz, scale], i) => ({
    id: `${prefix}-${i + 1}`,
    asset,
    x: home.x + dx,
    z: home.z + dz,
    roam,
    ...(scale ? { scale } : {}),
  }));

export const wildlife: Readonly<Partial<Record<ExplorationRegion, readonly CreaturePlacement[]>>> =
  {
    capernaum: [
      ...flock('yard-hen', 'hen', { x: -13, z: 3 }, 2.2, [
        [0, 0],
        [1.1, -0.8],
        [-0.9, 0.9],
      ]),
      ...flock('shore-hen', 'hen', { x: 3.5, z: -17.5 }, 1.8, [
        [0, 0],
        [0.9, 0.7],
      ]),
      ...flock('meadow-goat', 'goat', { x: -8, z: -17 }, 2.6, [
        [0, 0],
        [1.4, 0.8, 0.62],
      ]),
      ...flock('pasture-sheep', 'sheep', { x: -18, z: -7 }, 2.4, [
        [0, 0],
        [1.2, 1],
        [-0.6, 1.5, 0.6],
      ]),
      { id: 'market-donkey', asset: 'donkey', x: -9, z: -7.5, roam: 0 },
    ],
    'capernaum-lanes': [
      ...flock('lane-hen', 'hen', { x: -8, z: -11 }, 2.4, [
        [0, 0],
        [1, 0.8],
        [-1.1, 0.4],
      ]),
      ...flock('wall-hen', 'hen', { x: -8, z: 2 }, 1.2, [
        [0, 0],
        [1.2, 0.3],
      ]),
      { id: 'lane-donkey', asset: 'donkey', x: 8, z: -12, roam: 0 },
    ],
    'galilean-road': [
      ...flock('road-sheep', 'sheep', { x: -10, z: -11.5 }, 1.8, [
        [0, 0],
        [1.3, 0.5],
        [-1, 0.6],
        [0.4, -0.9, 0.6],
      ]),
      ...flock('road-goat', 'goat', { x: 10, z: 7 }, 1.5, [
        [0, 0],
        [1.5, 0.3],
      ]),
    ],
    'roadside-farm': [
      ...flock('farm-hen', 'hen', { x: -11.5, z: 7 }, 1.6, [
        [0, 0],
        [0.6, 1.1],
        [-0.5, -1],
      ]),
      ...flock('farm-goat', 'goat', { x: 9, z: -11 }, 2.2, [
        [0, 0],
        [1.3, 0.6],
        [-0.8, 0.9, 0.62],
      ]),
      ...flock('farm-sheep', 'sheep', { x: 10, z: 11 }, 2, [
        [0, 0],
        [1.2, -0.6],
      ]),
      { id: 'farm-donkey', asset: 'donkey', x: -12, z: -2, roam: 0 },
    ],
    'nain-gate': [
      ...flock('gate-sheep', 'sheep', { x: -9, z: -9 }, 2.8, [
        [0, 0],
        [1.4, 0.6],
        [-0.9, 1.1],
        [0.5, -1.2, 0.6],
      ]),
      ...flock('gate-hen', 'hen', { x: -3.5, z: 8.5 }, 1.3, [
        [0, 0],
        [1, 0.4],
      ]),
      { id: 'gate-donkey', asset: 'donkey', x: 11, z: -4, roam: 0 },
    ],
    'reed-landing': flock('landing-goat', 'goat', { x: -10, z: 10.5 }, 2, [
      [0, 0],
      [1.2, 0.8],
    ]),
    'sheltered-cove': [
      ...flock('cove-hen', 'hen', { x: -11, z: 9.5 }, 1.5, [
        [0, 0],
        [0.7, -1],
      ]),
      { id: 'cove-goat', asset: 'goat', x: 4, z: 11, roam: 2.2 },
    ],
  };

/** The animals a region shows; interiors and open water have none. */
export function regionWildlife(region: ExplorationRegion): readonly CreaturePlacement[] {
  return wildlife[region] ?? [];
}

/** One of each kind a region needs, for its asset inventory. */
export function wildlifeAssets(region: ExplorationRegion): CreatureAsset[] {
  return [...new Set(regionWildlife(region).map((c) => c.asset))];
}
