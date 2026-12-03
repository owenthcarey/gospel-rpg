import type { Point } from './types';
import { angleDelta } from './presence';

/**
 * Village animals wander the way creatures do in the classic games: stand a while, amble a
 * few steps to somewhere nearby, lower their heads, and step aside when someone walks through
 * them. They are scenery with habits: they never block a path, hold a story or enter a save.
 */
export type CreatureMood = 'idle' | 'graze' | 'walk';

export interface CreatureTraits {
  /** Where the animal belongs; it never strays further than `roam` from here. */
  home: Point;
  roam: number;
  /** Walking pace in meters per second. */
  speed: number;
  /** How close the traveler may come before the animal steps away. */
  shy: number;
  /** How often a rest ends in grazing rather than a walk or more standing, 0–1. */
  appetite: number;
  /** Seconds one Graze clip lasts. */
  grazeTime: number;
}

export interface CreatureState {
  x: number;
  z: number;
  heading: number;
  mood: CreatureMood;
  /** Seconds left in a rest or a graze; unused while walking. */
  time: number;
  target?: Point;
  /** Hurrying out of someone's way. */
  startled: boolean;
  seed: number;
}

/** A small deterministic generator, so a region's animals behave the same on every visit. */
export function nextRandom(seed: number): { seed: number; value: number } {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return { seed: next, value: next / 4294967296 };
}

export function creatureSeed(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function newCreature(id: string, traits: CreatureTraits, at: Point = traits.home) {
  let roll = nextRandom(creatureSeed(id));
  const heading = roll.value * Math.PI * 2;
  roll = nextRandom(roll.seed);
  return {
    x: at.x,
    z: at.z,
    heading,
    mood: 'idle',
    // Staggered first rests keep a flock from moving off together.
    time: 0.5 + roll.value * 4,
    startled: false,
    seed: roll.seed,
  } satisfies CreatureState as CreatureState;
}

const STEP = 0.35;
/** Every sampled point of the straight walk must be open ground. */
export function clearWalk(from: Point, to: Point, walkable: (p: Point) => boolean): boolean {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(length / STEP));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!walkable({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }))
      return false;
  }
  return true;
}

function rest(s: CreatureState, traits: CreatureTraits): CreatureState {
  let roll = nextRandom(s.seed);
  const graze = roll.value < traits.appetite;
  roll = nextRandom(roll.seed);
  return {
    ...s,
    mood: graze ? 'graze' : 'idle',
    time: graze ? traits.grazeTime : 1.5 + roll.value * 4,
    target: undefined,
    startled: false,
    seed: roll.seed,
  };
}

/** Somewhere new within reach of home, or nothing if every try is blocked. */
function wander(
  s: CreatureState,
  traits: CreatureTraits,
  walkable: (p: Point) => boolean,
  traveler?: Point,
): CreatureState | undefined {
  let seed = s.seed;
  for (let attempt = 0; attempt < 5; attempt++) {
    let roll = nextRandom(seed);
    const angle = roll.value * Math.PI * 2;
    roll = nextRandom(roll.seed);
    // Square-root spread keeps the animal from clustering at the exact centre.
    const reach = Math.sqrt(roll.value) * traits.roam;
    seed = roll.seed;
    const target = {
      x: traits.home.x + Math.sin(angle) * reach,
      z: traits.home.z + Math.cos(angle) * reach,
    };
    const length = Math.hypot(target.x - s.x, target.z - s.z);
    if (length < 0.6) continue;
    if (traveler && Math.hypot(target.x - traveler.x, target.z - traveler.z) < traits.shy + 0.4)
      continue;
    if (!clearWalk(s, target, walkable)) continue;
    return { ...s, mood: 'walk', target, time: 0, startled: false, seed };
  }
  return undefined;
}

/** A short hurry directly away from the traveler, bending aside if the way is blocked. */
export function stepAside(
  s: CreatureState,
  traits: CreatureTraits,
  walkable: (p: Point) => boolean,
  traveler: Point,
): CreatureState | undefined {
  const away = Math.atan2(s.x - traveler.x, s.z - traveler.z);
  for (const bend of [0, 0.7, -0.7, 1.4, -1.4]) {
    const target = {
      x: s.x + Math.sin(away + bend) * (traits.shy + 0.9),
      z: s.z + Math.cos(away + bend) * (traits.shy + 0.9),
    };
    const fromHome = Math.hypot(target.x - traits.home.x, target.z - traits.home.z);
    if (fromHome > traits.roam + 1.5 || !clearWalk(s, target, walkable)) continue;
    return { ...s, mood: 'walk', target, time: 0, startled: true };
  }
  return undefined;
}

/**
 * Advance one animal by `dt` seconds. Pure: the same state, traits and surroundings always
 * give the same result.
 */
export function stepCreature(
  state: CreatureState,
  traits: CreatureTraits,
  dt: number,
  walkable: (p: Point) => boolean,
  traveler?: Point,
): CreatureState {
  if (!(dt > 0)) return state;
  let s = state;
  const crowded =
    traveler !== undefined && Math.hypot(s.x - traveler.x, s.z - traveler.z) < traits.shy;
  if (crowded && !s.startled && traits.roam > 0) {
    const aside = stepAside(s, traits, walkable, traveler);
    if (aside) s = aside;
  }
  if (s.mood !== 'walk' || !s.target) {
    const time = s.time - dt;
    if (time > 0) return { ...s, time };
    if (s.mood === 'graze' || traits.roam <= 0) return rest({ ...s, mood: 'idle' }, traits);
    const roll = nextRandom(s.seed);
    s = { ...s, seed: roll.seed };
    // Most rests end in a short walk; the remainder stand or graze a little longer.
    return (roll.value < 0.62 && wander(s, traits, walkable, traveler)) || rest(s, traits);
  }
  const dx = s.target.x - s.x,
    dz = s.target.z - s.z;
  const left = Math.hypot(dx, dz);
  const pace = traits.speed * (s.startled ? 1.9 : 1) * dt;
  const want = Math.atan2(dx, dz);
  // Turn first, then go: an animal facing the wrong way shuffles round before setting off.
  const turn = angleDelta(s.heading, want);
  const heading = s.heading + Math.sign(turn) * Math.min(Math.abs(turn), dt * (s.startled ? 9 : 5));
  if (left <= pace) return rest({ ...s, x: s.target.x, z: s.target.z, heading }, traits);
  const facing = Math.max(0, Math.cos(turn));
  const next = { x: s.x + (dx / left) * pace * facing, z: s.z + (dz / left) * pace * facing };
  // The ground can change under a walk (a cart moved, a screen placed): stop where it stands.
  if (!walkable(next)) return rest({ ...s, heading }, traits);
  return { ...s, ...next, heading };
}

/**
 * Keep an animal out of its neighbours: ground within `gap` of another is closed, unless
 * the step takes it further from that neighbour, so two that meet can always part again.
 */
export function keepApart(
  walkable: (p: Point) => boolean,
  self: () => Point,
  others: () => readonly (Point & { gap: number })[],
): (p: Point) => boolean {
  return (p) => {
    if (!walkable(p)) return false;
    const here = self();
    for (const other of others()) {
      const next = Math.hypot(p.x - other.x, p.z - other.z);
      if (next < other.gap && next <= Math.hypot(here.x - other.x, here.z - other.z)) return false;
    }
    return true;
  };
}
