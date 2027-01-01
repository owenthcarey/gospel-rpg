import { SHORE_WATER } from './coast';

/** The village's water, and the open lake's; the far landings have theirs in `coast.ts`. */
export const VILLAGE_WATER = -0.18;
export const OPEN_WATER = -0.04;

/** The boat model's flat floor stands this far over its base. */
const FLOOR = 0.1;
/**
 * How deep a floating hull sits. Its floor is 5 cm thick, so with the bob and roll below this
 * the lake never shows inside.
 */
const DRAUGHT = 0.027;
export const BOB = 0.015;
export const ROLL = 0.014;

/** The height of a floating hull's base: in the water, where boats used to stand on top of it. */
export const hullRide = (level: number): number => level - FLOOR - DRAUGHT;

/** The boat that waits at each landing. */
export const mooredHeight = (region: string): number =>
  hullRide(region === 'capernaum' ? VILLAGE_WATER : SHORE_WATER);
