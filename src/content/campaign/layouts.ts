import { villageObstacles } from '../harbor/scenery';
import { lakeLayouts, reedRockFootprints } from '../lake/layouts';
import { supplyPosition, REST_LAYOUTS } from '../../game/galilee/arrangement';
import type { Point, GameState } from '../../game/types';
import { fieldFootprints } from '../fields';
import type { Obstacle } from '../../game/pathfinding';
import type { AssetId } from '../assets';
import type { NamedScenery } from '../scenery-examine';
import { roadLayouts } from '../road/layouts';
import { crateFootprints } from '../crate-footprints';
export interface Decor extends Point {
  asset: AssetId;
  interactionId?: string;
  y?: number;
  rotation?: number;
  scale?: number;
  scaleX?: number;
  cutaway?: 'wall' | 'edge';
  /** What it is part of, when that says more than its model does: it answers Examine so. */
  examine?: NamedScenery;
  /**
   * Ground this piece closes to walkers, about its own middle. For scenery added after saves
   * existed: the runtime grid reads it through `layoutObstacles`, while a save's standing
   * place is still checked against the layout's own `obstacles`, so a journey saved on the
   * spot where a fire was later lit still loads and the traveler is stood beside it.
   */
  blocks?: { width: number; depth: number };
}
/**
 * A sown field: bare earth with a crop standing on it in rows, about the middle at `x`, `z`.
 * Wheat is open ground like any other, and people and animals walk through it. Vines close
 * the line each row stands on and leave the alleys between (`fieldFootprints`).
 */
export interface Field extends Point {
  crop: 'wheat' | 'vine';
  /** Meters from west to east, along the rows. */
  width: number;
  /** Meters from south to north, across them. */
  depth: number;
  /** Meters at the west end already reaped, where only stubble is left. */
  reaped?: number;
}
/**
 * A threshing floor: a round of beaten earth about `x`, `z`, kerbed with stones except
 * where it is entered, with the crop spread on it to be trodden out. Open ground.
 */
export interface Floor extends Point {
  kind: 'threshing';
  radius: number;
  /** Which way the gap in the kerb faces, in radians from east toward north. */
  open: number;
}
/**
 * Smoke rising where a fire burns out of sight: over the roof of a house whose oven is lit
 * within. `y` is meters above the ground there. Cosmetic; Reduce motion clears it.
 */
