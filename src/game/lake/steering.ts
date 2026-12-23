import { angleDelta, turnToward } from '../presence';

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
