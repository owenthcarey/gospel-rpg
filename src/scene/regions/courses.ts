/** Where a hull lies on the lake, and how far its bow has swung from straight ahead (+z). */
export interface Berth {
  x: number;
  z: number;
  yaw: number;
}
type Point = readonly [number, number];

/** Half of either hull's beam and length, as drawn. */
export const HULL = { beam: 1.06, length: 2.55 };
/** A hull lying parallel to the other inside this reach of it would touch it. */
const CLOSE: Point = [2.2, 5.2];
/** Where the partners round Simon's bow, to either side of it. */
const ROUND: Point = [3.7, 5.9];
/** How much of a corner is cut, in meters along the way to it and from it. */
const TURN = 2.2;

const ease = (k: number) => {
  const t = Math.min(Math.max(k, 0), 1);
  return t * t * (3 - 2 * t);
};
const span = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Whether the straight way between two places beside Simon's hull keeps clear of it. */
function clear(a: Point, b: Point): boolean {
  for (let k = 0; k <= 40; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / 40,
      z = a[1] + ((b[1] - a[1]) * k) / 40;
    // Either end may lie closer than this: the boats are drawn up bow to stern on the shore.
    if (k > 0 && k < 40 && Math.abs(x) < CLOSE[0] && Math.abs(z) < CLOSE[1]) return false;
  }
  return true;
}
/** The partners' way as Simon sees it from his boat: straight, or round his bow. */
function around(from: Point, to: Point): Point[] {
  const left: Point = [-ROUND[0], ROUND[1]],
    right: Point = [ROUND[0], ROUND[1]];
  const ways: Point[][] = [
    [from, to],
    [from, left, to],
    [from, right, to],
    [from, left, right, to],
    [from, right, left, to],
  ];
  const length = (way: Point[]) => way.slice(1).reduce((sum, p, i) => sum + span(way[i]!, p), 0);
  return (
    ways
      .filter((way) => way.slice(1).every((p, i) => clear(way[i]!, p)))
      .sort((a, b) => length(a) - length(b))[0] ?? ways[0]!
  );
}
/** A point `k` of the way along, its corners rounded. */
function along(way: Point[], k: number): Point {
  const legs = way.slice(1).map((p, i) => span(way[i]!, p));
  const total = legs.reduce((sum, leg) => sum + leg, 0);
  const at = (distance: number): Point => {
    let left = distance;
    for (let i = 0; i < legs.length; i++) {
      if (left <= legs[i]! || i === legs.length - 1) {
        const f = legs[i]! ? Math.min(left / legs[i]!, 1) : 1,
          a = way[i]!,
          b = way[i + 1]!;
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      }
      left -= legs[i]!;
    }
    return way[0]!;
  };
  const middle = total * k,
    reach = Math.min(TURN, middle, total - middle);
  let x = 0,
    z = 0;
  for (let i = -4; i <= 4; i++) {
    const p = at(middle + (reach * i) / 4);
    x += p[0] / 9;
    z += p[1] / 9;
  }
  return [x, z];
}

/** The most of the way round to its course a bow swings, and the pace at which it does. */
const SWING = 0.8;
const HASTE = 16;
/** The least water left between two hulls under way, in meters, where their places allow it. */
const WATER_BETWEEN = 0.25;
/** A voyage is planned at this many moments, and its turns are smoothed over this many. */
const MOMENTS = 120;
/** The share of a voyage in which a bow still turned from the one before comes round. */
const COMES_ROUND = 0.5;
const STEADY = 12;

/** Both boats at every moment of the way from one scene's places to the next's. */
export interface Voyage {
  moments: readonly (readonly [Berth, Berth])[];
  /** How far each boat goes, in meters. */
  lengths: readonly [number, number];
}
/**
 * Simon's boat keeps a straight course. The partners' goes round his bow where a straight one
 * would take it through his hull, and each points its bow where it is going, the more the
 * faster it goes, but never so far that the hulls touch. Set out on in the middle of another,
 * it begins with each bow where that had swung it, `lies`.
 */
