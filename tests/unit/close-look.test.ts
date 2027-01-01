import { describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { liftClear, type Seen } from '../../src/scene/presentation/framing';

const pose = { target: Vector3.Zero(), alpha: -Math.PI / 2, beta: 0.78, radius: 33 };
const at = (x: number, z: number, tall = 1.75): Seen => ({ foot: new Vector3(x, 0, z), tall });
const window = { left: 0, top: 289, right: 780, bottom: 631 };
const lift = (traveler: Seen, place?: Seen, panel = window, width = 1280, height = 631) =>
  liftClear(pose, 0.8, width, height, traveler, place, panel);

/** At 1280 × 631 a close look's window begins at 289 pixels, and the traveler stands at 315. */
describe('A close look leaves its subject in sight', () => {
  it('rises just far enough to clear the traveler’s feet, with a little ground beneath', () => {
    // 315.5 pixels less 253: the window's top and its margin of 36.
    expect(lift(at(0, 0)) * 631).toBeCloseTo(62.5, 1);
  });
  it('rises further for a place in front of them, and no further for one behind', () => {
    expect(lift(at(0, 0), at(1, -2, 0.6))).toBeGreaterThan(lift(at(0, 0)) + 0.03);
    expect(lift(at(0, 0), at(1, 2, 0.6))).toBe(lift(at(0, 0)));
  });
  it('stays where it is when nothing is covered', () => {
    expect(lift(at(0, 0), undefined, { ...window, top: 420 })).toBe(0);
    // The window stands at the left, and a traveler right of it is in sight already.
    expect(lift(at(9, 0))).toBe(0);
  });
  it('lets the place go before the traveler, and moves for neither where there is no room', () => {
    expect(lift(at(0, 0), at(0, -14, 0.6))).toBe(lift(at(0, 0)));
    expect(
      lift(at(0, 0), undefined, { left: 32, top: 80, right: 812, bottom: 370 }, 844, 390),
    ).toBe(0);
  });
});
