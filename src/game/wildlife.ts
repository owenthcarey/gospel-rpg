import type { Obstacle } from './pathfinding';
import type { Point } from './types';
import { angleDelta, comeRound } from './presence';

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
  /** How many times longer than most it rests between walks; 1 if unset. */
  patience?: number;
  /** Radians per second it turns at, unhurried: a hen's quick 5 if unset. */
  turn?: number;
}

export interface CreatureState {
  x: number;
  z: number;
  heading: number;
  /** Radians per second it is turning at, positive toward a greater heading; none if unset. */
  spin?: number;
  /** Meters per second it is going at; none if unset. */
  pace?: number;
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

/** How far an animal reaches from its middle: ahead, behind and to either side. */
export interface Body {
  front: number;
  back: number;
  side: number;
}
/** How fast a body may give way to a wall, in meters per second: as fast as the quickest trot. */
const GIVE = 3.2;
/**
 * How fast it does so of itself, and the share of its own step and turn it adds to that: enough
 * that no nose reaches the wall. All of them gave way at a run, and a sheep shot sideways.
 */
const EDGES = 0.4;
const YIELDS = 0.3;
/** The pace at which one that has come this close to a thing edges off it, in meters a second. */
export const givesWay = (s: CreatureState, front: number): number =>
  Math.min(GIVE, EDGES + ((s.pace ?? 0) + Math.abs(s.spin ?? 0) * front) * YIELDS);
/**
 * How far to stand an animal off the solid things round it so that no part of it is inside
 * one. Its way is found for its middle alone, and a dog's nose is half a meter ahead of that:
 * one that stopped facing a house had its muzzle through the wall. A thing pushes it straight
 * back, off whichever side asks less, and never through to the far side. Once off to one side,
 * by `off`, it keeps to that unless another asks much less: round a corner it was thrown about.
 */
export function standOff(
  at: Point,
  heading: number,
  body: Body,
  solids: readonly Obstacle[],
  off: Point = { x: 0, z: 0 },
): Point {
  const fx = Math.sin(heading),
    fz = Math.cos(heading);
  const side = body.side + CLEARANCE;
  const from = side - body.back - CLEARANCE,
    to = body.front + CLEARANCE - side;
  const count = Math.max(1, Math.ceil((to - from) / 0.1));
  let x = 0,
    z = 0;
  // A second look settles a corner between two walls.
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const o of solids) {
      const dx = at.x + x - o.x,
        dz = at.z + z - o.z;
      const halfX = o.width / 2 + side,
        halfZ = o.depth / 2 + side;
      if (Math.abs(dx) > halfX + body.front || Math.abs(dz) > halfZ + body.front) continue;
      const sx = Math.sign(dx) || 1,
        sz = Math.sign(dz) || 1;
      let pushX = 0,
        pushZ = 0;
      for (let i = 0; i <= count; i++) {
        const t = from + ((to - from) * i) / count;
        const px = dx + fx * t,
          pz = dz + fz * t;
        if (Math.abs(px) >= halfX || Math.abs(pz) >= halfZ) continue;
        pushX = Math.max(pushX, halfX - sx * px);
        pushZ = Math.max(pushZ, halfZ - sz * pz);
      }
      if (Math.max(pushX, pushZ) < 1e-6) continue;
      moved = true;
      const keepsX = off.x * sx > Math.abs(off.z) ? KEEPS : 0,
        keepsZ = off.z * sz > Math.abs(off.x) ? KEEPS : 0;
      if (pushX - keepsX <= pushZ - keepsZ) x += sx * pushX;
      else z += sz * pushZ;
    }
    if (!moved) break;
  }
  return { x, z };
}

