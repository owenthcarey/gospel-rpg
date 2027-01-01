/**
 * Where the lake meets the land in the crossing's three places: the reed landing and the
 * sheltered cove, each a box of land beside the lake, and the open water between its banks.
 * The world shapes its floor and its water shader's shore from these, and the maps draw them.
 */
import type { Point } from '../../game/types';

export interface LandBox {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}

/** Signed distance to an axis-aligned box of land: negative inside. */
export function boxDistance(p: Point, box: LandBox): number {
  const ex = Math.abs(p.x - box.x) - box.halfX,
    ez = Math.abs(p.z - box.z) - box.halfZ;
  return Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) + Math.min(Math.max(ex, ez), 0);
}

/** The union of two distances, rounded over `blend` meters where they meet; matches the shader. */
export function smoothUnion(a: number, b: number, blend: number): number {
  if (blend <= 0) return Math.min(a, b);
  const h = Math.max(blend - Math.abs(a - b), 0) / blend;
  return Math.min(a, b) - h * h * blend * 0.25;
}

/** Irregular coast margin shared with the water shader's shore distance. */
export function coastMargin(p: Point): number {
  return (
    1.2 +
    0.8 * Math.sin(p.x * 0.35 + Math.sin(p.z * 0.21) * 2) +
    0.45 * Math.sin(p.z * 0.47 + p.x * 0.13)
  );
}

/**
 * The lake shores' land: the landing itself, and everything north of it. The landing's box runs
 * well on under the land behind it, so that no point far from the water counts as near an edge.
 */
export const SHORE_LAND: readonly LandBox[] = [
  { x: 0, z: 13, halfX: 14, halfZ: 21 },
  { x: 0, z: 513, halfX: 1000, halfZ: 500 },
];
/** Meters over which the landing's land rounds into the far shore's. */
export const SHORE_BLEND = 4;
/**
 * Afloat: the west and east banks, the islet of the split rock, and the strand the
 * cove's headland stands on. The banks run on under the
 * far hills, so neither ends in a second beach behind.
 */
export const CROSSING_LAND: readonly LandBox[] = [
  { x: -72, z: 0, halfX: 50, halfZ: 50 },
  { x: 72, z: 0, halfX: 50, halfZ: 50 },
  { x: -5, z: 3, halfX: 2.5, halfZ: 2 },
  { x: 10.7, z: 7, halfX: 1.3, halfZ: 4.1 },
];

/**
 * The floors laid for that land, each so many cells across and along. The great banks reach to
 * 18 m from the middle, past the furthest the coast's wobble brings the land, and back under the
 * first of the hills. The islet and the strand are small and tightly rounded, so their cells are.
 */
export const CROSSING_BANKS = [
  { x: -55, z: 0, width: 74, depth: 110, cells: 92 },
  { x: 55, z: 0, width: 74, depth: 110, cells: 92 },
  { x: -5, z: 3, width: 12, depth: 11, cells: 24 },
  { x: 10.7, z: 7, width: 10, depth: 16, cells: 32 },
] as const;

/**
 * Signed distance from the water's edge in a lake region, negative on land; undefined for a
 * region without lake water. The same coast the water shader draws.
 */
export function coastDistance(region: string, p: Point): number | undefined {
  if (region === 'galilee-water')
    return Math.min(...CROSSING_LAND.map((box) => boxDistance(p, box))) - coastMargin(p);
  if (region === 'reed-landing' || region === 'sheltered-cove') {
    const [landing, beyond] = SHORE_LAND.map((box) => boxDistance(p, box));
    return smoothUnion(landing!, beyond!, SHORE_BLEND) - coastMargin(p);
  }
  if (region === 'galilean-road') {
    const [west, north] = ROAD_LAKE.land.map((box) => boxDistance(p, box));
    return smoothUnion(west!, north!, ROAD_LAKE.blend) - coastMargin(p);
  }
  return undefined;
}

/** Meters of sand along the water at the landing, the cove and the crossing's banks. */
export const LAKE_BEACH = 1.8;
/** The water's level at the landing and the cove. */
export const SHORE_WATER = -0.12;
/** Metres inland over which the shores' land falls to the water's level at the coast. */
export const SHORE_FALL = 1.6;
/**
 * Metres out from the coast over which the lake bed keeps the land's own slope before it drops
 * away: more than any shore's floor cell is across. Turning down at the coast itself, the bed
 * drew the waterline up to half a metre inland of it, in teeth along the grid.
 */