export interface Smoke extends Point {
  y: number;
  scale?: number;
}
export interface ExplorationLayout {
  bounds: { min: number; max: number };
  inside: boolean;
  /** Indoors, the floor out to the walls' outer faces: the maps draw nothing beyond it. */
  room?: Obstacle;
  terrain: (p: Point) => boolean;
  height?: (p: Point) => number;
  obstacles: readonly Obstacle[];
  decor: readonly Decor[];
  fields?: readonly Field[];
  floors?: readonly Floor[];
  smoke?: readonly Smoke[];
  paths: readonly [Point, Point, number][];
  camera: { radius: number; min: number; max: number; beta: number; targetOffset: number };
}
const wall = (x: number, z: number, width: number, depth: number): Obstacle => ({
  x,
  z,
  width,
  depth,
});
/** A room's walls and roof; `beams` when its beams have a line of their own to look up at. */
const roomDecor = (beams = false): Decor[] => [
  ...[-6, 6].flatMap((x) =>
    [-4.5, -1.5, 1.5, 4.5].map((z) => ({
      asset: 'room_wall' as const,
      x,
      z,
      rotation: Math.PI / 2,
      cutaway: 'wall' as const,
    })),
  ),
  ...[-4.5, -1.5, 1.5, 4.5].map((x) => ({
    asset: 'room_wall' as const,
    x,
    z: 6,
    cutaway: 'wall' as const,
  })),
  ...[-4.5, 4.5].map((x) => ({ asset: 'room_wall' as const, x, z: -6, cutaway: 'wall' as const })),
  ...[-2.25, 2.25].map((x) => ({
    asset: 'room_wall' as const,
    x,
    z: -6,
    scaleX: 0.5,
    cutaway: 'wall' as const,
  })),
  { asset: 'doorway', x: 0, z: -6, cutaway: 'wall' },
  // Looked into from above, the rooms show where their roofs were laid: the beams run from the
  // door's wall to the far one, and their ends stay in the walls' tops with a little of the
  // brushwood and earth they carry.
  ...[-6, 6].flatMap((z) =>
    [-4.5, -1.5, 1.5, 4.5].map((x) => ({
      asset: 'roof_edge' as const,
      x,
      z,
      rotation: z > 0 ? Math.PI : 0,
      cutaway: 'edge' as const,
      ...(beams && z > 0 && x === -1.5 ? { interactionId: 'beam-note' } : {}),
    })),
  ),
];
/** The rooms' floor, to the outer faces of `roomObstacles`. */
const ROOM_FLOOR = wall(0, 0, 12.3, 12.3);
const roomObstacles = [
  wall(-6, 0, 0.3, 12),
  wall(6, 0, 0.3, 12),
  wall(0, 6, 12, 0.3),
  wall(-3.4, -6, 5.2, 0.3),
  wall(3.4, -6, 5.2, 0.3),
];
export const districtLayout: ExplorationLayout = {
  bounds: { min: -16, max: 16 },
  inside: false,
  terrain: (p) => p.x > -15 && p.x < 15 && p.z > -15 && p.z < 15,
  obstacles: [
    wall(-9, 9, 6, 5),
    wall(5, 13, 8, 4),
    wall(-7.5, 0, 12, 0.5),
    wall(5.5, 0, 6, 0.5),
    wall(-11, -3, 1.5, 1.5),
    wall(6, 3, 2.2, 1.2),
    wall(-3, 9, 1, 1),
  ],
  decor: [
    { asset: 'house_large', x: -9, z: 9, rotation: Math.PI },
    { asset: 'house_large', x: 5, z: 13, rotation: Math.PI, scale: 1.3 },
    { asset: 'doorway', x: 5, z: 10.5 },
    // The bakehouse is the smaller, and its frame stands between its two front windows.
    { asset: 'doorway', x: -9, z: 7.1, scaleX: 0.8 },
    // The way up to the big house's roof, along its east wall and clear of the window in it.
    {
      asset: 'exterior_steps',
      x: 8.77,
      z: 13.34,
      rotation: Math.PI,
      blocks: { width: 1.4, depth: 4.4 },
    },
    ...[-12, -9, -6, -3, 4, 7].map((x) => ({ asset: 'low_wall' as const, x, z: 0 })),
    { asset: 'olive', x: -3, z: 9, scale: 1.4 },
    // The corner trees and the rock are walked round, each on its one cell.
    { asset: 'cypress', x: 13, z: 11, blocks: { width: 0.8, depth: 0.8 } },
    { asset: 'olive', x: -13, z: -10, blocks: { width: 0.8, depth: 0.8 } },
    { asset: 'well', x: -11, z: -3, scale: 0.85, interactionId: 'water-point' },
    { asset: 'worktable', x: 6, z: 3, interactionId: 'courtyard-table' },
    { asset: 'bench', x: 6, z: 1.7 },
    { asset: 'bench', x: 6, z: 4.3 },
    { asset: 'amphora', x: -6, z: 6 },
    { asset: 'crate', x: 12, z: -4 },
    { asset: 'rock', x: 13, z: -10, scale: 0.8, blocks: { width: 0.8, depth: 0.8 } },
    // Capernaum's olives are crushed in its own black basalt: a mill by the road up from the
    // shore, its beam toward the donkey that turns it.
    {
      asset: 'olive_mill',
      x: 5,
      z: -12,
      rotation: Math.PI,
      blocks: { width: 3, depth: 1.6 },
    },
    // A household's upright loom leaned on the house front, between its corner and the door,
    // the cloth on it half woven: Ruth's thread goes into it, and its blue band is the dear
    // blue she speaks of. The house is set large, so its wall stands well out from its
    // obstacle's edge, at z 10.31.
    {
      asset: 'loom',
      x: 2.62,
      z: 10.33,
      rotation: Math.PI,
      blocks: { width: 1.2, depth: 0.5 },
    },
    // The village's outer houses, their doors toward it. The two on the street that crosses
    // it stand back from that street's edge and open onto it.
    ...[-20.2, 20.2].flatMap((x) => [
      ...[-15, -5, 19].map((z) => ({
        asset: z === -15 ? ('house_large' as const) : ('house' as const),
        x,
        z,
        rotation: x < 0 ? Math.PI / 2 : -Math.PI / 2,
      })),
      { asset: 'house_large' as const, x, z: 9.2, rotation: Math.PI },
    ]),
    // The far lane's last house keeps clear of the corner house beyond the east lane.
    ...[-15, -6, 7, 15.8].map((x) => ({ asset: 'house' as const, x, z: 21, rotation: Math.PI })),
    // Olives behind the far lane, between its houses, and two along the south edge.
    ...(
      [
        [-10.5, 20],
        [-8, -19],
        [11.3, 20],
        [14, -19],
      ] as const
    ).map(([x, z]) => ({ asset: 'olive' as const, x, z, scale: 1.3 })),
    // Mats laid out along the house front: one between the loom and the door, and one past
    // the planter.
    ...[3.72, 7.45].map((x) => ({
      asset: 'landing_mat' as const,
      x,
      z: 9.8,
      scale: 0.5,
    })),
  ],
  // A household's vines below the cross lane, south of Amos's outer way.
  fields: [{ crop: 'vine', x: -4.6, z: -11.6, width: 4.6, depth: 4.2 }],
  // Hannah's oven is lit inside: its smoke rises from the roof of her bakehouse.
  smoke: [{ x: -10.7, z: 10.4, y: 3.3, scale: 1.4 }],
  paths: [
    [{ x: 0, z: -15 }, { x: 0, z: 8 }, 2.3],
    // The street's end turns east below the loom and up to the big house's doorway.
    [{ x: 0, z: 8 }, { x: 3.6, z: 8 }, 1.3],
    [{ x: 3.6, z: 8 }, { x: 5, z: 8.9 }, 1.3],
    // The cross lane runs out to the outer houses, and a track down past their doors.
    [{ x: -16.4, z: -6 }, { x: 16.4, z: -6 }, 2.4],
    [{ x: -16.4, z: -6 }, { x: -16.4, z: -15 }, 1.6],
    [{ x: 16.4, z: -6 }, { x: 16.4, z: -15 }, 1.6],
    // The east lane meets the cross lane and stops there, rather than running a stub into the grass.
    [{ x: 11, z: -6 }, { x: 11, z: 9 }, 2.4],
    [{ x: -11, z: 5 }, { x: 11, z: 5 }, 2.4],
    // As at Nain, the street runs on north past the big house to a lane along the far houses,
    // whose doors face the village.
    [{ x: 0, z: 8 }, { x: 0, z: 17.7 }, 1.8],
    [{ x: -16.5, z: 17.7 }, { x: 17.2, z: 17.7 }, 2],
    [{ x: -16.5, z: 17.7 }, { x: -17.6, z: 18.4 }, 1.2],
    [{ x: 17, z: 17.7 }, { x: 17.6, z: 18.4 }, 1.2],
  ],
  camera: { radius: 32, min: 20, max: 44, beta: 0.79, targetOffset: 1.5 },
};
export const houseLayout: ExplorationLayout = {
  bounds: { min: -8, max: 8 },
  inside: true,
  room: ROOM_FLOOR,
  terrain: (p) => Math.abs(p.x) < 6 && p.z > -7 && p.z < 6,
  obstacles: [...roomObstacles, wall(-4, 2, 0.7, 3), wall(4, 2, 0.7, 3)],
  decor: [
    ...roomDecor(true),
    // A lamp on its stand by the far wall, its nozzle turned to the room.
    {
      asset: 'lampstand',
      x: 2.6,
      z: 5.3,
      rotation: Math.PI,
      blocks: { width: 0.7, depth: 0.7 },
    },
    { asset: 'bench', x: -4, z: 2, rotation: Math.PI / 2 },
    { asset: 'bench', x: 4, z: 2, rotation: Math.PI / 2 },
    { asset: 'stool', x: 0, z: 5, blocks: { width: 0.4, depth: 0.4 } },
    // In the corner: it closes the corner cell and no other.
    { asset: 'amphora', x: -4.6, z: 4.6, blocks: { width: 0.3, depth: 0.3 } },
  ],
  paths: [],
  camera: { radius: 23, min: 16, max: 28, beta: 0.72, targetOffset: 0 },
};
/** Where the bakehouse's two low shelves stand, Ruth's mending on the first and the brace on the other. */
export const LOW_SHELVES = [
  { x: -5.5, z: -2.4 },
  { x: 5.5, z: -3.9 },
] as const;
/** How high things lie on them. */
export const LOW_SHELF_TOP = 0.52;
export const bakehouseLayout: ExplorationLayout = {
  bounds: { min: -8, max: 8 },
  inside: true,
  room: ROOM_FLOOR,
  terrain: houseLayout.terrain,
  obstacles: [
    ...roomObstacles,
    wall(-3, 4.7, 2.4, 1.5),
    // The worktable, solid 5 cm nearer its bench than it is drawn: on its middle it shut the floor
    // between it and the far wall off from the room by 2 cm.
    wall(0, 1.95, 2.2, 1.2),
    wall(4.7, 1, 0.6, 2),
    wall(-4.7, 0, 0.6, 2),
  ],
  decor: [
    ...roomDecor(),
    { asset: 'oven', x: -3, z: 4.7, rotation: Math.PI, interactionId: 'oven-note' },
    { asset: 'worktable', x: 0, z: 2, interactionId: 'bakehouse-table' },
    { asset: 'bench', x: 0, z: 0.6 },
    { asset: 'shelf', x: -4.7, z: 0, rotation: Math.PI / 2 },
    { asset: 'shelf', x: 4.7, z: 1, rotation: -Math.PI / 2 },
    // Low shelves against either wall, for what Hannah keeps for others: Ruth's mending on the
    // west one and the spare brace on the east one (`LifeActivity`).
    ...LOW_SHELVES.map((s) => ({
      asset: 'low_shelf' as const,
      ...s,
      rotation: (Math.PI / 2) * -Math.sign(s.x),
      blocks: { width: 0.6, depth: 1.3 },
    })),
    { asset: 'flour_sack', x: -4.7, z: 3, blocks: { width: 0.3, depth: 0.3 } },
    // A second sack fills the nook between the oven and the wall, which would otherwise be
    // two cells shut in behind the first.
    {
      asset: 'flour_sack',
      x: -4.7,
      z: 4.1,
      rotation: 1.9,
      scale: 0.9,
      blocks: { width: 0.3, depth: 1 },
    },
    // The household's hand mill in the corner by the door, where the light comes in: the
    // grain for the day's bread is ground here before it is kneaded.
    {
      asset: 'hand_mill',
      x: -4.75,
      z: -4.75,
      rotation: 0.6,
      scale: 1.15,
      blocks: { width: 0.9, depth: 0.9 },
    },
  ],
  paths: [],
  camera: { radius: 23, min: 16, max: 28, beta: 0.72, targetOffset: 0 },
};
export function campaignLayout(region: string): ExplorationLayout | undefined {
  return (
    {
      'capernaum-lanes': districtLayout,
      'gathering-house': houseLayout,
      bakehouse: bakehouseLayout,
      ...roadLayouts,
      ...lakeLayouts,
    } as Record<string, ExplorationLayout>
  )[region];
}
/**
 * Where the camera aims for a traveler at `position` in a region with this layout, viewed from
 * `radius` (already scaled by the screen's aspect). At the region's usual height the view holds
 * 9 m back from the edge, or on the open lake leans toward its middle so the shores stay in
 * frame; zoomed all the way in, it follows the traveler right to the edge.
 */
