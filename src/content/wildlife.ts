import type { Obstacle } from '../game/pathfinding';
import type { Point } from '../game/types';
import type { Body, CreatureTraits } from '../game/wildlife';
import type { CreatureAsset } from './assets';
import type { ExplorationRegion } from '../game/campaign/types';
import { shoreline } from './region';
import { shoreDetails } from './shore-details';
import { lakeLayouts } from './lake/layouts';
import { SHORE_WATER } from './lake/coast';

/**
 * The animals of an ordinary Galilean morning: hens about the doorways, goats and sheep on
 * open ground, a donkey waiting by its work, ducks off the shore, a dog in the street, a
 * cat by the oven and gulls over the water. They are imagined scenery, like the houses and
 * trees, and belong to no story.
 */
export interface CreaturePlacement extends Point {
  id: string;
  asset: CreatureAsset;
  /** Meters it may wander from its place; zero for a tethered animal. */
  roam: number;
  /** Young animals are simply smaller. */
  scale?: number;
  /** The way it looks when the region opens, for one that sits in its place. */
  heading?: number;
}

/**
 * The jars standing about, as solid things of their own size. One against a house closes no
 * ground beyond the house's own to the traveler, and a hen could stand with its head in it.
 */
export const standingJars = (
  pieces: readonly { asset: string; x: number; z: number; y?: number; scale?: number }[],
): Obstacle[] =>
  pieces
    .filter((piece) => piece.asset === 'amphora' && !piece.y)
    .map(({ x, z, scale = 1 }) => ({ x, z, width: 0.62 * scale, depth: 0.62 * scale }));

/** How each kind moves and how it sits on the ground. */
export const CREATURE_KINDS: Readonly<
  Record<
    CreatureAsset,
    Pick<CreatureTraits, 'speed' | 'shy' | 'appetite' | 'patience' | 'turn'> & {
      /** Meters covered by one Walk cycle at full size, so hooves do not slide. */
      stride: number;
      /** Blob shadow radius and its stretch along the body; the radius also keeps animals apart. */
      shadow: readonly [radius: number, length: number];
      /** Meters from the ground to the middle of the body at full size. */
      middle: number;
      /** Meters from its middle to its nose at the furthest, to its tail, and to its flank. */
      body?: Body;
      /** Lives on open water rather than on the walk grid, and casts no ground shadow. */
      swims?: true;
      /** Takes to the traveler and trots along behind for a while. */
      follows?: true;
      /**
       * Wheels overhead and never lands: `speed` is its airspeed, `stride` the meters one
       * wingbeat covers, `roam` the reach of its marks, and it casts no ground shadow.
       */
      flies?: true;
      /** Seconds it takes to change clips, for one whose rest is a different posture. */
      settle?: number;
    }
  >
> = {
  goat: {
    speed: 0.75,
    turn: 2.8,
    shy: 0.9,
    appetite: 0.4,
    stride: 0.72,
    shadow: [0.3, 1.5],
    middle: 0.45,
    body: { front: 0.7, back: 0.4, side: 0.18 },
  },
  sheep: {
    speed: 0.6,
    turn: 2.4,
    shy: 0.9,
    appetite: 0.55,
    stride: 0.62,
    shadow: [0.34, 1.4],
    middle: 0.45,
    body: { front: 0.64, back: 0.45, side: 0.19 },
  },
  donkey: { speed: 0.6, shy: 0, appetite: 0.45, stride: 0.95, shadow: [0.44, 1.7], middle: 0.7 },
  hen: {
    speed: 0.55,
    shy: 0.8,
    appetite: 0.6,
    stride: 0.2,
    shadow: [0.17, 1.2],
    middle: 0.16,
    body: { front: 0.3, back: 0.24, side: 0.1 },
  },
  duck: {
    speed: 0.45,
    shy: 0,
    appetite: 0.5,
    stride: 0.5,
    shadow: [0.26, 1],
    middle: 0.1,
    swims: true,
  },
  dog: {
    speed: 1,
    turn: 4,
    shy: 0,
    appetite: 0.35,
    stride: 0.55,
    shadow: [0.27, 1.6],
    middle: 0.34,
    body: { front: 0.6, back: 0.4, side: 0.13 },
    follows: true,
  },
  gull: {
    speed: 3.6,
    shy: 0,
    appetite: 0.4,
    stride: 1.7,
    shadow: [0.3, 1],
    middle: 0,
    flies: true,
  },
  // Its rest is sitting down, so it rests long and takes a moment to get up.
  cat: {
    speed: 0.7,
    shy: 0,
    appetite: 0.45,
    patience: 3.5,
    stride: 0.34,
    shadow: [0.2, 1.7],
    middle: 0.24,
    body: { front: 0.4, back: 0.39, side: 0.14 },
    settle: 0.5,
  },
};