export function voyage(
  from: readonly Point[],
  to: readonly Point[],
  lies: readonly number[] = [0, 0],
): Voyage {
  const way = around(
    [from[1]![0] - from[0]![0], from[1]![1] - from[0]![1]],
    [to[1]![0] - to[0]![0], to[1]![1] - to[0]![1]],
  );
  const places = Array.from({ length: MOMENTS + 1 }, (_, k): [Point, Point] => {
    const t = ease(k / MOMENTS),
      r = along(way, t),
      x = from[0]![0] + (to[0]![0] - from[0]![0]) * t,
      z = from[0]![1] + (to[0]![1] - from[0]![1]) * t;
    return [
      [x, z],
      [x + r[0], z + r[1]],
    ];
  });
  const pointed = places.map((_, k) =>
    [0, 1].map((i) => {
      if (k === 0 || k === MOMENTS) return 0;
      const [a, b] = [places[k - 1]![i]!, places[k + 1]![i]!];
      const pace = (span(a, b) * MOMENTS) / 2;
      return Math.atan2(b[0] - a[0], Math.abs(b[1] - a[1])) * SWING * ease(pace / HASTE);
    }),
  );
  // A bow comes round steadily, and lies as it should at either end.
  const near = <T>(values: readonly T[], k: number, reach = STEADY) =>
    values.slice(Math.max(k - reach, 0), k + reach + 1);
  const swung = pointed.map((_, k) => {
    const window = near(pointed, k, Math.min(STEADY, k, MOMENTS - k));
    return [0, 1].map((i) => window.reduce((sum, yaw) => sum + yaw[i]!, 0) / window.length);
  });
  const posed = (k: number, part: number) => {
    const still = 1 - ease(k / MOMENTS / COMES_ROUND);
    return places[k]!.map(([x, z], i): Berth => ({
      x,
      z,
      yaw: swung[k]![i]! * part + lies[i]! * still,
    })) as [Berth, Berth];
  };
  const parts = places.map((_, k) => {
    const room = Math.min(WATER_BETWEEN, clearance(...posed(k, 0)));
    let part = 1;
    while (part > 0 && clearance(...posed(k, part)) < room) part = Math.max(0, part - 0.02);
    return part;
  });
  // Held back a little before and after it must be, for the same reason.
  const least = parts.map((_, k) => Math.min(...near(parts, k)));
  const moments = places.map((_, k) => {
    const around = near(least, k);
    return posed(k, around.reduce((sum, part) => sum + part, 0) / around.length);
  });
  const lengths = [0, 1].map((i) =>
    places.slice(1).reduce((sum, p, k) => sum + span(places[k]![i]!, p[i]!), 0),
  ) as [number, number];
  return { moments, lengths };
}
/** Where a boat is `linear` (0 to 1) of the time into a voyage. */
export function berth(voyage: Voyage, boat: 0 | 1, linear: number): Berth {
  const at = Math.min(Math.max(linear, 0), 1) * MOMENTS,
    k = Math.min(Math.floor(at), MOMENTS - 1),
    f = at - k;
  const a = voyage.moments[k]![boat],
    b = voyage.moments[k + 1]![boat];
  return {
    x: a.x + (b.x - a.x) * f,
    z: a.z + (b.z - a.z) * f,
    yaw: a.yaw + (b.yaw - a.yaw) * f,
  };
}

/** Seconds in which a boat loses the way it had when a new voyage was set out on. */
const RUNS_ON = 1.2;
/**
 * Set out on in the middle of another voyage, a boat does not stop dead to begin again: it runs on
 * as it was going, `was` in meters and radians a second, and that way dies off as the new one
 * gathers. How far it has run on, `since` seconds in.
 */
export function runsOn(was: Berth, since: number): Berth {
  const s = Math.min(Math.max(since / RUNS_ON, 0), 1),
    far = RUNS_ON * s * (1 - s) ** 2;
  return { x: was.x * far, z: was.z * far, yaw: was.yaw * far };
}
/** Where a boat lies on the way, having run on besides. */
export function lying(way: Voyage, boat: 0 | 1, linear: number, was: Berth, since: number): Berth {
  const at = berth(way, boat, linear),
    on = runsOn(was, since);
  return { x: at.x + on.x, z: at.z + on.z, yaw: at.yaw + on.yaw };
}
/** As much of the way both had as they may keep and have no less water between them for it. */
export function keepsClear(
  way: Voyage,
  seconds: number,
  was: readonly [Berth, Berth],
): [Berth, Berth] {
  const part = (share: number) =>
    was.map(({ x, z, yaw }) => ({ x: x * share, z: z * share, yaw: yaw * share })) as [
      Berth,
      Berth,
    ];
  const clear = (share: number) => {
    const both = part(share);
    for (let since = 0; since <= RUNS_ON; since += 0.05) {
      const linear = Math.min(since / seconds, 1),
        room = Math.min(WATER_BETWEEN, clearance(berth(way, 0, linear), berth(way, 1, linear)));
      const [a, b] = ([0, 1] as const).map((i) => lying(way, i, linear, both[i], since));
      if (clearance(a!, b!) < room - 0.001) return false;
    }
    return true;
  };
  let share = 1;
  while (share > 0.05 && !clear(share)) share -= 0.1;
  return part(share > 0.05 ? share : 0);
}