/** Meters less that another side must ask before an animal gives way to that one instead. */
const KEEPS = 0.3;
/** Meters kept between an animal and a solid thing, whose stones may stand out a little from it. */
export const CLEARANCE = 0.08;
const STEP = 0.35;
/** Every sampled point of the straight walk must be open ground. */
export function clearWalk(
  from: Point,
  to: Point,
  walkable: (p: Point) => boolean,
  stride = STEP,
): boolean {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(length / stride));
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
    time: graze ? traits.grazeTime : (1.5 + roll.value * 4) * (traits.patience ?? 1),
    target: undefined,
    startled: false,
    spin: 0,
    pace: 0,
    seed: roll.seed,
  };
}

/** An animal brought round toward a heading, at up to so many radians per second. */
const turned = (s: CreatureState, toward: number, pace: number, dt: number) =>
  comeRound(s.heading, s.spin ?? 0, toward, dt, { pace, gathers: 0.25, slows: 6 });
const turnOf = (traits: CreatureTraits) => traits.turn ?? 5;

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
  const step = advance(
    s,
    s.target,
    traits.speed * (s.startled ? 1.9 : 1),
    turnOf(traits) * (s.startled ? 1.8 : 1),
    dt,
    walkable,
  );
  // The ground can change under a walk (a cart moved, a screen placed): stop where it stands.
  return step.arrived || step.blocked ? rest(step.state, traits) : step.state;
}

/**
 * Strides a second an animal takes at a speed, given what one covers at a walk. As far as a body
 * its size goes at a walk its legs just keep up; past that it reaches out further with each, as
 * a trot does. A dog hurrying after the traveler took more than five a second, its legs a blur.
 */
export function strides(speed: number, stride: number): number {
  const wanted = speed / stride,
    brisk = 1.8 / Math.sqrt(stride);
  return wanted <= brisk ? wanted : brisk + (wanted - brisk) / 4;
}
/** Seconds in which an animal comes to its pace, and slows to a stand from it. */
const GATHERS = 0.35;
/**
 * One stride toward a point. Turn first, then go: an animal facing the wrong way shuffles
 * round before setting off, and it never steps onto closed ground. It comes to its pace from a
 * stand, and slows for the last of the way: `stops` is how much of that there is, if not to the
 * point itself.
 */
function advance(
  s: CreatureState,
  target: Point,
  speed: number,
  turnRate: number,
  dt: number,
  walkable: (p: Point) => boolean,
  stops?: number,
): { state: CreatureState; arrived: boolean; blocked: boolean } {
  const dx = target.x - s.x,
    dz = target.z - s.z;
  const left = Math.hypot(dx, dz);
  const turn = angleDelta(s.heading, Math.atan2(dx, dz));
  const round = turned(s, s.heading + turn, turnRate, dt);
  const going = s.pace ?? 0,
    gains = speed / GATHERS;
  const pace = Math.min(
    // Asked for less than it is doing, it comes down to that as gently.
    Math.max(speed, going - gains * dt) * Math.max(0, Math.cos(turn)),
    going + gains * dt,
    Math.max(Math.sqrt(2 * gains * Math.max(stops ?? left, 0)), 0.05),
  );
  if (left <= pace * dt)
    return {
      state: { ...s, x: target.x, z: target.z, ...round, pace },
      arrived: true,
      blocked: false,
    };
  const step = (pace * dt) / left;
  const next = { x: s.x + dx * step, z: s.z + dz * step };
  if (!walkable(next)) return { state: { ...s, ...round, pace: 0 }, arrived: false, blocked: true };
  return { state: { ...s, ...next, ...round, pace }, arrived: false, blocked: false };
}

/**
 * A dog's extra habit: it takes to someone passing, trots along behind for a while, then
 * loses interest and finds its own way home.
 */
