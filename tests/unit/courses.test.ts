import { describe, expect, it } from 'vitest';
import { lakeCompositions } from '../../src/content/episode/composition';
import type { SceneId } from '../../src/game/episode/types';
import {
  berth,
  clearance,
  keepsClear,
  lying,
  oarSwings,
  oarTrail,
  swingAt,
  voyage,
  type Berth,
} from '../../src/scene/regions/courses';

const scenes = Object.keys(lakeCompositions) as SceneId[];
const pairs = scenes.flatMap((a) => scenes.filter((b) => b !== a).map((b) => [a, b] as const));
const places = (id: SceneId) => [lakeCompositions[id].boat, lakeCompositions[id].partner] as const;

/**
 * Both boats slid straight from place to place without turning, so the partners' went through
 * Simon's bow to come alongside his net, and through it again on the way to the shore.
 */
describe('The two boats on the lake keep clear of each other', () => {
  it('between any two scenes, setting out from one’s places and lying in the other’s', () => {
    for (const [a, b] of pairs) {
      const way = voyage(places(a), places(b));
      for (const i of [0, 1] as const) {
        expect(berth(way, i, 0), `${a} to ${b}`).toEqual({
          x: expect.closeTo(places(a)[i]![0], 6),
          z: expect.closeTo(places(a)[i]![1], 6),
          yaw: expect.closeTo(0, 6),
        });
        expect(berth(way, i, 1), `${a} to ${b}`).toEqual({
          x: expect.closeTo(places(b)[i]![0], 6),
          z: expect.closeTo(places(b)[i]![1], 6),
          yaw: expect.closeTo(0, 6),
        });
      }
      for (let k = 0; k <= 200; k++)
        expect(
          clearance(berth(way, 0, k / 200), berth(way, 1, k / 200)),
          `${a} to ${b} at ${k / 200}`,
        ).toBeGreaterThan(-0.005);
    }
  });

  it('bringing each bow round steadily, toward where it is going', () => {
    for (const [a, b] of pairs) {
      const way = voyage(places(a), places(b));
      for (const i of [0, 1] as const) {
        const far = Math.abs(places(b)[i]![0] - places(a)[i]![0]) > 5.5;
        let most = 0;
        for (let k = 1; k <= 200; k++) {
          const [was, now] = [berth(way, i, (k - 1) / 200), berth(way, i, k / 200)];
          // A crossing of four seconds, or of its length at a rower's pace: no more than a
          // hundred and fifty-five degrees in one of them.
          const seconds = Math.max(4, ...way.lengths.map((l) => l / 2.9));
          expect(Math.abs(now.yaw - was.yaw), `${a} to ${b} at ${k / 200}`).toBeLessThan(
            (0.055 * seconds) / 4,
          );
          if (Math.abs(now.yaw) > Math.abs(most)) most = now.yaw;
        }
        if (far)
          expect(Math.sign(most), `${a} to ${b}`).toBe(
            Math.sign(places(b)[i]![0] - places(a)[i]![0]),
          );
      }
    }
  });

  /**
   * Read on in the middle of a voyage, the next began with both bows straight ahead: a boat
   * halfway round was turned back in one frame, and all aboard it with it.
   */
  it('sets out in the middle of another voyage with each bow as that left it', () => {
    for (let n = 0; n + 2 < scenes.length; n++) {
      const [a, b, c] = [scenes[n]!, scenes[n + 1]!, scenes[n + 2]!];
      const first = voyage(places(a), places(b));
      for (const share of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
        const left = [berth(first, 0, share), berth(first, 1, share)] as const;
        const way = voyage(
          left.map(({ x, z }) => [x, z] as const),
          places(c),
          left.map(({ yaw }) => yaw),
        );
        const what = `${a} to ${b}, left at ${share} for ${c}`;
        const seconds = Math.max(4, ...way.lengths.map((l) => l / 2.9));
        for (const i of [0, 1] as const) {
          expect(berth(way, i, 0).yaw, what).toBeCloseTo(left[i].yaw, 6);
          expect(berth(way, i, 1).yaw, what).toBeCloseTo(0, 6);
        }
        for (let k = 1; k <= 200; k++) {
          for (const i of [0, 1] as const)
            expect(
              Math.abs(berth(way, i, k / 200).yaw - berth(way, i, (k - 1) / 200).yaw),
              `${what} at ${k / 200}`,
            ).toBeLessThan((0.055 * seconds) / 4);
          expect(
            clearance(berth(way, 0, k / 200), berth(way, 1, k / 200)),
            `${what} at ${k / 200}`,
          ).toBeGreaterThan(-0.02);
        }
      }
    }
  }, 60_000);

  /** An oar was out to the side in one frame and swung well aft in the next. */
  it('draws each oar in before the other hull is near it, no faster than an arm can', () => {
    for (const [a, b] of pairs) {
      const way = voyage(places(a), places(b));
      if (!way) continue;
      const seconds = Math.max(4, ...way.lengths.map((l) => l / 2.9));
      for (const boat of [0, 1] as const)
        for (const side of [-1, 1]) {
          const need = (k: number) =>
            oarTrail(berth(way, boat, k), berth(way, boat ? 0 : 1, k), side);
          const swings = oarSwings(way, boat, side, seconds, need(0));
          let last = swingAt(swings, 0),
            pace = 0;
          expect(last).toBeCloseTo(need(0), 6);
          for (let t = 1 / 60; t <= seconds; t += 1 / 60) {
            const now = swingAt(swings, t / seconds),
              when = `${a} to ${b}, ${boat} ${side} at ${t.toFixed(2)}s`;
            expect(Math.abs(now - last), when).toBeLessThan(0.03);
            // Gathering way and losing it, not at its fastest from one frame to the next.
            expect(Math.abs(now - last - pace), when).toBeLessThan(0.008);
            pace = now - last;
            // Clear of the other hull, but for one it lay beside as they set out.
            if (t > 0.9) expect(now, when).toBeGreaterThan(need(t / seconds) - 0.06);
            last = now;
          }
        }
    }
  }, 60_000);

  it('running on from the way they had when a new voyage is set out on', () => {
    for (const [a, b] of pairs)
      for (const [x, z] of [
        [4, 0],
        [-4, 0],
        [0, 4],
        [0, -4],
      ]) {
        const way = voyage(places(a), places(b)),
          seconds = Math.max(4, ...way.lengths.map((l) => l / 2.9)),
          // The partners going hard one way as Simon's boat goes the other.
          keeps = keepsClear(way, seconds, [
            { x: x!, z: z!, yaw: 0.5 },
            { x: -x!, z: -z!, yaw: -0.5 },
          ]);
        for (let t = 0; t <= seconds; t += 0.05) {
          const [own, other] = ([0, 1] as const).map((i) =>
              lying(way, i, t / seconds, keeps[i], t),
            ) as [Berth, Berth],
            room = clearance(berth(way, 0, t / seconds), berth(way, 1, t / seconds));
          expect(clearance(own, other), `${a} to ${b} at ${t.toFixed(2)}s`).toBeGreaterThan(
            Math.min(room, 0.25) - 0.02,
          );
        }
        // And each still comes to its own place.
        for (const i of [0, 1] as const)
          expect(lying(way, i, 1, keeps[i], seconds)).toEqual(berth(way, i, 1));
      }
  }, 60_000);

  it('trails the oar on the side the other hull lies, and leaves the rest out', () => {
    const own = { x: 0, z: 0, yaw: 0 };
    expect(oarTrail(own, { x: 2.5, z: 1, yaw: 0 }, 1)).toBeGreaterThan(1.2);
    expect(oarTrail(own, { x: 2.5, z: 1, yaw: 0 }, -1)).toBe(0);
    expect(oarTrail(own, { x: -2.5, z: 1, yaw: 0 }, -1)).toBeGreaterThan(1.2);
    expect(oarTrail(own, { x: 9, z: 0, yaw: 0 }, 1)).toBe(0);
    expect(oarTrail(own, { x: 2.5, z: 9, yaw: 0 }, 1)).toBe(0);
  });
});