/**
 * What reaching out to an animal comes to. The traveler walks over first; a kind that
 * `flees` hurries off instead of being touched. Ducks stay out of reach on the water.
 */
export const CREATURE_TOUCH: Readonly<
  Partial<Record<CreatureAsset, { verb: 'Pet'; text: string; flees?: true }>>
> = {
  goat: { verb: 'Pet', text: 'You scratch the goat between its horns. It leans into your hand.' },
  sheep: { verb: 'Pet', text: 'You pat the sheep. Its wool is thick, and warm from the sun.' },
  donkey: {
    verb: 'Pet',
    text: 'You rub the donkey’s nose. It flicks an ear and stays where it is.',
  },
  hen: { verb: 'Pet', text: 'The hen will have none of it.', flees: true },
  dog: { verb: 'Pet', text: 'You scratch the dog behind the ears. Its tail thumps the dust.' },
  cat: { verb: 'Pet', text: 'You stroke the cat. It allows this, for now.' },
};

/**
 * What each kind says now and then, shown over its head in yellow as the classic games show
 * a sheep's. `alarm` is what one that hurries out of the way says instead, and `answer` what
 * one says to a friendly hand rather than its usual word. A gull is too far up to be heard.
 */
export const CREATURE_CALLS: Readonly<
  Partial<Record<CreatureAsset, { calls: readonly string[]; alarm?: string; answer?: string }>>
> = {
  goat: { calls: ['Maa!'] },
  sheep: { calls: ['Baa!'] },
  // A rubbed nose gets a soft blow through it, not the bray it gives the whole field.
  donkey: { calls: ['Hee-haw!'], answer: 'Hrrmf.' },
  hen: { calls: ['Cluck.', 'Cluck cluck.'], alarm: 'Bwark!' },
  duck: { calls: ['Quack!'] },
  dog: { calls: ['Woof!'] },
  cat: { calls: ['Meow.'], answer: 'Purr.' },
};