export interface Companion {
  /** Seconds it will keep following. */
  interest: number;
  /** Seconds before it takes an interest again. */
  rest: number;
  /** Waypoints it is working through: round a wall to the traveler, or home afterward. */
  route: Point[];
  /** Seconds until a way is looked for again: to the traveler, or home after giving up. */
  replan: number;
  /** Seconds it has been stopped on its way home by something standing in the path. */
  stuck?: number;
}
export const FOLLOW = {
  /** How near the traveler must pass to be noticed, and how near the dog then keeps. */
  notice: 4.5,
  near: 1.9,
  /** Seconds of following, and of indifference afterward. */
  seconds: 16,
  rest: 30,
  /** How far beyond its own ground it will go. */
  leash: 9,
  /** Trotting after someone, and ambling home, as multiples of its walking pace. */
  pace: 2.9,
  homePace: 1.5,
  /** Seconds it waits behind something in its way home before looking for another way. */
  patience: 1.5,
  /** Seconds before it tries for home again once no way has worked. */
  retry: 6,
} as const;
export function newCompanion(): Companion {
  return { interest: 0, rest: 6, route: [], replan: 0 };
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
/** How far it is from a point along a way. */
const wayTo = (from: Point, way: readonly Point[]): number =>
  way.reduce((sum, p, i) => sum + apart(way[i - 1] ?? from, p), 0);
/** Meters in which a dog on its way home comes to a stand. */
const EASES_OFF = 0.3;
/** Meters short of as far as a dog will be led at which it begins to fall behind. */
const FLAGS = 1.5;
/**
 * A straight run with room for a body: the line and a quarter-meter to either side of it
 * are open at every hand's breadth. Stricter than `clearWalk`, so a trot never clips a corner.
 */
export function clearWay(from: Point, to: Point, walkable: (p: Point) => boolean): boolean {
  const dx = to.x - from.x,
    dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return walkable(to);
  const sx = (-dz / length) * 0.25,
    sz = (dx / length) * 0.25;
  const steps = Math.ceil(length / 0.12);
  for (let i = 1; i <= steps; i++) {
    const x = from.x + (dx * i) / steps,
      z = from.z + (dz * i) / steps;
    if (
      !walkable({ x, z }) ||
      !walkable({ x: x + sx, z: z + sz }) ||
      !walkable({ x: x - sx, z: z - sz })
    )
      return false;
  }
  return true;
}
const standing = (s: CreatureState, time: number, spin = 0): CreatureState => ({
  ...s,
  spin,
  pace: 0,
  mood: 'idle',
  time,
  target: undefined,
  startled: false,
});

/**
 * Advance a following animal. `route(from, to)` finds a way round obstacles; an empty
 * answer means there is none. Pure, like `stepCreature`, which it falls back to whenever
 * the animal is neither following nor on its way home.
 */
export function stepCompanion(
  state: CreatureState,
  traits: CreatureTraits,
  companion: Companion,
  dt: number,
  walkable: (p: Point) => boolean,
  route: (from: Point, to: Point) => Point[],
  traveler?: Point,
): { state: CreatureState; companion: Companion } {
  if (!(dt > 0)) return { state, companion };
  let c: Companion = {
    ...companion,
    rest: Math.max(0, companion.rest - dt),
    replan: Math.max(0, companion.replan - dt),
  };
  const leashed =
    traveler !== undefined && apart(traveler, traits.home) <= traits.roam + FOLLOW.leash;
  if (
    c.interest <= 0 &&
    c.rest <= 0 &&
    !c.route.length &&
    leashed &&
    state.mood !== 'graze' &&
    apart(state, traveler) < FOLLOW.notice
  )
    c = { ...c, interest: FOLLOW.seconds, replan: 0 };
  if (c.interest > 0) {
    const interest = c.interest - dt;
    if (!leashed || interest <= 0) {
      // It has had enough, or been led too far: stop, and head home if it has strayed.
      const home = apart(state, traits.home) > traits.roam ? route(state, traits.home) : [];
      return {
        state: standing(state, 1.5),
        companion: { interest: 0, rest: FOLLOW.rest, route: home, replan: 0 },
      };
    }
    c = { ...c, interest };
    // It flags in the last moment before it has had enough, and as they lead it off too far: this
    // is how many meters it would then come to a stand in.
    const keen = Math.min(
      interest / GATHERS,
      (traits.roam + FOLLOW.leash - apart(traveler, traits.home)) / FLAGS,
      1,
    );
    const heeds = keen < 1 ? (keen ** 2 * traits.speed * FOLLOW.pace * GATHERS) / 2 : Infinity;
    if (apart(state, traveler) <= FOLLOW.near) {
      // Close enough: step round to them, and stand and look up.
      const toward = Math.atan2(traveler.x - state.x, traveler.z - state.z);
      const round = turned(state, toward, turnOf(traits) * 1.2, dt);
      const still = Math.abs(angleDelta(round.heading, toward)) < (state.spin ? 0.05 : 0.35);
      return {
        state: { ...standing(state, 1), ...round, mood: still ? 'idle' : 'walk' },
        companion: { ...c, route: [] },
      };
    }
    let path = c.route;
    if (clearWay(state, traveler, walkable)) path = [traveler];
    else if (c.replan <= 0) {
      // Twice a second at most, even with no way in hand: stepping in and out of reach of
      // someone walking past an obstacle would otherwise ask for a way on every frame.
      path = route(state, traveler);
      c = { ...c, replan: 0.5 };
    }
    // Waypoints are reached exactly: leaving one early would cut the corner it goes round.
    while (path.length > 1 && apart(state, path[0]!) < 0.05) path = path.slice(1);
    const target = path[0];
    if (!target) return { state: standing(state, 0.5), companion: { ...c, route: [] } };
    const step = advance(
      { ...state, mood: 'walk', target, startled: false },
      target,
      traits.speed * FOLLOW.pace,
      turnOf(traits) * 1.6,
      dt,
      walkable,
      // It stops at their heel; the end of a way found for it is only somewhere near them.
      Math.min(
        (path.length > 1 ? wayTo(state, path) : apart(state, traveler)) - FOLLOW.near,
        heeds,
      ),
    );
    return {
      state: step.blocked ? standing(step.state, 0.5, step.state.spin) : step.state,
      companion: { ...c, route: path },
    };
  }
  if (c.route.length) {
    // Ambling home along the way it found.
    let path = c.route;
    while (path.length && apart(state, path[0]!) < 0.05) path = path.slice(1);
    const target = path[0];
    if (!target) return { state: standing(state, 1), companion: { ...c, route: [] } };
    if (apart(state, traits.home) <= traits.roam * 0.6) {
      // On its own ground again it goes a step or so further on its way, slowing to a stand.
      const on = Math.min(EASES_OFF / apart(state, target), 1);
      const ahead = {
        x: state.x + (target.x - state.x) * on,
        z: state.z + (target.z - state.z) * on,
      };
      const eases: CreatureState = { ...state, mood: 'walk', target: ahead, startled: false };
      return {
        state: stepCreature(eases, traits, dt, walkable, traveler),
        companion: { ...c, route: [] },
      };
    }
    const step = advance(
      { ...state, mood: 'walk', target, startled: false },
      target,
      traits.speed * FOLLOW.homePace,
      turnOf(traits) * 1.2,
      dt,
      walkable,
      wayTo(state, path),
    );
    if (!step.blocked) return { state: step.state, companion: { ...c, route: path, stuck: 0 } };
    // Another animal is standing in the way. It may move; if it does not, look for another
    // way from here, and failing that get on with the day and try for home again later.
    const stuck = (c.stuck ?? 0) + dt;
    if (stuck < FOLLOW.patience)
      return {
        state: standing(step.state, 0.5, step.state.spin),
        companion: { ...c, route: path, stuck },
      };
    const again = c.replan <= 0 ? route(state, traits.home) : [];
    return {
      state: standing(step.state, 0.5, step.state.spin),
      companion: again.length
        ? { ...c, route: again, stuck: 0, replan: FOLLOW.retry }
        : { ...c, route: [], stuck: 0, replan: FOLLOW.retry },
    };
  }
  if (c.interest <= 0 && c.replan <= 0 && apart(state, traits.home) > traits.roam) {
    // Left off its own ground with no way home in hand: look for one now and then.
    const home = route(state, traits.home);
    c = { ...c, route: home, stuck: 0, replan: FOLLOW.retry };
    if (home.length) return { state, companion: c };
  }
  return { state: stepCreature(state, traits, dt, walkable, traveler), companion: c };
}

/** A bird on the wing never lands, so it carries a height and a lean as well as a place. */
export interface Flight {
  /** Meters above the region's datum. */
  height: number;
  /** Lean into the turn in radians; positive when it is turning toward a greater heading. */
  bank: number;
  /** Seconds it will still hold for its present mark before choosing another. */
  leg: number;
}
export const FLIGHT = {
  /** Meters: it sinks toward `low` on set wings and climbs toward `high` when it beats them. */
  low: 4.6,
  high: 6.6,
  sink: 0.18,
  climb: 0.5,
  /** Radians per second it can turn, and the lean a full turn gives it. */
  turn: 1.1,
  bank: 0.6,
  /** Meters from its mark at which it has arrived. */
  arrive: 1.2,
} as const;
export function newFlight(state: CreatureState): Flight {
  // Each bird starts at its own height, so a pair is never wingtip to wingtip.
  return {
    height: FLIGHT.low + ((state.seed % 100) / 100) * (FLIGHT.high - FLIGHT.low),
    bank: 0,
    leg: 0,
  };
}

/**
 * One moment of a gull's wheeling. It always flies forward at its pace and steers for a mark
 * somewhere within `roam` of home, taking a new one when it arrives or has circled too long.
 * It glides (`idle`), beats its wings to climb (`walk`) or looks down at the water (`graze`).
 */
export function stepFlight(
  state: CreatureState,
  traits: CreatureTraits,
  flight: Flight,
  dt: number,
): { state: CreatureState; flight: Flight } {
  if (!(dt > 0)) return { state, flight };
  let { seed, target, mood, time } = state;
  let leg = flight.leg - dt;
  if (!target || leg <= 0 || apart(state, target) < FLIGHT.arrive) {
    // The farthest of three marks: a near one would only be circled.
    let best: Point | undefined;
    for (let i = 0; i < 3; i++) {
      let roll = nextRandom(seed);
      const angle = roll.value * Math.PI * 2;
      roll = nextRandom(roll.seed);
      const reach = Math.sqrt(roll.value) * traits.roam;
      seed = roll.seed;
      const mark = {
        x: traits.home.x + Math.sin(angle) * reach,
        z: traits.home.z + Math.cos(angle) * reach,
      };
      if (!best || apart(state, mark) > apart(state, best)) best = mark;
    }
    target = best!;
    leg = apart(state, target) / Math.max(0.1, traits.speed) + 4;
  }
  const want = Math.atan2(target.x - state.x, target.z - state.z);
  const reach = FLIGHT.turn * dt;
  const turn = Math.max(-reach, Math.min(reach, angleDelta(state.heading, want)));
  const heading = state.heading + turn;
  time -= dt;
  if (time <= 0) {
    let roll = nextRandom(seed);
    if (mood !== 'idle') {
      mood = 'idle';
      time = 3 + roll.value * 3;
    } else if (roll.value < traits.appetite) {
      mood = 'graze';
      time = traits.grazeTime;
    } else {
      roll = nextRandom(roll.seed);
      mood = 'walk';
      time = 1.2 + roll.value;
    }
    seed = roll.seed;
  }
  // Low birds beat their wings and high ones rest them, whatever the dice said.
  if (mood !== 'walk' && flight.height <= FLIGHT.low) {
    mood = 'walk';
    time = 1.6;
  } else if (mood === 'walk' && flight.height >= FLIGHT.high) {
    mood = 'idle';
    time = 3;
  }
  const height = Math.max(
    FLIGHT.low,
    Math.min(FLIGHT.high, flight.height + (mood === 'walk' ? FLIGHT.climb : -FLIGHT.sink) * dt),
  );
  const lean = (turn / reach) * FLIGHT.bank;
  return {
    state: {
      x: state.x + Math.sin(heading) * traits.speed * dt,
      z: state.z + Math.cos(heading) * traits.speed * dt,
      heading,
      mood,
      time,
      target,
      startled: false,
      seed,
    },
    flight: { height, leg, bank: flight.bank + (lean - flight.bank) * Math.min(1, dt * 2.5) },
  };
}

/** How animals give voice: one short call every so often, heard only from nearby. */
export const CALL = {
  /** Seconds between one animal's calls, at least, and how much longer some wait. */
  every: 24,
  spread: 23,
  /** Seconds a call stays up. */
  lasts: 2.4,
  /** Meters within which the traveler hears it, and how many are heard at once. */
  range: 9,
  most: 2,
} as const;

/**
 * Which of its calls the animal named `id` is giving at `time`, counted from zero, or
 * nothing while it is quiet. Pure, and on each animal's own clock so a flock never calls
 * in chorus.
 */
export function callAt(id: string, time: number): number | undefined {
  const seed = creatureSeed(id);
  const period = CALL.every + (seed % CALL.spread);
  const t = time + ((seed >>> 8) % period);
  if (!(t >= 0)) return undefined;
  const turn = Math.floor(t / period);
  return t - turn * period < CALL.lasts ? turn : undefined;
}

/** How loud a call is from `far` meters off: full beside the animal, faint at the edge. */
export const callLevel = (far: number): number =>
  far >= CALL.range ? 0 : 1 - 0.65 * Math.max(0, far / CALL.range);

/** How many of an animal's sayings are kept in mind: more than can overlap at one time. */
const SAYINGS_KEPT = 4;

/**
 * The calls that have only now begun. Each line's `key` names one saying of its word, and
 * `heard` keeps the last few keys given voice for each animal, so a word is sounded once
 * however long it stays up, and not again when it is hidden for a while and shown once
 * more: behind an open panel, a wall, the edge of the screen, or a cry of alarm that broke
 * into it and ended first. The next saying has a new key.
 */
export function begunCalls<T extends { id: string; key: string }>(
  heard: Map<string, string[]>,
  lines: readonly T[],
): T[] {
  const begun = lines.filter((line) => !heard.get(line.id)?.includes(line.key));
  for (const line of begun) {
    const kept = heard.get(line.id) ?? [];
    kept.push(line.key);
    if (kept.length > SAYINGS_KEPT) kept.shift();
    heard.set(line.id, kept);
  }
  return begun;
}

/**
 * Lift a word clear of the ones before it when two animals stand so close on screen that
 * their calls would overprint. Each line is centred on `x` and about seven pixels a letter
 * wide; the earlier line, which belongs to the nearer animal, keeps its place.
 */
export function stackCalls<T extends { text: string; x: number; y: number }>(
  lines: readonly T[],
  letter = 7,
  line = 14,
): T[] {
  const placed: T[] = [];
  for (const call of lines) {
    let y = call.y;
    // Raising it over one line may bring it against another, so look again each time.
    for (let tries = 0; tries < placed.length; tries++) {
      const under = placed.find(
        (other) =>
          Math.abs(other.x - call.x) < ((other.text.length + call.text.length) * letter) / 2 &&
          Math.abs(other.y - y) < line,
      );
      if (!under) break;
      y = under.y - line;
    }
    placed.push(y === call.y ? call : { ...call, y });
  }
  return placed;
}

type Standing = Point & { gap: number };
/** Meters from `o` to the nearest point of the walk from `a` to `b`. */
function nearestOn(a: Point, b: Point, o: Point): number {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const square = dx * dx + dz * dz;
  const t =
    square > 1e-12 ? Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.z - a.z) * dz) / square)) : 0;
  return Math.hypot(a.x + dx * t - o.x, a.z + dz * t - o.z);
}
/**
 * Whether the walk from `a` to `b` is one `keepApart` would stop: it comes inside the
 * animal's room, and nearer to it than where the walk begins.
 */
