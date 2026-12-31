/**
 * Optional running, in the classic manner: a toggle beside the map and an energy store that
 * empties while running and refills while walking or standing. Session-only; never saved.
 */
export const RUN_SPEED = 1.7;
/** Meters a second at which the walk, as it was drawn, is played at its own pace. */
const DRAWN_FOR = 3.25;
/**
 * Meters gone in one round of the walk: at the traveler's pace a springing 2.7, the feet leaving
 * the ground, and at a stroll the 1.35 that two steps of these legs reach.
 */
const SPRINGING = 2.7,
  STROLLING = 1.35;
/** As fast as anyone goes who is only strolling, in meters a second. */
const STROLL = 1.35;
/**
 * How fast to play the walk at a speed over the ground, 1 being as it was drawn. Played in plain
 * proportion, slow walkers moved in slow motion: a stride in four seconds, the feet sliding.
 */
export function strideRate(speed: number): number {
  const brisk = Math.max(0, Math.min(1, (speed - STROLL) / (DRAWN_FOR - STROLL)));
  const covers = STROLLING + (SPRINGING - STROLLING) * brisk;
  return Math.max(0, Math.min(RUN_SPEED, (speed / DRAWN_FOR) * (SPRINGING / covers)));
}
/** Seconds in one round of the walk as it was drawn, a step of each foot. */
export const WALK_ROUND = 25 / 30;
/** How many times a foot has landed, this long into a walk: at each widest reach of the legs. */
export function footfalls(walked: number): number {
  return Math.floor((walked / WALK_ROUND) * 2 + 0.5);
}
/** Energy spent per meter run; a full store covers about 165 meters. */
const DRAIN_PER_METER = 0.6;
/** Energy recovered per second when not running; a full refill takes about 110 seconds. */
const RECOVERY_PER_SECOND = 0.9;

export interface RunState {
  on: boolean;
  /** 0 to 100. */
  energy: number;
}
export const FRESH_RUN: RunState = { on: false, energy: 100 };

export function toggleRun(s: RunState): RunState {
  return { ...s, on: !s.on && s.energy >= 1 };
}

/** Why running would change nothing just now: afloat, or keeping a companion's pace. */
export type RunHeld = 'boat' | 'company';
/**
 * What to tell a traveler whose press of the run orb changes nothing they can see: the store
 * is empty, or the pace is not theirs to set. The orb still turns, so they run once it is.
 */
export function runNotice(before: RunState, after: RunState, held?: RunHeld): string | undefined {
  if (!before.on && !after.on) return 'You are too tired to run just yet.';
  if (!after.on) return undefined;
  if (held === 'boat') return 'The boat keeps its own pace. You will run again ashore.';
  if (held === 'company') return 'You keep your companion’s pace for now.';
  return undefined;
}

/** Advance one frame. `metersRun` is the distance actually covered while running. */
export function tickRun(s: RunState, dt: number, metersRun: number): RunState {
  const energy =
    metersRun > 0
      ? Math.max(0, s.energy - metersRun * DRAIN_PER_METER)
      : Math.min(100, s.energy + Math.max(0, dt) * RECOVERY_PER_SECOND);
  return { on: s.on && energy > 0, energy };
}