export const SHORE_SHELF = 1.75;
/**
 * The ground at the landing and the cove: level land, falling gently over the last
 * `SHORE_FALL` metres to the water's level exactly at the coast, on at that slope over the
 * shelf, then more steeply into the lake. Either side is wider than the floor's cells are
 * across, so every cell the waterline crosses lies on one even slope and the water's edge
 * follows the coast rather than the grid.
 */
export function shoreFloor(region: string, p: Point): number {
  return Math.min(0, SHORE_WATER + aboveWater(coastDistance(region, p)!));
}
/** That ground's height over the water's own level, so far out from the coast. */
function aboveWater(out: number): number {
  const drop = Math.min(1, Math.max(0, out - SHORE_SHELF) / 1.5);
  return (SHORE_WATER / SHORE_FALL) * Math.min(out, SHORE_SHELF) - 0.3 * drop;
}

/**
 * The lake seen below the Galilean road to the east: its level, and the land beside it, whose
 * ground comes down to it as the other shores' does (`roadShore`).
 */
export const ROAD_LAKE = {
  level: -0.13,
  land: [
    { x: -100, z: 0, halfX: 118, halfZ: 200 },
    { x: 0, z: 100, halfX: 200, halfZ: 100 },
  ] as readonly LandBox[],
  blend: 6,
};
/** The fall of a village's bank from its shore: metres out from it, and the height there. */
export const BANK_FALL = [
  [-0.06, -0.008],
  [0.25, -0.06],
  [0.7, -0.16],
  [1.4, -0.3],
] as const;
/**
 * How far past the shore a bank runs before water at `level` covers it: there its foam belongs.
 * Measured from the shore itself, the foam lay hidden under the sand.
 */
export function bankReach(level: number): number {
  for (const [i, [x, y]] of BANK_FALL.entries()) {
    const next = BANK_FALL[i + 1];
    if (next && level <= y && level >= next[1])
      return x + ((next[0] - x) * (y - level)) / (y - next[1]);
  }
  throw new RangeError(`No bank meets water at ${level}`);
}
/** Metres out from the water's edge that reeds have their middle: in the shallows. */
export const REEDS_OUT = 0.35;
/** Where reeds stand off a bank in water at `level`: metres out from the shore, and their root. */
export function bankReeds(level: number): { out: number; root: number } {
  const out = bankReach(level) + REEDS_OUT;
  const i = BANK_FALL.findIndex(([x]) => x >= out);
  const [far, low] = BANK_FALL[i]!,
    [near, high] = BANK_FALL[i - 1]!;
  return { out, root: high + ((low - high) * (out - near)) / (far - near) };
}
/** How far from the middle a region's own floor reaches, in cells a metre across. */
export const FLOOR_REACH = 50;
interface FarShore extends Point {
  width: number;
  depth: number;
}
const LANDING_SHORES: readonly FarShore[] = [73, -73].map((x) => ({
  x,
  z: 13,
  width: 46,
  depth: 12,
}));
/**
 * Where a lake's shore runs on past the region's floor to the far hills, the strips of floor
 * that carry its beach there, each in metre cells from the floor's own edge. The backdrop's
 * coarse hills met the water in wedges.
 */
export const FAR_SHORES: Readonly<Record<string, readonly FarShore[]>> = {
  'reed-landing': LANDING_SHORES,
  'sheltered-cove': LANDING_SHORES,
  'galilean-road': [
    { x: 73, z: 1, width: 46, depth: 12 },
    { x: 19, z: -73, width: 12, depth: 46 },
  ],
};
/**
 * The road's own ground brought down to its lake: a beach as even as the other shores', rising
 * inland to the ground as it lies from four metres up, which leaves everywhere that is walked as
 * it was. Left to fall by its own contour it met the water now inside its foam and now outside.
 */
export function roadShore(p: Point, natural: number): number {
  const out = coastDistance('galilean-road', p)!,
    // Beyond the walked ground the bank has room to rise more gently.
    reach = 4 + Math.min(4, Math.max(0, p.x - 14) * 0.6);
  if (out <= -reach) return natural;
  const t = Math.max(0, (-out - LAKE_BEACH) / (reach - LAKE_BEACH)),
    shore = ROAD_LAKE.level + aboveWater(out);
  return shore + (natural - shore) * t * t * (3 - 2 * t);
}