/** The room between the two hulls, negative where they overlap. */
export function clearance(a: Berth, b: Berth): number {
  let gap = -Infinity;
  for (const yaw of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const x = Math.sin(yaw),
      z = Math.cos(yaw);
    const reach = (h: Berth) =>
      HULL.length * Math.abs(x * Math.sin(h.yaw) + z * Math.cos(h.yaw)) +
      HULL.beam * Math.abs(x * Math.cos(h.yaw) - z * Math.sin(h.yaw));
    gap = Math.max(gap, Math.abs((b.x - a.x) * x + (b.z - a.z) * z) - reach(a) - reach(b));
  }
  return gap;
}

/** How far an oar's blade reaches from the middle of its hull, held straight out to the side. */
const OAR = { hand: 0.4, length: 3.65 };
/**
 * How far aft an oar on one side (-1 or 1) must trail, in radians, to keep its blade out of the
 * other hull: nothing with open water beside it, almost along the hull when they lie together.
 */
export function oarTrail(own: Berth, other: Berth, side: number): number {
  const dx = other.x - own.x,
    dz = other.z - own.z,
    across = (dx * Math.cos(own.yaw) - dz * Math.sin(own.yaw)) * side,
    along = Math.abs(dx * Math.sin(own.yaw) + dz * Math.cos(own.yaw));
  if (across <= 0) return 0;
  const turned = Math.abs(other.yaw - own.yaw);
  const half = (side: number, end: number) =>
    HULL.beam * Math.abs(Math.cos(turned + side)) + HULL.length * Math.abs(Math.sin(turned + end));
  // Past the ends of the other hull there is open water again.
  const past = Math.max(0, along - half(Math.PI / 2, Math.PI / 2) - 0.5);
  const room = across - half(0, 0) + past * 3 - 0.15;
  return Math.acos(Math.min(Math.max((room - OAR.hand) / OAR.length, 0.18), 1));
}

/** How fast an oar swings aft or out again, in radians a second, and how finely a voyage is read. */
const SWEEP = 1.7;
const READINGS = 240;
/** Seconds in which it comes to that, rather than swinging at its fastest from the first instant. */
const GATHERS = 0.5;
/**
 * How far one boat's oar trails at each point of a voyage: begun early enough, and no faster than
 * a rower draws it in, to be clear of the other hull whenever the two come close. It starts from
 * wherever the oar was held before.
 */
export function oarSwings(
  way: Voyage,
  boat: 0 | 1,
  side: number,
  seconds: number,
  from: number,
): readonly number[] {
  const step = (SWEEP * seconds) / READINGS,
    half = Math.min(Math.ceil(((GATHERS / 2) * READINGS) / Math.max(seconds, 0.01)), READINGS / 4);
  const near = <T>(all: readonly T[], k: number, by: number) => all.slice(k - by, k + by + 1);
  const needs = Array.from({ length: READINGS + 1 }, (_, k) =>
    oarTrail(berth(way, boat, k / READINGS), berth(way, boat ? 0 : 1, k / READINGS), side),
  );
  // Clear a little before it must be and a little after, there is time to swing it gently.
  const swing = needs.map((_, k) => Math.max(...needs.slice(Math.max(k - half, 0), k + half + 1)));
  for (let k = READINGS - 1; k >= 0; k--) swing[k] = Math.max(swing[k]!, swing[k + 1]! - step);
  for (let k = 1; k <= READINGS; k++) swing[k] = Math.max(swing[k]!, swing[k - 1]! - step);
  const held = swing.map((angle, k) => {
    const most = step * Math.max(k - half, 0);
    return Math.min(Math.max(angle, from - most), from + most);
  });
  // Still swinging out as they arrive, it stays where it has come to: trailing more than it must.
  held.fill(held[READINGS - half]!, READINGS - half);
  return held.map((_, k) => {
    const about = near(held, k, Math.min(half, k, READINGS - k));
    return about.reduce((sum, angle) => sum + angle, 0) / about.length;
  });
}
/** The swing at a share of the way, between the two readings it falls among. */
export function swingAt(swings: readonly number[], share: number): number {
  const at = Math.min(Math.max(share, 0), 1) * (swings.length - 1),
    k = Math.min(Math.floor(at), swings.length - 2);
  return swings[k]! + (swings[k + 1]! - swings[k]!) * (at - k);
}