export function crowds(a: Point, b: Point, o: Standing): boolean {
  return nearestOn(a, b, o) < Math.min(o.gap, Math.hypot(a.x - o.x, a.z - o.z)) - 1e-6;
}
/** Only just clear of an animal: one that keeps its place often stands in a narrow one. */
const BERTH = 0.15;
/** How much wider than that a way round may be made, tried narrowest first. */
const BERTHS = [1, 1.6, 2.4];

/**
 * The animals standing with `o` too close together to pass between, as one round room
 * about their middle; nothing when `o` stands alone. Two are together when there is not
 * room for a way just clear of both, and so is anyone together with either.
 */
export function huddled(o: Standing, fixed: readonly Standing[]): Standing | undefined {
  const group = [o];
  for (let i = 0; i < group.length; i++)
    for (const other of fixed)
      if (
        !group.includes(other) &&
        Math.hypot(other.x - group[i]!.x, other.z - group[i]!.z) <
          other.gap + group[i]!.gap + 2 * BERTH
      )
        group.push(other);
  if (group.length < 2) return undefined;
  const x = group.reduce((sum, p) => sum + p.x, 0) / group.length;
  const z = group.reduce((sum, p) => sum + p.z, 0) / group.length;
  return { x, z, gap: Math.max(...group.map((p) => Math.hypot(p.x - x, p.z - z) + p.gap)) };
}
/**
 * Bend a found way round animals standing on it, which the walk grid knows nothing of.
 * A turn that falls inside an animal's room is moved straight out of it. Then, where a leg
 * would be stopped by one, it is led along one side of a square about that animal instead:
 * the side the leg already favours, or the other if the first is shut, only just clear of
 * it or wider if its neighbours stand in that way. Begun from beside the animal, the far
 * side is reached by setting off along the edge of its room and passing behind the square,
 * if no plainer way serves; and if its neighbours stand too close to pass between, the
 * whole huddle is rounded as one. A way round is taken only if `open` passes every part of it
 * and it crowds no other animal. Where the straight way on from
 * the square is shut, the way comes back to the leg's own line instead and follows it. A
 * leg that cannot be led round either side is left as it was, as is one that ends inside
 * an animal's room.
 */
