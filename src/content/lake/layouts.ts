import type { ExplorationLayout, Decor } from '../campaign/layouts';
import type { Obstacle } from '../../game/pathfinding';
import type { LakeRegion } from '../../game/lake/types';
import { WATER_OBSTACLES, isWater } from '../../game/lake/navigation';
import { coastDistance, shoreFloor } from './coast';
const camera = { radius: 33, min: 18, max: 52, beta: 0.78, targetOffset: 1.5 };
/** Where the landings' stage has its middle: its outer boards over the water, its foot ashore. */
const STAGE_Z = -8.5;
/** The boat waits with its stern at the end of the boards. */
export const MOORED_Z = STAGE_Z - 3.1;
/** The landing, and out along the stage's boards. */
const shore = (p: { x: number; z: number }) =>
  (Math.abs(p.x) < 14 && p.z > -8 && p.z < 14) || (Math.abs(p.x) < 0.5 && p.z > -9.5 && p.z < 0);
/** Metres out from the coast that a bed of reeds has its middle: its mud half under water. */
export const REEDS_OUT = 0.35;
/**
 * A bed of reeds at the water's edge nearest a spot, lying along the shore there. The coast
 * wanders by a metre and more, so beds set in straight rows stood high and dry on the sand.
 */
function reedsBy(region: 'reed-landing' | 'sheltered-cove', x: number, z: number, scale = 1) {
  const p = { x, z };
  const out = (q: { x: number; z: number }) => coastDistance(region, q)!;
  let toWater = { x: 0, z: -1 };
  for (let i = 0; i < 12; i++) {
    const dx = out({ x: p.x + 0.05, z: p.z }) - out({ x: p.x - 0.05, z: p.z }),
      dz = out({ x: p.x, z: p.z + 0.05 }) - out({ x: p.x, z: p.z - 0.05 }),
      steep = Math.hypot(dx, dz);
    toWater = { x: dx / steep, z: dz / steep };
    const step = ((REEDS_OUT - out(p)) * 0.1) / steep;
    p.x += toWater.x * step;
    p.z += toWater.z * step;
  }
  const rotation = Math.atan2(-toWater.x, -toWater.z);
  return { asset: 'reed_bank' as const, ...p, rotation, scale };
}
const shoreDecor: Decor[] = [
  { asset: 'landing_pier', x: 0, z: STAGE_Z },
  { asset: 'olive', x: -9, z: 6, scale: 1.4 },
  { asset: 'bench', x: -5, z: 7 },
  { asset: 'rock', x: 9, z: 9, scale: 1.4 },
];
export const lakeLayouts: Record<LakeRegion, ExplorationLayout> = {
  'galilee-water': {
    bounds: { min: -25, max: 25 },
    inside: false,
    terrain: isWater,
    obstacles: WATER_OBSTACLES,
    paths: [],
    camera: { ...camera, radius: 44, max: 66 },
    decor: [
      // The two landmarks Joel remembers answer for themselves, as the road's markers do.
      { asset: 'split_rock', x: -5, z: 3, scale: 1.8, interactionId: 'lake-split-rock' },
      { asset: 'cove_headland', x: 11, z: 7, scale: 1.3 },
      { asset: 'reed_bank', x: 21, z: -5, scale: 1.2, interactionId: 'lake-reeds' },
      // Each landing stage ends just short of the stern of the boat moored at its berth: the
      // hull runs 2.54 m behind its centre and the stage 1.08 m out from its middle. The stage
      // answers for its landing and carries its name, not the open water the boat stops on.
      {
        asset: 'landing_pier',
        x: -20.65,
        z: -13,
        rotation: Math.PI / 2,
        interactionId: 'dock-capernaum',
      },
      // The berth is further out here than at the others, so a second length of boards runs on
      // from the stage to the beach.
      { asset: 'landing_pier', x: -22.75, z: -13, rotation: Math.PI / 2 },
      {
        asset: 'landing_pier',
        x: 20.65,
        z: -12,
        rotation: -Math.PI / 2,
        interactionId: 'dock-reed-landing',
      },
      {
        asset: 'landing_pier',
        x: 20.65,
        z: 17,
        rotation: -Math.PI / 2,
        interactionId: 'dock-sheltered-cove',
      },
      // Olives on the west shore and rocks on the east, clear of the house by Capernaum's
      // landing and the shelter by the cove's.
      ...[-19, -4, 8, 18].map((z) => ({ asset: 'olive' as const, x: -26, z, scale: 1.4 })),
      ...[-14, -4, 8, 21].map((z) => ({ asset: 'rock' as const, x: 25, z, scale: 1.6 })),
      { asset: 'farm_shelter', x: 26, z: 17 },
      { asset: 'house', x: -27, z: -14 },
    ],
  },
  'reed-landing': {
    bounds: { min: -16, max: 16 },
    inside: false,
    terrain: shore,
    // Walkers and scenery stand on the shore's own floor, falling to the water at its edge.
    height: (p) => shoreFloor('reed-landing', p),
    obstacles: [
      { x: -9, z: 6, width: 1, depth: 1 },
      { x: -5, z: 7, width: 2.4, depth: 1 },
      { x: 9, z: 9, width: 2.5, depth: 2.5 },
    ],
    paths: [
      [{ x: 0, z: -8 }, { x: 0, z: 5 }, 2],
      [{ x: 0, z: 2 }, { x: 6, z: 2 }, 1.8],
      // A narrower way trodden on from the top of the path to the bench under the olive.
      [{ x: 0, z: 5 }, { x: -3.6, z: 6.3 }, 1.3],
    ],
    camera,
    decor: [
      ...shoreDecor,
      ...[-8, -4, 5, 9].map((x) => reedsBy('reed-landing', x, -9, 1.2)),
      // The landing is named for its reeds: they stand along both side shores as well.
      ...[-4.5, 0, 5].map((z, i) => reedsBy('reed-landing', 15, z, 1.1 + (i % 2) * 0.2)),
      ...[-3.5, 2].map((z, i) => reedsBy('reed-landing', -15, z, 1.2 - (i % 2) * 0.1)),
      { asset: 'split_rock', x: 8, z: 12 },
      // Reeds are cut here for the mats and screens of the villages: three bundles laid in
      // a row to dry above the west shore, a screen new made and stood up beside them, and
      // a mat rolled to go.
      ...[0.12, -0.08, 0.2].map((rotation, i) => ({
        asset: 'reed_bundle' as const,
        x: -11.5,
        z: i,
        rotation,
        scale: 1.2,
        blocks: { width: 1.4, depth: 0.3 },
      })),
      { asset: 'reed_screen', x: -10, z: 4, rotation: -0.35, blocks: { width: 1.2, depth: 0.3 } },
      {
        asset: 'mat_rolled',
        x: -10,
        z: -1,
        y: 0.19,
        rotation: 0.6,
        blocks: { width: 0.3, depth: 0.3 },
      },
      // Trees on the rise behind the landing, so the open shore has a little shade and the
      // grass above the reeds is not left bare.
      { asset: 'olive', x: -12, z: 10.5, scale: 1.2, blocks: { width: 0.8, depth: 0.8 } },
      { asset: 'olive', x: 3.5, z: 11.5, scale: 1.3, blocks: { width: 0.8, depth: 0.8 } },
      { asset: 'fig_tree', x: 11.5, z: -3.5, scale: 1.1, blocks: { width: 0.8, depth: 0.8 } },
      // Past the top of the landing the land rises on without end; a few trees stand there,
      // beyond where anyone walks, so the rise is not left bare.
      { asset: 'olive', x: -6, z: 19.5, scale: 1.3 },
      { asset: 'olive', x: 6.5, z: 21, scale: 1.15 },
      { asset: 'cypress', x: 13, z: 18.5, scale: 1.2 },
      { asset: 'olive', x: -15, z: 22, scale: 1.25 },
      { asset: 'fig_tree', x: 0.5, z: 25, scale: 1.2 },
      { asset: 'olive', x: 19, z: 24.5, scale: 1.1 },
      // Where the way out to the open shore runs out, a seat of field stones facing the water.
      {
        asset: 'stone_seat',
        x: 7.8,
        z: 2.3,
        rotation: Math.PI / 2 - 0.1,
        blocks: { width: 0.7, depth: 1.7 },
      },
    ],
  },
  'sheltered-cove': {
    bounds: { min: -16, max: 16 },
    inside: false,
    terrain: shore,
    // Walkers and scenery stand on the shore's own floor, falling to the water at its edge.
    height: (p) => shoreFloor('sheltered-cove', p),
    obstacles: [
      { x: -9, z: 6, width: 1, depth: 1 },
      { x: -5, z: 7, width: 2.4, depth: 1 },
      { x: -6, z: 10, width: 5, depth: 4 },
      { x: 11, z: -2, width: 4, depth: 8 },
      { x: 9, z: 9, width: 2.5, depth: 2.5 },
    ],
    paths: [
      [{ x: 0, z: -8 }, { x: 0, z: 6 }, 2.2],
      [{ x: -6, z: 4 }, { x: 7, z: 4 }, 1.8],
    ],
    camera,
    decor: [
      ...shoreDecor,
      { asset: 'farm_shelter', x: -6, z: 10 },
      { asset: 'cove_headland', x: 11, z: -2, scale: 1.2 },
      { asset: 'amphora', x: -8, z: 9 },
      // A fisherman's driftwood fire, lit for the evening.
      { asset: 'campfire', x: -1.5, z: 8.5, rotation: 2.2, blocks: { width: 1.2, depth: 1.2 } },
      reedsBy('sheltered-cove', -8, -9),
      // Behind the shelter the land rises on, out of reach; olives and a cypress stand there
      // against the evening so the cove does not end in bare grass.
      { asset: 'olive', x: -11, z: 19, scale: 1.25 },
      { asset: 'olive', x: 2.5, z: 20.5, scale: 1.15 },
      { asset: 'cypress', x: -3, z: 23.5, scale: 1.2 },
      { asset: 'olive', x: 12, z: 21.5, scale: 1.3 },
      { asset: 'olive', x: -19, z: 24, scale: 1.1 },
      // What the boats brought in: the catch split and hung to dry in the wind above the
      // landing, and the salt jar it was dressed from.
      { asset: 'fish_rack', x: -5, z: -2, rotation: 0.05, blocks: { width: 2, depth: 0.5 } },
      { asset: 'amphora', x: -3, z: -3, scale: 0.9, blocks: { width: 0.6, depth: 0.6 } },
      // Where the path runs out at the lookout, a seat of field stones set to look out over the
      // headland to the open water.
      {
        asset: 'stone_seat',
        x: 8.8,
        z: 4.4,
        rotation: Math.PI / 2 + 0.12,
        blocks: { width: 0.7, depth: 1.7 },
      },
    ],
  },
};

// Tight imported split-rock bounds include the asymmetric stone base. Its central
// upright gap is narrower than WalkGrid's existing traveler clearance.
const reedRockBounds = Object.freeze({ width: 2.42, depth: 1.62, z: -0.25 });

/** Runtime shore collision; historical terrain and the lake's water rock remain unchanged. */
export function reedRockFootprints(): Obstacle[] {
  return lakeLayouts['reed-landing'].decor
    .filter((p) => p.asset === 'split_rock')
    .map((p) => {
      const scale = p.scale ?? 1,
        angle = p.rotation ?? 0,
        sine = Math.sin(angle),
        cosine = Math.cos(angle);
      return Object.freeze({
        x: p.x + sine * reedRockBounds.z * scale,
        z: p.z + cosine * reedRockBounds.z * scale,
        width:
          (Math.abs(cosine) * reedRockBounds.width + Math.abs(sine) * reedRockBounds.depth) * scale,
        depth:
          (Math.abs(sine) * reedRockBounds.width + Math.abs(cosine) * reedRockBounds.depth) * scale,
      });
    });
}