export function cameraFollow(
  region: string,
  layout: ExplorationLayout,
  position: Point,
  radius: number,
  aspectScale: number,
): Point {
  const pulledBack = Math.max(
    0,
    Math.min(
      1,
      (radius / aspectScale - layout.camera.min) / (layout.camera.radius - layout.camera.min),
    ),
  );
  if (region === 'galilee-water') {
    const follow = 1 - 0.35 * pulledBack;
    return { x: position.x * follow, z: position.z * follow + 2 };
  }
  const reach = layout.bounds.max - 9 * pulledBack;
  return {
    x: Math.max(-reach, Math.min(reach, position.x)),
    z: Math.max(-reach + 1, Math.min(reach + 1, position.z + layout.camera.targetOffset * 2)),
  };
}
/** Shared by mesh vertices, actors, labels and routes. All legacy regions remain level. */
export function groundHeight(region: string, point: Point): number {
  return campaignLayout(region)?.height?.(point) ?? 0;
}
/** What scenery added since saves existed closes to walkers; see `Decor.blocks`. */
export function decorFootprints(decor: readonly Decor[]): Obstacle[] {
  return decor.flatMap((d) => (d.blocks ? [wall(d.x, d.z, d.blocks.width, d.blocks.depth)] : []));
}
export function layoutObstacles(s: GameState): Obstacle[] {
  const layout = campaignLayout(s.region);
  if (!layout) return [];
  return [
    ...layout.obstacles,
    ...decorFootprints(layout.decor),
    ...fieldFootprints(layout.fields),
    ...crateFootprints(layout.decor),
    ...(s.region === 'reed-landing' ? reedRockFootprints() : []),
    ...(villageObstacles[s.region] ?? []),
    // New furniture is resolved by the runtime grid; the historical save terrain stays valid.
    ...(s.region === 'galilean-road'
      ? [
          wall(8, -5, 1.6, 1.6),
          wall(8, -9, 1.6, 1.6),
          wall(4, -11, 1.5, 0.8),
          // The spring's standing stone, and only the cell it stands in.
          wall(2, -7, 1.1, 1.1),
        ]
      : []),
    ...(s.region === 'roadside-farm'
      ? [
          // The rack the supplies wait on, as long and as deep as its twin at the spring.
          wall(-3, 0, 1.5, 0.8),
          ...Object.values(REST_LAYOUTS).map((p) => wall(p.x, p.z + 0.9, 1.7, 0.8)),
        ]
      : []),
    ...(s.region === 'roadside-farm' &&
    s.galilee.shelter.site &&
    s.galilee.shelter.placed.includes('screen')
      ? (() => {
          const r = s.galilee.shelter,
            p = supplyPosition(r.site!, 'screen', r.screen);
          return [wall(p.x, p.z, r.screen % 2 ? 0.6 : 1.7, r.screen % 2 ? 1.7 : 0.6)];
        })()
      : []),
    ...(s.region === 'capernaum-lanes'
      ? [s.campaign.walk.gateOpen ? wall(2.4, -2, 2, 1.8) : wall(0, 0, 3.4, 1.7)]
      : []),
  ];
}