export function roundAbout(
  from: Point,
  path: readonly Point[],
  fixed: readonly Standing[],
  open: (a: Point, b: Point) => boolean,
): Point[] {
  if (!fixed.length) return [...path];
  const clear = (a: Point, b: Point) => open(a, b) && !fixed.some((o) => crowds(a, b, o));
  // Turns first: only where the way ends may it stay inside an animal's room.
  let way: Point[] = [];
  path.forEach((turn, i) => {
    const last = way.at(-1) ?? from;
    const next = path[i + 1];
    const inside = next && fixed.find((o) => Math.hypot(turn.x - o.x, turn.z - o.z) < o.gap);
    if (inside) {
      const far = Math.hypot(turn.x - inside.x, turn.z - inside.z);
      // Dead on the animal there is no way out to prefer: step back along the way come.
      const [ux, uz] =
        far > 1e-6
          ? [(turn.x - inside.x) / far, (turn.z - inside.z) / far]
          : (() => {
              const back = Math.hypot(last.x - turn.x, last.z - turn.z) || 1;
              return [(last.x - turn.x) / back, (last.z - turn.z) / back];
            })();
      const moved = {
        x: inside.x + ux * (inside.gap + BERTH),
        z: inside.z + uz * (inside.gap + BERTH),
      };
      if (open(turn, moved) && open(last, moved) && open(moved, next)) {
        way.push(moved);
        return;
      }
    }
    way.push(turn);
  });
  // Then legs, a few times over: a way round one animal may be a leg past the next.
  for (let pass = 0; pass < 3; pass++) {
    const out: Point[] = [];
    let a = from;
    let bent = false;
    for (const b of way) {
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      const ux = dx / (length || 1),
        uz = dz / (length || 1);
      const along = (o: Point) => (o.x - a.x) * ux + (o.z - a.z) * uz;
      // The first one met; where the way ends beside an animal there is nothing to round.
      const o =
        length > 1e-6
          ? fixed
              .filter((o) => crowds(a, b, o) && Math.hypot(b.x - o.x, b.z - o.z) >= o.gap)
              .sort((p, q) => along(p) - along(q))[0]
          : undefined;
      if (o) {
        // Only just clear of it at first. Animals keep company, though, and the way just
        // clear of one hen may brush the next: then a wider turn about the first is tried.
        // Stopped beside it, the step sideways to the animal's own side passes in front of
        // it and nearer. So where no plain way round serves, one is tried that sets off
        // along the edge of the animal's room, which brings it no nearer, and goes round
        // behind the square. And where its neighbours stand too close to pass between,
        // with a wall on the other hand, the same is tried about the huddle as one.
        const huddle = huddled(o, fixed);
        search: for (const about of huddle ? [o, huddle] : [o]) {
          const t = Math.max(0, Math.min(length, along(about)));
          const offset = (about.x - a.x) * -uz + (about.z - a.z) * ux;
          // It lies to one side of the leg: pass on the other, which is nearer.
          const sides = offset > 0 ? [-1, 1] : [1, -1];
          const far = Math.hypot(about.x - a.x, about.z - a.z);
          const edge = [-(about.z - a.z) / (far || 1), (about.x - a.x) / (far || 1)];
          for (const behind of [false, true])
            for (const wide of BERTHS)
              for (const side of sides) {
                const reach = (about.gap + BERTH) * wide;
                if (behind && (t >= reach || far < 1e-6)) continue;
                const corner = (step: number) => ({
                  x: about.x + -uz * side * reach + ux * step,
                  z: about.z + ux * side * reach + uz * step,
                });
                const turn = Math.sign(edge[0]! * -uz * side + edge[1]! * ux * side) || 1;
                // Starting or ending beside it, it steps out sideways first or in last.
                const round = [
                  ...(behind
                    ? [
                        { x: a.x + edge[0]! * turn * reach, z: a.z + edge[1]! * turn * reach },
                        corner(-reach),
                      ]
                    : [corner(-Math.min(reach, t))]),
                  corner(Math.min(reach, length - t)),
                ];
                const legs = [a, ...round, b];
                if (legs.every((p, i) => i === 0 || clear(legs[i - 1]!, p))) {
                  out.push(...round);
                  bent = true;
                  break search;
                }
                // Past the animal the straight way on may clip a wall the leg itself only
                // just cleared. Then it comes back to its own line a little further on and
                // keeps to it: that line was open, and whoever else stands on it is the
                // next pass's.
                const back = t + 2 * reach;
                if (back >= length - 1e-6) continue;
                const rejoin = { x: a.x + ux * back, z: a.z + uz * back };
                const aside = [a, ...round, rejoin];
                if (
                  aside.every((p, i) => i === 0 || clear(aside[i - 1]!, p)) &&
                  open(rejoin, b) &&
                  !crowds(rejoin, b, o)
                ) {
                  out.push(...round, rejoin);
                  bent = true;
                  break search;
                }
              }
        }
      }
      out.push(b);
      a = b;
    }
    way = out;
    if (!bent) break;
  }
  return way;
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
      // Staying exactly as near is allowed: an animal turning on the spot is going nowhere.
      if (next < other.gap && next < Math.hypot(here.x - other.x, here.z - other.z)) return false;
    }
    return true;
  };
}
