import { angleDelta, turnToward } from '../presence';
import type { Point } from '../types';

/** How quickly a hull comes round: it has half of any turn behind it in a quarter second. */
const COME_ABOUT = 2.8;
/** Near enough, in radians, for a bow to lie on its bearing. */
const TRUE = 0.005;

/** The heading a moment on, coming round to its bearing the shorter way. */
export function comeAbout(heading: number, bearing: number, dt: number): number {
  return Math.abs(angleDelta(heading, bearing)) < TRUE
    ? bearing
    : turnToward(heading, bearing, dt, COME_ABOUT);
}
/** How much of its way a hull makes (0–1): little until its bow points where it is going. */
export function headway(heading: number, bearing: number): number {
  return Math.max(0.15, Math.cos(angleDelta(heading, bearing)));
}

/** The pace of a boat under oars, in meters per second. */
export const ROWS = 3.25;
/** What the oars, or the water once they rest, can add to that or take away in a second. */
const PULLS = 5;
/** The last of its way, given up as it touches. */
const TOUCHES = 0.2;
/** The most way it may have with so far to go, and still come in gently. */
const slowing = (left: number): number => TOUCHES + Math.sqrt(2 * PULLS * 0.8 * Math.max(left, 0));
/** Open water enough ahead, in meters, for a boat at its full pace. */
const ROOM = 1.3;

/** The way on a hull a moment on: toward what is asked of it, and never all at once. */
export function underWay(way: Point, asked: Point, dt: number): Point {
  const x = asked.x - way.x,
    z = asked.z - way.z;
  const share = Math.min(1, (PULLS * dt) / Math.max(Math.hypot(x, z), 1e-9));
  return { x: way.x + x * share, z: way.z + z * share };
}
/**
 * The way on a hull holding a course, as its pace toward the next mark and what still carries it
 * aside. `left` is how far there is to go in all: it slows in time to touch gently.
 */
export function onCourse(
  way: Point,
  toward: Point,
  pace: number,
  left: number,
  dt: number,
): { pace: number; aside: Point } {
  const far = Math.max(Math.hypot(toward.x, toward.z), 1e-9),
    x = toward.x / far,
    z = toward.z / far;
  const has = Math.max(0, way.x * x + way.z * z),
    most = PULLS * dt;
  const next = has + Math.max(-most, Math.min(most, pace - has));
  return {
    pace: Math.min(next, slowing(left)),
    aside: underWay({ x: way.x - x * has, z: way.z - z * has }, { x: 0, z: 0 }, dt),
  };
}

/**
 * The way a hull keeps as it nears the land, given up on the side the land is on: a boat rowed at
 * a bank loses its way there, and one rowed along it does not. `open` says whether it could lie
 * so far off from where it is.
 */
export function offTheShore(way: Point, open: (by: Point) => boolean): Point {
  const along = (v: number, by: (d: number) => Point) => {
    if (!v || open(by(Math.sign(v) * ROOM))) return v;
    let clear = 0,
      shut = ROOM;
    for (let i = 0; i < 7; i++) {
      const d = (clear + shut) / 2;
      if (open(by(Math.sign(v) * d))) clear = d;
      else shut = d;
    }
    return Math.sign(v) * Math.min(Math.abs(v), slowing(clear));
  };
  return { x: along(way.x, (x) => ({ x, z: 0 })), z: along(way.z, (z) => ({ x: 0, z })) };
}