/** Where a region's ducks may paddle, and how high its water lies. */
export interface Water {
  open: (p: Point) => boolean;
  level: number;
}
/** South of a lake landing, clear of the pier, the moored boat and the beds of reeds. */
const landingWater = (region: 'reed-landing' | 'sheltered-cove'): Water => {
  const beds = lakeLayouts[region].decor.filter((d) => d.asset === 'reed_bank');
  return {
    level: SHORE_WATER,
    open: (p) =>
      p.z < -10.8 &&
      p.z > -15.5 &&
      Math.abs(p.x) > 3.2 &&
      Math.abs(p.x) < 13.5 &&
      beds.every((bed) => Math.hypot(p.x - bed.x, p.z - bed.z) > 1.5),
  };
};
const shoreReeds = shoreDetails().filter((d) => d.asset === 'reeds');
export const waters: Readonly<Partial<Record<ExplorationRegion, Water>>> = {
  capernaum: {
    level: -0.18,
    // Off the bank, and away from the jetty, the hulls, the fishing spot and the reeds.
    open: (p) =>
      p.x > shoreline(p.z) + 1.6 &&
      p.x < 19 &&
      Math.abs(p.z) < 19 &&
      !(p.x < 17.5 && p.z > -7 && p.z < 9) &&
      shoreReeds.every((reed) => Math.hypot(p.x - reed.x, p.z - reed.z) > 1),
  },
  'reed-landing': landingWater('reed-landing'),
  'sheltered-cove': landingWater('sheltered-cove'),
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
      // Sheep only: the town keeps its goats out on the road and the farms, which also
      // keeps this region's download inside its allowance.
      ...flock('meadow-sheep', 'sheep', { x: -8, z: -17 }, 2.6, [
        [0, 0],
        [1.4, 0.8, 0.6],
      ]),
      ...flock('pasture-sheep', 'sheep', { x: -18, z: -7 }, 2.4, [
        [0, 0],
        [1.2, 1],
        [-0.6, 1.5, 0.6],
      ]),
      { id: 'market-donkey', asset: 'donkey', x: -9, z: -7.5, roam: 0 },
      ...flock('shore-duck', 'duck', { x: 14.5, z: 13.5 }, 2.4, [
        [0, 0],
        [1.1, 0.7],
      ]),
      { id: 'south-duck', asset: 'duck', x: 12.5, z: -12.5, roam: 2.2 },
      { id: 'market-dog', asset: 'dog', x: -10, z: -1, roam: 4 },
      ...flock('shore-gull', 'gull', { x: 13, z: 1 }, 9, [
        [0, 0],
        [4, -6],
      ]),
    ],
    'capernaum-lanes': [
      ...flock('lane-hen', 'hen', { x: -10, z: -11 }, 2, [
        [0, 0],
        [1, 0.8],
        [-1.1, 0.4],
      ]),
      ...flock('wall-hen', 'hen', { x: -8, z: 2 }, 1.2, [
        [0, 0],
        [1.2, 0.3],
      ]),
      // Tethered by the olive mill, looking to the yoke it will be put to.
      { id: 'lane-donkey', asset: 'donkey', x: 8, z: -12, roam: 0, heading: -Math.PI / 2 },
      { id: 'lane-dog', asset: 'dog', x: 5, z: -3, roam: 3.5 },
      { id: 'doorway-cat', asset: 'cat', x: -4.2, z: 8, roam: 2.2 },
    ],
    // Where the oven keeps the floor warm.
    bakehouse: [{ id: 'oven-cat', asset: 'cat', x: -0.9, z: 4.3, roam: 0, heading: 2.6 }],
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
      // South of the hives by more than they wander, so they graze clear of the bees.
      ...flock('farm-goat', 'goat', { x: 9, z: -11.6 }, 1.5, [
        [0, 0],
        [1.3, 0.6],
        [-0.8, 0.9, 0.62],
      ]),
      ...flock('farm-sheep', 'sheep', { x: 0, z: 11 }, 1.8, [
        [0, 0],
        [1.2, -0.6],
      ]),
      { id: 'farm-donkey', asset: 'donkey', x: -12, z: -2, roam: 0 },
      { id: 'farm-cat', asset: 'cat', x: -2.5, z: 7, roam: 2 },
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
      { id: 'gate-dog', asset: 'dog', x: 2, z: 6, roam: 3.5 },
    ],
    'galilee-water': [
      { id: 'lake-gull-1', asset: 'gull', x: -10, z: -8, roam: 10 },
      { id: 'lake-gull-2', asset: 'gull', x: 3, z: 1, roam: 11 },
      { id: 'lake-gull-3', asset: 'gull', x: 12, z: -5, roam: 9 },
    ],
    'reed-landing': [
      ...flock('landing-goat', 'goat', { x: -10, z: 10.5 }, 2, [
        [0, 0],
        [1.2, 0.8],
      ]),
      ...flock('reed-duck', 'duck', { x: -7, z: -12.6 }, 1.7, [
        [0, 0],
        [1.1, -0.6],
        [-1.3, -0.5],
      ]),
      { id: 'reed-gull', asset: 'gull', x: 2, z: -13, roam: 8 },
    ],
    'sheltered-cove': [
      ...flock('cove-hen', 'hen', { x: -11, z: 9.5 }, 1.5, [
        [0, 0],
        [0.7, -1],
      ]),
      { id: 'cove-goat', asset: 'goat', x: 4, z: 11, roam: 2.2 },
      ...flock('cove-duck', 'duck', { x: 7, z: -12.6 }, 1.7, [
        [0, 0],
        [-1, 0.6],
      ]),
      { id: 'cove-gull', asset: 'gull', x: -2, z: -13, roam: 8 },
    ],
  };

/** The animals a region shows: a cat in the bakehouse, and only gulls on the open lake. */
export function regionWildlife(region: ExplorationRegion): readonly CreaturePlacement[] {
  return wildlife[region] ?? [];
}

/** One of each kind a region needs, for its asset inventory. */
export function wildlifeAssets(region: ExplorationRegion): CreatureAsset[] {
  return [...new Set(regionWildlife(region).map((c) => c.asset))];
}
