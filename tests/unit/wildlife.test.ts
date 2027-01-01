import { describe, expect, it } from 'vitest';
import { shoreDetails } from '../../src/content/shore-details';
import { CREATURE_ASSETS, isCreatureAsset } from '../../src/content/assets';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { explorationAssets } from '../../src/content/inventories';
import { isLand, obstacles } from '../../src/content/region';
import { sceneryExamine } from '../../src/content/scenery-examine';
import {
  CREATURE_CALLS,
  CREATURE_KINDS,
  CREATURE_TOUCH,
  regionWildlife,
  waters,
  wildlife,
  wildlifeAssets,
  type CreaturePlacement,
} from '../../src/content/wildlife';
import type { ExplorationRegion } from '../../src/game/campaign/types';
import { smoothPath } from '../../src/game/navigation';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import { newGame, type Point } from '../../src/game/types';
import {
  CALL,
  FLIGHT,
  FOLLOW,
  callAt,
  clearWalk,
  crowds,
  clearWay,
  creatureSeed,
  keepApart,
  newCompanion,
  newCreature,
  newFlight,
  nextRandom,
  roundAbout,
  stackCalls,
  stepAside,
  stepCompanion,
  stepCreature,
  stepFlight,
  strides,
  type Companion,
  type CreatureState,
  type CreatureTraits,
} from '../../src/game/wildlife';

const open = () => true;
const traits = (over: Partial<CreatureTraits> = {}): CreatureTraits => ({
  home: { x: 0, z: 0 },
  roam: 3,
  speed: 0.7,
  shy: 0.9,
  appetite: 0.5,
  grazeTime: 4,
  ...over,
});
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function run(
  state: CreatureState,
  t: CreatureTraits,
  seconds: number,
  walkable: (p: Point) => boolean = open,
  traveler?: Point,
  each?: (s: CreatureState, before: CreatureState) => void,
): CreatureState {
  for (let i = 0; i < seconds * 30; i++) {
    const before = state;
    state = stepCreature(state, t, 1 / 30, walkable, traveler);
    each?.(state, before);
  }
  return state;
}
function grid(region: ExplorationRegion): WalkGrid {
  const state = { ...newGame(), region };
  const layout = campaignLayout(region);
  return layout
    ? new WalkGrid(layoutObstacles(state), layout.terrain, layout.bounds.min, layout.bounds.max)
    : new WalkGrid(obstacles, isLand);
}
const kindTraits = (p: CreaturePlacement): CreatureTraits => ({
  home: { x: p.x, z: p.z },
  roam: p.roam,
  speed: CREATURE_KINDS[p.asset].speed,
  shy: CREATURE_KINDS[p.asset].shy,
  appetite: CREATURE_KINDS[p.asset].appetite,
  grazeTime: 4,
});

describe('how an animal spends its morning', () => {
  it('is the same on every visit', () => {
    const t = traits();
    const first = run(newCreature('goat-1', t), t, 90);
    const second = run(newCreature('goat-1', t), t, 90);
    expect(second).toEqual(first);
    expect(run(newCreature('goat-2', t), t, 90)).not.toEqual(first);
    expect(creatureSeed('goat-1')).not.toBe(creatureSeed('goat-2'));
    const roll = nextRandom(7);
    expect(roll.value).toBeGreaterThanOrEqual(0);
    expect(roll.value).toBeLessThan(1);
    expect(nextRandom(7)).toEqual(roll);
  });
  it('stands, grazes and ambles, and never strays past its ground', () => {
    const t = traits();
    const moods = new Set<string>();
    let furthest = 0;
    run(newCreature('sheep-1', t), t, 600, open, undefined, (s) => {
      moods.add(s.mood);
      furthest = Math.max(furthest, far(s, t.home));
    });
    expect([...moods].sort()).toEqual(['graze', 'idle', 'walk']);
    expect(furthest).toBeGreaterThan(1);
    expect(furthest).toBeLessThanOrEqual(t.roam + 1e-6);
  });
  it('turns toward where it is going and never moves faster than its pace', () => {
    const t = traits();
    run(newCreature('goat-3', t), t, 300, open, undefined, (s, before) => {
      const moved = far(s, before);
      expect(moved).toBeLessThanOrEqual(t.speed / 30 + 1e-9);
      if (moved > 1e-6 && s.target && far(s, s.target) > 0.2) {
        const along = Math.atan2(s.x - before.x, s.z - before.z);
        // Movement is scaled by how squarely the animal faces its way, so it never backs up.
        expect(Math.cos(along - s.heading)).toBeGreaterThan(0);
      }
    });
  });
  it('comes to its walk from a stand, and to a stand from its walk', () => {
    // It went at its whole pace in the first frame of a walk and stopped dead in the last.
    const t = traits();
    let pace = 0,
      walks = 0;
    run(newCreature('goat-5', t), t, 300, open, undefined, (s, before) => {
      const now = far(s, before) * 30;
      expect(Math.abs(now - pace)).toBeLessThan((t.speed / 0.35 / 30) * 1.3 + 0.06);
      if (now >= t.speed - 1e-6 && pace < t.speed - 1e-6) walks++;
      pace = now;
    });
    expect(walks).toBeGreaterThan(5);
  });
  it('holds a tethered animal to its place, grazing and resting only', () => {
    const t = traits({ roam: 0, shy: 0 });
    const moods = new Set<string>();
    const end = run(newCreature('donkey-1', t), t, 300, open, { x: 0, z: 0 }, (s) =>
      moods.add(s.mood),
    );
    expect({ x: end.x, z: end.z }).toEqual(t.home);
    expect(moods.has('walk')).toBe(false);
    expect(moods.has('graze')).toBe(true);
  });
  it('steps out of the traveler’s way at a hurry, then settles', () => {
    const t = traits();
    const start = { ...newCreature('hen-1', t), time: 60 };
    const traveler = { x: 0.2, z: 0 };
    const startled = stepCreature(start, t, 1 / 30, open, traveler);
    expect(startled.mood).toBe('walk');
    expect(startled.startled).toBe(true);
    expect(far(startled.target!, traveler)).toBeGreaterThan(t.shy);
    let fastest = 0;
    const end = run(startled, t, 6, open, traveler, (s, before) => {
      fastest = Math.max(fastest, far(s, before) * 30);
    });
    expect(fastest).toBeGreaterThan(t.speed * 1.5);
    expect(far(end, traveler)).toBeGreaterThan(t.shy);
    expect(end.startled).toBe(false);
  });
  it('stays put when there is nowhere to go, rather than walk through a wall', () => {
    const t = traits();
    const pen = (p: Point) => Math.abs(p.x) < 0.3 && Math.abs(p.z) < 0.3;
    const end = run(newCreature('goat-4', t), t, 120, pen, { x: 0.1, z: 0 }, (s) =>
      expect(pen(s)).toBe(true),
    );
    expect(far(end, t.home)).toBeLessThan(0.45);
    expect(clearWalk({ x: 0, z: 0 }, { x: 2, z: 0 }, pen)).toBe(false);
    expect(clearWalk({ x: 0, z: 0 }, { x: 0.2, z: 0.1 }, pen)).toBe(true);
  });
  it('stops where it stands when the ground changes under a walk', () => {
    const t = traits();
    let walking = newCreature('sheep-2', t);
    for (let i = 0; i < 3000 && walking.mood !== 'walk'; i++)
      walking = stepCreature(walking, t, 1 / 30, open);
    expect(walking.mood).toBe('walk');
    const blocked = run(walking, t, 1, () => false);
    expect(blocked.mood).not.toBe('walk');
    expect(far(blocked, walking)).toBeLessThan(0.05);
  });
  it('keeps out of a neighbour, yet can always step away from one', () => {
    let here = { x: 0, z: 0 };
    const neighbour = { x: 1, z: 0, gap: 0.8 };
    const free = keepApart(
      open,
      () => here,
      () => [neighbour],
    );
    expect(free({ x: 0.5, z: 0 })).toBe(false);
    expect(free({ x: 0.1, z: 0 })).toBe(true);
    expect(free({ x: 1, z: 1.2 })).toBe(true);
    // Already too close: toward is closed, away is open.
    here = { x: 0.6, z: 0 };
    expect(free({ x: 0.7, z: 0 })).toBe(false);
    expect(free({ x: 0.5, z: 0 })).toBe(true);
    expect(
      keepApart(
        () => false,
        () => here,
        () => [],
      )({ x: 5, z: 5 }),
    ).toBe(false);
    // Two that share ground never end a long morning on top of each other.
    const t = traits({ roam: 1.6 });
    const pair = [newCreature('pair-1', t), newCreature('pair-2', t, { x: 0.9, z: 0 })];
    const rules = pair.map((_, i) =>
      keepApart(
        open,
        () => pair[i]!,
        () => [{ ...pair[1 - i]!, gap: 0.7 }],
      ),
    );
    let closest = Infinity;
    let moved = 0;
    for (let frame = 0; frame < 600 * 30; frame++)
      for (const i of [0, 1]) {
        const before = pair[i]!;
        pair[i] = stepCreature(before, t, 1 / 30, rules[i]!);
        moved += far(pair[i]!, before);
        closest = Math.min(closest, far(pair[0]!, pair[1]!));
      }
    expect(closest).toBeGreaterThan(0.6);
    expect(moved).toBeGreaterThan(20);
  });
  it('keeps its feet to the ground at a walk, and lengthens its stride past that', () => {
    for (const [kind, { speed, stride, flies }] of Object.entries(CREATURE_KINDS)) {
      if (flies) continue;
      expect(strides(speed, stride), kind).toBeCloseTo(speed / stride, 10);
      expect(strides(0, stride), kind).toBe(0);
      let last = 0;
      for (let v = 0.05; v < 4; v += 0.05) {
        const now = strides(v, stride);
        expect(now, `${kind} at ${v}`).toBeGreaterThan(last);
        expect(now - last, `${kind} at ${v}`).toBeLessThanOrEqual(0.05 / stride + 1e-9);
        last = now;
      }
    }
  });
  it('ignores a frame with no time in it', () => {
    const t = traits();
    const state = newCreature('hen-2', t);
    expect(stepCreature(state, t, 0, open)).toBe(state);
    expect(stepCreature(state, t, Number.NaN, open)).toBe(state);
  });
});

describe('a dog that takes to the traveler', () => {
  const dog = traits({ roam: 3, speed: 1, shy: 0, appetite: 0.35 });
  const straight = (_: Point, to: Point) => [to];
  /** Run a dog beside a traveler whose position may change with time. */
  function follow(
    seconds: number,
    traveler: (t: number) => Point | undefined,
    start: { state: CreatureState; companion: Companion } = {
      state: newCreature('dog-1', dog),
      companion: newCompanion(),
    },
    walkable: (p: Point) => boolean = open,
    route: (from: Point, to: Point) => Point[] = straight,
    each?: (state: CreatureState, companion: Companion, t: number) => void,
  ) {
    let now = start;
    for (let i = 0; i < seconds * 30; i++) {
      now = stepCompanion(now.state, dog, now.companion, 1 / 30, walkable, route, traveler(i / 30));
      each?.(now.state, now.companion, i / 30);
    }
    return now;
  }
  it('leaves a distant traveler alone and behaves like any other animal', () => {
    const lone = follow(120, () => undefined);
    const afar = follow(120, () => ({ x: 30, z: 0 }));
    expect(lone.companion.interest).toBe(0);
    expect(afar.companion.interest).toBe(0);
    expect(far(lone.state, dog.home)).toBeLessThanOrEqual(dog.roam + 1e-6);
    expect(afar.state).toEqual(lone.state);
  });
  it('notices someone passing, trots after them and waits at their heel', () => {
    // The traveler strolls past and away along x, then stops.
    const walk = (t: number) => ({ x: Math.min(8, 1 + Math.max(0, t - 6.5) * 2), z: 1 });
    let followed = false;
    let fastest = 0;
    let last: CreatureState | undefined;
    const end = follow(14, walk, undefined, open, straight, (s, c) => {
      followed ||= c.interest > 0;
      if (last) fastest = Math.max(fastest, far(s, last) * 30);
      last = s;
    });
    expect(followed).toBe(true);
    expect(end.companion.interest).toBeGreaterThan(0);
    expect(far(end.state, walk(14))).toBeLessThanOrEqual(FOLLOW.near + 0.05);
    expect(far(end.state, walk(14))).toBeGreaterThan(1);
    expect(end.state.mood).toBe('idle');
    // It trots faster than it ambles, and looks at the traveler once it has caught up.
    expect(fastest).toBeGreaterThan(dog.speed * 1.5);
    expect(fastest).toBeLessThanOrEqual(dog.speed * FOLLOW.pace + 1e-6);
    const toward = Math.atan2(walk(14).x - end.state.x, walk(14).z - end.state.z);
    expect(Math.cos(toward - end.state.heading)).toBeGreaterThan(0.95);
  });
  it('loses interest after a while, goes home and stays indifferent for a time', () => {
    const beside = () => ({ x: 6, z: 0 });
    // Brought to the traveler's side beyond its own ground, with its interest nearly spent.
    const led = {
      state: { ...newCreature('dog-2', dog), x: 4.5, z: 0 },
      companion: { ...newCompanion(), rest: 0, interest: 0.5 },
    };
    const bored = follow(1, beside, led);
    expect(bored.companion.interest).toBe(0);
    expect(bored.companion.rest).toBeGreaterThan(FOLLOW.rest - 1);
    expect(bored.companion.route.length).toBeGreaterThan(0);
    const home = follow(12, beside, bored);
    expect(far(home.state, dog.home)).toBeLessThanOrEqual(dog.roam);
    expect(home.companion.route).toEqual([]);
    // Still indifferent although the traveler stands close by.
    const near = follow(10, () => ({ x: home.state.x + 1, z: home.state.z }), home);
    expect(near.companion.interest).toBe(0);
    // Then it takes to them again, as soon as its head is up.
    const rested = follow(9, () => undefined, near);
    let again = false;
    follow(
      8,
      () => ({ x: rested.state.x + 1, z: rested.state.z }),
      rested,
      open,
      straight,
      (_, c) => (again ||= c.interest > 0),
    );
    expect(again).toBe(true);
  });
  it('comes to its trot and slows from it, wherever it is going and whatever ends it', () => {
    // It was at its whole pace in one frame, and stood dead still in the next.
    const most = 0.65;
    const steady = (
      name: string,
      seconds: number,
      traveler: (t: number) => Point | undefined,
      start: { state: CreatureState; companion: Companion },
      walkable: (p: Point) => boolean = open,
      route = straight,
    ) => {
      let last = start.state,
        pace = 0,
        fastest = 0;
      const end = follow(seconds, traveler, start, walkable, route, (s, _, t) => {
        const now = far(s, last) * 30;
        expect(Math.abs(now - pace), `${name} at ${t.toFixed(2)}`).toBeLessThan(most);
        fastest = Math.max(fastest, now);
        [last, pace] = [s, now];
      });
      return { end, fastest };
    };
    const noticed = { ...newCompanion(), rest: 0 };
    const at = (x: number) => ({ ...newCreature('dog-4', dog), x, z: 0 });
    // Up to someone standing, and along behind someone slower than itself.
    expect(
      steady('to heel', 5, () => ({ x: 6, z: 0 }), {
        state: at(1),
        companion: { ...noticed, interest: 9 },
      }).fastest,
    ).toBeGreaterThan(2);
    const heel = steady('behind', 7, (t) => ({ x: 3 + t * 1.2, z: 0 }), {
      state: at(1),
      companion: { ...noticed, interest: 14 },
    });
    expect(heel.end.state.x).toBeGreaterThan(8.5);
    // Up to them by a way found for it, which ends beside them rather than at them.
    const rail = (p: Point) => !(Math.abs(p.z - 0.3) < 0.1 && p.x > 2 && p.x < 5);
    steady(
      'found way',
      5,
      () => ({ x: 6, z: 0 }),
      { state: at(1), companion: { ...noticed, interest: 9 } },
      rail,
      () => [{ x: 6.4, z: 0 }],
    );
    // Tired of it on the way, led off its ground, and going home.
    steady('tired', 12, (t) => ({ x: 3 + t * 3, z: 0 }), {
      state: at(1),
      companion: { ...noticed, interest: 1.2 },
    });
    steady('led off', 14, (t) => ({ x: 4 + t * 2.8, z: 0 }), {
      state: at(2),
      companion: { ...noticed, interest: 14 },
    });
  });
  it('will not be led far from its own ground', () => {
    const away = (t: number) => ({ x: 1 + t * 2.5, z: 0 });
    let furthest = 0;
    const end = follow(40, away, undefined, open, straight, (s) => {
      furthest = Math.max(furthest, far(s, dog.home));
    });
    expect(furthest).toBeLessThanOrEqual(dog.roam + FOLLOW.leash + 0.5);
    expect(end.companion.interest).toBe(0);
    expect(far(end.state, dog.home)).toBeLessThanOrEqual(dog.roam);
  });
  it('goes round a wall by the way it is given and never through it', () => {
    // A wall along x = 2 from z = -3 to z = 3, with the traveler waiting behind it.
    const wall = (p: Point) => !(Math.abs(p.x - 2) < 0.3 && Math.abs(p.z) < 3);
    const round = (from: Point, to: Point) =>
      from.x < 2 === to.x < 2 ? [to] : [{ x: 2, z: 3.8 }, to];
    const waiting = () => ({ x: 4, z: 0 });
    const start = {
      state: { ...newCreature('dog-3', dog), x: 0.5, z: 0 },
      companion: { ...newCompanion(), rest: 0 },
    };
    const end = follow(12, waiting, start, wall, round, (s) => {
      if (!wall(s)) throw new Error(`through the wall at ${s.x},${s.z}`);
    });
    expect(end.state.x).toBeGreaterThan(2.3);
    expect(far(end.state, waiting())).toBeLessThanOrEqual(FOLLOW.near + 0.05);
    // A line that passes within a body's width of the wall's corner is no clear way.
    expect(clearWay({ x: 1.89, z: 3.58 }, waiting(), wall)).toBe(false);
    expect(clearWay({ x: 3, z: 3 }, waiting(), wall)).toBe(true);
    expect(clearWay(waiting(), waiting(), wall)).toBe(true);
    // With no way round at all it simply waits where it is.
    const stuck = follow(6, waiting, start, wall, () => []);
    expect(stuck.state.x).toBeLessThan(1.8);
  });
  it('is the same every time and ignores a frame with no time in it', () => {
    const walk = (t: number) => ({ x: 1 + t * 0.4, z: 0.5 });
    expect(follow(30, walk)).toEqual(follow(30, walk));
    const state = newCreature('dog-4', dog);
    const companion = newCompanion();
    const still = stepCompanion(state, dog, companion, 0, open, straight, { x: 1, z: 0 });
    expect(still.state).toBe(state);
    expect(still.companion).toBe(companion);
  });
});

describe('a gull on the wing', () => {
  const gull = traits({ roam: 9, speed: 3.6, shy: 0, appetite: 0.4, grazeTime: 64 / 30 });
  /** Fly one bird, handing each moment and the one before it to `each`. */
  const fly = (
    id: string,
    seconds: number,
    each?: (now: ReturnType<typeof stepFlight>, before: ReturnType<typeof stepFlight>) => void,
  ) => {
    const state = newCreature(id, gull);
    let now = { state, flight: newFlight(state) };
    for (let i = 0; i < seconds * 30; i++) {
      const before = now;
      now = stepFlight(now.state, gull, now.flight, 1 / 30);
      each?.(now, before);
    }
    return now;
  };
  it('never stops, never turns sharply and keeps to its stretch of sky', () => {
    const moods = new Set<string>();
    const marks = new Set<string>();
    let furthest = 0;
    fly('gull-1', 600, ({ state, flight }, before) => {
      const moved = far(state, before.state);
      expect(moved).toBeCloseTo(gull.speed / 30, 9);
      const turned = Math.abs(
        Math.atan2(
          Math.sin(state.heading - before.state.heading),
          Math.cos(state.heading - before.state.heading),
        ),
      );
      expect(turned).toBeLessThanOrEqual(FLIGHT.turn / 30 + 1e-9);
      expect(flight.height).toBeGreaterThanOrEqual(FLIGHT.low);
      expect(flight.height).toBeLessThanOrEqual(FLIGHT.high);
      expect(Math.abs(flight.bank)).toBeLessThanOrEqual(FLIGHT.bank);
      expect(state.startled).toBe(false);
      moods.add(state.mood);
      marks.add(state.target!.x.toFixed(3) + ',' + state.target!.z.toFixed(3));
      expect(far(state.target!, gull.home)).toBeLessThanOrEqual(gull.roam + 1e-9);
      furthest = Math.max(furthest, far(state, gull.home));
    });
    // It may swing wide of a mark by its turning circle, and no further.
    expect(furthest).toBeLessThanOrEqual(gull.roam + (2 * gull.speed) / FLIGHT.turn);
    expect(furthest).toBeGreaterThan(gull.roam * 0.5);
    expect(moods).toEqual(new Set(['idle', 'walk', 'graze']));
    // Ten minutes of marks: it arrives, or gives one up, rather than circling it for ever.
    expect(marks.size).toBeGreaterThan(40);
  });
  it('climbs while it beats its wings, sinks on set ones and leans into its turns', () => {
    let rose = 0;
    let sank = 0;
    let leaned = 0;
    fly('gull-2', 300, ({ state, flight }, before) => {
      const change = flight.height - before.flight.height;
      if (state.mood === 'walk') expect(change).toBeGreaterThanOrEqual(0);
      else expect(change).toBeLessThanOrEqual(0);
      if (change > 0) rose++;
      if (change < 0) sank++;
      const turn = Math.atan2(
        Math.sin(state.heading - before.state.heading),
        Math.cos(state.heading - before.state.heading),
      );
      // After a moment in a steady turn the lean has the turn's sign.
      if (Math.abs(turn) > FLIGHT.turn / 30 - 1e-9 && Math.abs(flight.bank) > FLIGHT.bank * 0.6) {
        expect(Math.sign(flight.bank)).toBe(Math.sign(turn));
        leaned++;
      }
    });
    expect(rose).toBeGreaterThan(300);
    expect(sank).toBeGreaterThan(300);
    expect(leaned).toBeGreaterThan(100);
  });
  it('is the same every time, differs between birds and ignores a frame with no time', () => {
    expect(fly('gull-3', 120)).toEqual(fly('gull-3', 120));
    expect(fly('gull-4', 120).state).not.toEqual(fly('gull-3', 120).state);
    const state = newCreature('gull-5', gull);
    const flight = newFlight(state);
    const still = stepFlight(state, gull, flight, 0);
    expect(still.state).toBe(state);
    expect(still.flight).toBe(flight);
    expect(newFlight(state).height).toBeGreaterThanOrEqual(FLIGHT.low);
    expect(newFlight(state).height).toBeLessThanOrEqual(FLIGHT.high);
  });
});

describe('a cat at rest', () => {
  it('sits several times longer than the others between walks, and washes as they graze', () => {
    const plain = traits({ appetite: 0 });
    const cat = traits({ appetite: 0, patience: 3.5 });
    // The same animal, the same rolls: only the length of each rest differs.
    const rests = (t: CreatureTraits) => {
      const times: number[] = [];
      run(newCreature('cat-1', t), t, 240, open, undefined, (s, before) => {
        if (s.mood === 'idle' && before.mood !== 'idle') times.push(s.time);
      });
      return times;
    };
    const short = rests(plain);
    const long = rests(cat);
    expect(short.length).toBeGreaterThan(long.length);
    expect(long.length).toBeGreaterThan(3);
    for (const time of short) expect(time).toBeLessThanOrEqual(5.5);
    for (const time of long) {
      expect(time).toBeGreaterThanOrEqual(1.5 * 3.5);
      expect(time).toBeLessThanOrEqual(5.5 * 3.5);
    }
    // One that never leaves its place only ever sits or washes.
    const hearth = traits({ roam: 0, appetite: 0.45, patience: 3.5 });
    const moods = new Set<string>();
    const end = run(newCreature('oven-cat', hearth), hearth, 300, open, { x: 0.2, z: 0 }, (s) =>
      moods.add(s.mood),
    );
    expect([...moods].sort()).toEqual(['graze', 'idle']);
    expect(far(end, hearth.home)).toBe(0);
    expect(CREATURE_KINDS.cat.patience).toBeGreaterThan(1);
    expect(CREATURE_KINDS.cat.settle).toBeGreaterThan(0.22);
  });
});

describe('an animal giving voice', () => {
  const ids = (Object.values(wildlife) as CreaturePlacement[][]).flat().map((c) => c.id);
  it('calls briefly on its own clock and is quiet the rest of the time', () => {
    for (const id of ids) {
      // Ten minutes at ten looks a second: every call lasts as long as the last, and the
      // gaps between them never vary for one animal.
      const starts: number[] = [];
      let calling = 0;
      let before: number | undefined;
      for (let i = 0; i < 6000; i++) {
        const turn = callAt(id, i / 10);
        if (turn !== undefined) {
          calling++;
          // One already under way when the region opens has no start to measure from.
          if (before === undefined && i > 0) starts.push(i / 10);
          else if (before !== undefined) expect(turn, id).toBe(before);
        }
        before = turn;
      }
      const gaps = starts.slice(1).map((start, i) => start - starts[i]!);
      expect(starts.length, id).toBeGreaterThanOrEqual(12);
      for (const gap of gaps) {
        expect(gap, id).toBeCloseTo(gaps[0]!, 9);
        expect(gap, id).toBeGreaterThanOrEqual(CALL.every);
        expect(gap, id).toBeLessThan(CALL.every + CALL.spread);
      }
      expect(calling / 6000, id).toBeLessThan(CALL.lasts / CALL.every + 0.01);
      // Each call is the next in its turn.
      expect(callAt(id, starts[1]!)).toBe(callAt(id, starts[0]!)! + 1);
    }
    expect(callAt('market-donkey', 12.5)).toBe(callAt('market-donkey', 12.5));
    expect(callAt('market-donkey', -1e6)).toBeUndefined();
    expect(callAt('market-donkey', Number.NaN)).toBeUndefined();
  });
  it('keeps a flock from calling in chorus', () => {
    for (const [region, placed] of Object.entries(wildlife) as [string, CreaturePlacement[]][]) {
      const voiced = placed.filter((c) => CREATURE_CALLS[c.asset]);
      const spoke = voiced.map((c) =>
        Array.from({ length: 6000 }, (_, i) => callAt(c.id, i / 10) !== undefined),
      );
      // Any two that could be heard from one spot speak apart far more often than together.
      spoke.forEach((a, i) =>
        spoke.slice(i + 1).forEach((b, j) => {
          if (far(voiced[i]!, voiced[i + 1 + j]!) > CALL.range * 2) return;
          const alone = a.filter(Boolean).length;
          const together = a.filter((on, t) => on && b[t]).length;
          expect(together, `${region} ${voiced[i]!.id}/${voiced[i + 1 + j]!.id}`).toBeLessThan(
            alone / 2,
          );
        }),
      );
    }
  });
  it('gives every kind within earshot a short word of its own, and the gull none', () => {
    for (const asset of CREATURE_ASSETS) {
      const voice = CREATURE_CALLS[asset];
      expect(Boolean(voice), asset).toBe(!CREATURE_KINDS[asset].flies);
      if (!voice) continue;
      expect(voice.calls.length).toBeGreaterThan(0);
      const others = [voice.alarm, voice.answer].filter((text) => text !== undefined);
      for (const text of [...voice.calls, ...others]) {
        expect(text, asset).toMatch(/^[A-Z][a-z -]+[.!]$/);
        expect(text.length, asset).toBeLessThanOrEqual(12);
      }
      // Only an animal that can be made to hurry has an alarm, and only one that can be
      // touched has an answer.
      if (voice.alarm) expect(CREATURE_KINDS[asset].shy).toBeGreaterThan(0);
      if (voice.answer) expect(CREATURE_TOUCH[asset]?.flees).toBeUndefined();
      if (voice.answer) expect(CREATURE_TOUCH[asset]).toBeDefined();
    }
    const words = CREATURE_ASSETS.flatMap((asset) => CREATURE_CALLS[asset]?.calls ?? []);
    expect(new Set(words).size).toBe(words.length);
  });
});

describe('two animals speaking side by side', () => {
  it("lifts the farther one's word clear of the nearer one's", () => {
    const donkey = { id: 'a', text: 'Hee-haw!', x: 300, y: 200 };
    const dog = { id: 'b', text: 'Woof!', x: 340, y: 204 };
    const [first, second] = stackCalls([donkey, dog]);
    // The nearer animal's word stays over its head; the other's goes one line above it.
    expect(first).toBe(donkey);
    expect(second).toEqual({ ...dog, y: 200 - 14 });
    // Far enough apart, to the side or up and down, nothing moves.
    for (const clear of [
      { ...dog, x: 300 + 46 },
      { ...dog, y: 200 + 14 },
      { ...dog, y: 200 - 14 },
    ])
      expect(stackCalls([donkey, clear])[1]).toBe(clear);
    // A word lifted over one line is lifted again if another is already there.
    const hen = { id: 'c', text: 'Cluck.', x: 310, y: 188 };
    const three = stackCalls([donkey, hen, dog]);
    expect(three.map((call) => call.y)).toEqual([200, 186, 172]);
    for (const a of three)
      for (const b of three)
        if (a !== b)
          expect(Math.abs(a.x - b.x) >= 46 || Math.abs(a.y - b.y) >= 14, a.id + b.id).toBe(true);
    expect(stackCalls([])).toEqual([]);
    expect(stackCalls([dog])).toEqual([dog]);
  });
});

describe('where the animals are', () => {
  const regions = Object.keys(wildlife) as ExplorationRegion[];
  it('keeps indoors to the bakehouse cat and the open lake to its gulls, and every name its own', () => {
    expect(regionWildlife('gathering-house')).toEqual([]);
    expect(explorationAssets('gathering-house').some(isCreatureAsset)).toBe(false);
    // One cat sits where the oven warms the floor, facing the room, and never leaves its place.
    const [cat, ...others] = regionWildlife('bakehouse');
    expect(others).toEqual([]);
    expect(cat).toMatchObject({ asset: 'cat', roam: 0 });
    expect(cat!.heading).toBeDefined();
    expect(wildlifeAssets('bakehouse')).toEqual(['cat']);
    expect(wildlifeAssets('galilee-water')).toEqual(['gull']);
    const ids = regions.flatMap((region) => regionWildlife(region).map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(regions.length).toBeGreaterThanOrEqual(7);
  });
  it.each(regions)('%s loads exactly the kinds it shows', (region) => {
    const shown = new Set(regionWildlife(region).map((c) => c.asset));
    expect(new Set(wildlifeAssets(region))).toEqual(shown);
    expect(explorationAssets(region).filter(isCreatureAsset).sort()).toEqual([...shown].sort());
    // The blob-shadow pool is shared with people and props; swimmers and fliers cast none.
    const shadows = regionWildlife(region).filter(
      (c) => !CREATURE_KINDS[c.asset].swims && !CREATURE_KINDS[c.asset].flies,
    );
    expect(shadows.length).toBeLessThanOrEqual(12);
  });
  /** Open ground for a walker; open water for a swimmer; anywhere at all for a flier. */
  const footing = (region: ExplorationRegion) => {
    const walk = grid(region);
    return (c: CreaturePlacement) =>
      CREATURE_KINDS[c.asset].flies
        ? open
        : CREATURE_KINDS[c.asset].swims
          ? waters[region]!.open
          : (p: Point) => walk.walkable(p);
  };
  it.each(regions)('%s starts every animal on open ground or water with room to turn', (region) => {
    const under = footing(region);
    for (const c of regionWildlife(region)) {
      const open = under(c);
      expect(open(c), c.id).toBe(true);
      for (const [dx, dz] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ] as const)
        expect(open({ x: c.x + dx, z: c.z + dz }), c.id).toBe(true);
      if (c.scale !== undefined) {
        expect(c.scale).toBeGreaterThan(0.4);
        expect(c.scale).toBeLessThan(1);
      }
      for (const other of regionWildlife(region))
        if (other !== c) expect(far(c, other), c.id + '/' + other.id).toBeGreaterThan(0.6);
    }
  });
  it.each(regions)('%s animals keep to their ground or water through ten minutes', (region) => {
    const under = footing(region);
    const land = grid(region);
    for (const c of regionWildlife(region)) {
      const t = kindTraits(c);
      if (CREATURE_KINDS[c.asset].flies) {
        // A flier needs no ground, only to stay over its own stretch of the region.
        const start = newCreature(c.id, t);
        let now = { state: start, flight: newFlight(start) };
        for (let i = 0; i < 600 * 30; i++) {
          now = stepFlight(now.state, t, now.flight, 1 / 30);
          expect(far(now.state, t.home), c.id).toBeLessThanOrEqual(c.roam + 7);
          expect(Math.max(Math.abs(now.state.x), Math.abs(now.state.z)), c.id).toBeLessThan(40);
        }
        continue;
      }
      const open = under(c);
      const swims = CREATURE_KINDS[c.asset].swims;
      let wandered = 0;
      run(newCreature(c.id, t), t, 600, open, undefined, (s) => {
        if (!open(s)) throw new Error(`${c.id} left its place at ${s.x},${s.z}`);
        // No duck ever comes ashore, and no walker wades.
        if (swims && land.walkable(s)) throw new Error(`${c.id} came ashore at ${s.x},${s.z}`);
        wandered = Math.max(wandered, far(s, t.home));
      });
      expect(wandered, c.id).toBeLessThanOrEqual(c.roam + 1e-6);
      // A roaming animal that can never find a clear way is a bad placement.
      if (c.roam > 0) expect(wandered, c.id).toBeGreaterThan(0.6);
    }
  });
  it('lets each dog follow a walk through its village on real ground, then go home', () => {
    let dogs = 0;
    for (const region of regions)
      for (const c of regionWildlife(region).filter((p) => CREATURE_KINDS[p.asset].follows)) {
        dogs++;
        const land = grid(region);
        const walkable = (p: Point) => land.walkable(p);
        const way = (from: Point, to: Point) => smoothPath(land, from, findPath(land, from, to));
        const t = kindTraits(c);
        // The traveler arrives beside the dog, then walks to the far side of its leash and back.
        const start = { x: Math.round(c.x) + 1, z: Math.round(c.z) + 1 };
        expect(walkable(start), c.id).toBe(true);
        const far1 = [
          { x: Math.round(c.x) - 7, z: Math.round(c.z) },
          { x: Math.round(c.x) + 7, z: Math.round(c.z) },
          { x: Math.round(c.x), z: Math.round(c.z) - 7 },
          { x: Math.round(c.x), z: Math.round(c.z) + 7 },
        ].find((p) => walkable(p) && way(start, p).length > 0);
        expect(far1, c.id).toBeDefined();
        const line = [start, ...way(start, far1!)];
        const along = (meters: number): Point => {
          let left = meters;
          for (let i = 1; i < line.length; i++) {
            const leg = far(line[i - 1]!, line[i]!);
            if (left <= leg && leg > 0)
              return {
                x: line[i - 1]!.x + ((line[i]!.x - line[i - 1]!.x) * left) / leg,
                z: line[i - 1]!.z + ((line[i]!.z - line[i - 1]!.z) * left) / leg,
              };
            left -= leg;
          }
          return line.at(-1)!;
        };
        let state = newCreature(c.id, t);
        let companion = newCompanion();
        let noticed: number | undefined;
        let closest = Infinity;
        for (let i = 0; i < 40 * 30 && (noticed === undefined || i < noticed + 12 * 30); i++) {
          // Stands until it is noticed, strolls off at an easy pace, then waits at the far end.
          const traveler = along(noticed === undefined ? 0 : ((i - noticed) / 30) * 1.6);
          const next = stepCompanion(state, t, companion, 1 / 30, walkable, way, traveler);
          state = next.state;
          companion = next.companion;
          if (!walkable(state)) throw new Error(`${c.id} left the ground at ${state.x},${state.z}`);
          if (noticed === undefined && companion.interest > 0) noticed = i;
          if (noticed !== undefined && i > noticed + 8 * 30)
            closest = Math.min(closest, far(state, traveler));
        }
        const followed = noticed !== undefined;
        expect(followed, c.id).toBe(true);
        expect(closest, c.id).toBeLessThanOrEqual(FOLLOW.near + 0.05);
        // The traveler leaves the region; the dog is home again within a minute.
        for (let i = 0; i < 60 * 30; i++) {
          const next = stepCompanion(state, t, companion, 1 / 30, walkable, way, undefined);
          state = next.state;
          companion = next.companion;
          if (!walkable(state)) throw new Error(`${c.id} left the ground at ${state.x},${state.z}`);
        }
        expect(far(state, t.home), c.id).toBeLessThanOrEqual(c.roam + 1e-6);
      }
    expect(dogs).toBeGreaterThanOrEqual(3);
  });
  it('keeps ducks clear of the reeds in Capernaum’s shallows', () => {
    const { open } = waters.capernaum!,
      reeds = shoreDetails().filter((d) => d.asset === 'reeds' && Math.abs(d.z) < 20);
    expect(reeds.length).toBeGreaterThan(6);
    for (const reed of reeds)
      for (let a = 0; a < 6.28; a += 0.2)
        for (const r of [0, 0.5, 0.95])
          expect(open({ x: reed.x + Math.cos(a) * r, z: reed.z + Math.sin(a) * r })).toBe(false);
  });

  it('keeps ducks to regions with water, clear of the land', () => {
    for (const region of regions) {
      const ducks = regionWildlife(region).filter((c) => CREATURE_KINDS[c.asset].swims);
      if (!waters[region]) expect(ducks, region).toEqual([]);
      else {
        const land = grid(region);
        for (let x = -24; x <= 24; x += 0.5)
          for (let z = -24; z <= 24; z += 0.5)
            if (waters[region].open({ x, z }))
              expect(land.walkable({ x, z }), `${region} ${x},${z}`).toBe(false);
      }
    }
    expect(Object.keys(waters).sort()).toEqual(['capernaum', 'reed-landing', 'sheltered-cove']);
  });
  it('lets the traveler pet what can be reached, and only that', () => {
    for (const asset of CREATURE_ASSETS) {
      const touch = CREATURE_TOUCH[asset];
      // A duck on the water and a gull overhead are out of reach; the rest can be approached.
      expect(Boolean(touch), asset).toBe(
        !CREATURE_KINDS[asset].swims && !CREATURE_KINDS[asset].flies,
      );
      if (!touch) continue;
      expect(touch.verb).toBe('Pet');
      expect(touch.text).toMatch(/^(You|The) .+\.$/);
      // An animal that flees must be one that moves and minds being crowded.
      if (touch.flees) expect(CREATURE_KINDS[asset].shy).toBeGreaterThan(0);
    }
    const t = traits();
    const hen = { ...newCreature('hen-9', t), time: 60 };
    const away = stepAside(hen, t, open, { x: 1.2, z: 0 })!;
    expect(away.mood).toBe('walk');
    expect(away.startled).toBe(true);
    expect(far(away.target!, { x: 1.2, z: 0 })).toBeGreaterThan(far(hen, { x: 1.2, z: 0 }));
    expect(stepAside(hen, t, () => false, { x: 1.2, z: 0 })).toBeUndefined();
  });
  it('gives every kind its habits and a living Examine line', () => {
    for (const asset of CREATURE_ASSETS) {
      const kind = CREATURE_KINDS[asset];
      expect(kind.speed).toBeGreaterThan(0.3);
      // Nothing on foot or afloat hurries; a bird on the wing keeps a gull's easy airspeed.
      expect(kind.speed).toBeLessThan(kind.flies ? 5 : 1.2);
      expect(kind.stride).toBeGreaterThan(0);
      expect(kind.appetite).toBeGreaterThan(0);
      expect(kind.appetite).toBeLessThan(1);
      const line = sceneryExamine(asset);
      expect(line?.living, asset).toBe(true);
      expect(line!.text.length).toBeGreaterThan(12);
    }
  });
});

describe("animals in one another's way", () => {
  const dog = traits({ roam: 4, speed: 1, shy: 0, appetite: 0.35 });
  const room = (p: CreaturePlacement) => CREATURE_KINDS[p.asset].shadow[0] * (p.scale ?? 1) * 1.3;

  /** Every kind spun at a hen's pace, 290 degrees a second, from its first frame. */
  it('turns a sheep about without a jerk, no faster than a sheep does', () => {
    const { speed, turn } = CREATURE_KINDS.sheep;
    const t = traits({ speed, turn: turn! });
    let sheep: CreatureState = {
      ...newCreature('meadow-sheep-1', t),
      heading: 0,
      mood: 'walk',
      target: { x: 0.01, z: -2 },
      time: 0,
    };
    let was = 0,
      took = 0;
    while (Math.cos(sheep.heading) > -0.99 && took < 5) {
      const { heading } = sheep;
      sheep = stepCreature(sheep, t, 1 / 60, open);
      took += 1 / 60;
      const rate = Math.abs(sheep.heading - heading) * 60;
      expect(rate).toBeLessThanOrEqual(turn! + 1e-6);
      expect(rate - was, `${took.toFixed(2)} s`).toBeLessThan(0.2);
      was = rate;
    }
    expect(took).toBeGreaterThan(1);
    expect(took).toBeLessThan(2.5);
  });

  it('lets an animal turn on the spot beside a neighbour, and step away from it', () => {
    const gap = 0.88;
    const other = { x: 0, z: gap - 0.01, gap };
    let here: Point = { x: 0, z: 0 };
    const walkable = keepApart(
      open,
      () => here,
      () => [other],
    );
    // Standing where it is, just inside the gap, is not a step toward the neighbour.
    expect(walkable(here)).toBe(true);
    expect(walkable({ x: 0, z: -0.02 })).toBe(true);
    expect(walkable({ x: 0, z: 0.02 })).toBe(false);
    // So one facing its neighbour with somewhere to go behind it turns and leaves.
    let sheep: CreatureState = {
      ...newCreature('meadow-sheep-1', traits()),
      heading: 0,
      mood: 'walk',
      target: { x: 0, z: -2 },
      time: 0,
    };
    const apartWalk = keepApart(
      open,
      () => sheep,
      () => [other],
    );
    for (let i = 0; i < 90; i++) sheep = stepCreature(sheep, traits(), 1 / 30, apartWalk);
    expect(sheep.z).toBeLessThan(-0.5);
    here = sheep;
  });

  it('bends a way round an animal that never moves, on whichever side is open', () => {
    const donkey = { x: 5, z: 0.2, gap: 0.9 };
    const free = () => true;
    const way = roundAbout({ x: 10, z: 0 }, [{ x: 0, z: 0 }], [donkey], free);
    // Two corners on the nearer side, in the order they are met, then the end as before.
    expect(way).toHaveLength(3);
    expect(way.at(-1)).toEqual({ x: 0, z: 0 });
    expect(way[0]!.x).toBeGreaterThan(way[1]!.x);
    for (const corner of way.slice(0, 2)) {
      expect(corner.z).toBeLessThan(0);
      expect(far(corner, donkey)).toBeGreaterThan(donkey.gap + 0.1);
    }
    // No leg of it comes within the donkey's room.
    const legs = [{ x: 10, z: 0 }, ...way];
    for (let i = 1; i < legs.length; i++)
      for (let t = 0; t <= 1; t += 0.02) {
        const p = {
          x: legs[i - 1]!.x + (legs[i]!.x - legs[i - 1]!.x) * t,
          z: legs[i - 1]!.z + (legs[i]!.z - legs[i - 1]!.z) * t,
        };
        expect(far(p, donkey)).toBeGreaterThan(donkey.gap);
      }
    // With that side walled off it goes round the other; with both shut it is left alone.
    const north = roundAbout({ x: 10, z: 0 }, [{ x: 0, z: 0 }], [donkey], (a, b) =>
      [a, b].every((p) => p.z >= 0),
    );
    expect(north).toHaveLength(3);
    expect(north[0]!.z).toBeGreaterThan(0.9);
    expect(roundAbout({ x: 10, z: 0 }, [{ x: 0, z: 0 }], [donkey], () => false)).toEqual([
      { x: 0, z: 0 },
    ]);
    // An animal off the line, or beyond either end of it, changes nothing.
    for (const aside of [
      { x: 5, z: 2, gap: 0.9 },
      { x: 11, z: 0, gap: 0.9 },
      { x: -1, z: 0, gap: 0.9 },
    ])
      expect(roundAbout({ x: 10, z: 0 }, [{ x: 0, z: 0 }], [aside], free)).toEqual([
        { x: 0, z: 0 },
      ]);
  });

  it('never leads a way through the animal it is rounding, nor through another', () => {
    const free = () => true;
    const stopped = (from: Point, way: Point[], standing: (Point & { gap: number })[]) =>
      way.some((p, i) => standing.some((o) => crowds(i ? way[i - 1]! : from, p, o)));
    const from = { x: 0, z: 0 };
    // Beside the animal with the nearer side walled off: the other side would begin by
    // crossing in front of its nose, so it sets off along the edge of the animal's room
    // and goes round behind it instead.
    const beside = { x: 0.9, z: 0.25, gap: 0.92 };
    const walled = (a: Point, b: Point) => Math.min(a.z, b.z) > -0.5;
    const behind = roundAbout(from, [{ x: 10, z: 0 }], [beside], walled);
    expect(behind).toHaveLength(4);
    expect(behind.at(-1)).toEqual({ x: 10, z: 0 });
    expect(stopped(from, behind, [beside])).toBe(false);
    behind.forEach((p, i) => expect(walled(i ? behind[i - 1]! : from, p)).toBe(true));
    // Its first step brings it no nearer the animal, and its second passes behind.
    expect(far(behind[0]!, beside)).toBeGreaterThan(far(from, beside));
    expect(behind[1]!.x).toBeLessThan(beside.x - beside.gap);
    expect(behind[1]!.z).toBeGreaterThan(beside.z + beside.gap);
    // Walled in on both sides there is still no way, and the walk waits.
    expect(
      roundAbout(from, [{ x: 10, z: 0 }], [beside], (a, b) => Math.abs(a.z + b.z) < 1),
    ).toEqual([{ x: 10, z: 0 }]);
    // With that side open it steps out sideways first and goes round.
    const out = roundAbout(from, [{ x: 10, z: 0 }], [beside], free);
    expect(out).toHaveLength(3);
    expect(stopped(from, out, [beside])).toBe(false);
    // An animal standing just past a turn has the turn itself in its room: the turn moves.
    const corner = { x: 5.3, z: -0.1, gap: 0.92 };
    const turned = roundAbout(
      from,
      [
        { x: 5, z: 0 },
        { x: 5, z: 5 },
      ],
      [corner],
      free,
    );
    expect(turned.at(-1)).toEqual({ x: 5, z: 5 });
    expect(far(turned[0]!, corner)).toBeGreaterThan(corner.gap);
    expect(stopped(from, turned, [corner])).toBe(false);
    // Dead on a turn, it still finds a way out, and nothing in it is not a number.
    const on = roundAbout(
      from,
      [
        { x: 5, z: 0 },
        { x: 5, z: 5 },
      ],
      [{ x: 5, z: 0, gap: 0.92 }],
      free,
    );
    expect(on.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z))).toBe(true);
    expect(stopped(from, on, [{ x: 5, z: 0, gap: 0.92 }])).toBe(false);
    // A turn that cannot be moved onto open ground stays where the walk grid put it.
    expect(
      roundAbout(
        from,
        [
          { x: 5, z: 0 },
          { x: 5, z: 5 },
        ],
        [corner],
        () => false,
      ),
    ).toEqual([
      { x: 5, z: 0 },
      { x: 5, z: 5 },
    ]);
    // Two close together: the way round the first may not pass through the second's room.
    for (const pair of [
      [
        { x: 4, z: 0.2, gap: 0.92 },
        { x: 5.5, z: -0.2, gap: 0.92 },
      ],
      [
        { x: 4, z: 0.2, gap: 0.92 },
        { x: 5.5, z: 0.3, gap: 0.92 },
      ],
      [
        { x: 5, z: 0.5, gap: 0.92 },
        { x: 5, z: -0.7, gap: 0.92 },
      ],
      [
        { x: 4, z: 0.2, gap: 0.92 },
        { x: 7, z: -0.2, gap: 0.92 },
      ],
    ]) {
      const way = roundAbout(from, [{ x: 10, z: 0 }], pair, free);
      expect(way.length, JSON.stringify(pair)).toBeGreaterThan(1);
      expect(way.at(-1)).toEqual({ x: 10, z: 0 });
      expect(stopped(from, way, pair), JSON.stringify(pair)).toBe(false);
    }
    // Where the way ends inside an animal's room there is nothing to round: it is left.
    expect(roundAbout(from, [{ x: 5.5, z: 0 }], [{ x: 5, z: 0.1, gap: 0.92 }], free)).toEqual([
      { x: 5.5, z: 0 },
    ]);
    // And `crowds` is the rule the walk itself keeps: nearer than its room and than the start.
    expect(crowds(from, { x: 10, z: 0 }, { x: 5, z: 0.5, gap: 0.92 })).toBe(true);
    expect(crowds(from, { x: 10, z: 0 }, { x: 5, z: 1, gap: 0.92 })).toBe(false);
    expect(crowds(from, { x: 10, z: 0 }, { x: -0.5, z: 0.2, gap: 0.92 })).toBe(false);
  });

  it('swings wider round an animal whose neighbour stands in the tight way round', () => {
    // As it happened inside the gate of Nain: the dog nose to tail with one hen, its way
    // home running between that hen and the next. Just clear of the first on either side
    // brushed the second or crossed the first, so the dog stood for most of half a minute.
    const dog = { x: -3.51, z: 9.82 };
    const home = { x: 2, z: 6 };
    const hens = [
      { x: -2.94, z: 9.91, gap: 0.572 },
      { x: -1.55, z: 8.8, gap: 0.572 },
    ];
    const stopped = (way: Point[]) =>
      way.some((p, i) => hens.some((o) => crowds(i ? way[i - 1]! : dog, p, o)));
    // The straight way is one the walk would refuse.
    expect(stopped([home])).toBe(true);
    const way = roundAbout(dog, [home], hens, () => true);
    expect(way.length).toBeGreaterThan(1);
    expect(way.at(-1)).toEqual(home);
    expect(stopped(way)).toBe(false);
    // It is still a way round and not a tour: no more than a few steps longer.
    const length = (from: Point, points: Point[]) =>
      points.reduce(
        (sum, p, i) =>
          sum + Math.hypot(p.x - (points[i - 1] ?? from).x, p.z - (points[i - 1] ?? from).z),
        0,
      );
    expect(length(dog, way) - length(dog, [home])).toBeLessThan(1.5);
    // A lone animal is still passed only just clear of it, as before.
    const alone = roundAbout(
      { x: 0, z: 0 },
      [{ x: 10, z: 0 }],
      [{ x: 5, z: 0.1, gap: 0.92 }],
      () => true,
    );
    expect(alone).toHaveLength(3);
    expect(Math.abs(alone[0]!.z - 0.1)).toBeCloseTo(0.92 + 0.15, 6);
  });

  it('goes round the far side of an animal it has been stopped beside, when the near side is shut', () => {
    // As a review found it in Capernaum: the dog stopped at the edge of a hen's room, the
    // hen ahead and a little to one side, the house shutting the side away from her. The
    // far side was open, but stepping straight across to it passed in front of the hen,
    // nearer than the dog stood, so it was refused and the dog stood for half a minute.
    const dog = { x: -10.942, z: 3.394 };
    const home = { x: -10, z: -1 };
    const hen = { x: -11.22, z: 2.88, gap: 0.572 };
    const cell = (p: Point) => ({ x: Math.round(p.x), z: Math.round(p.z) });
    // The house: every cell east of the lane down to its corner.
    const ground = (p: Point) => !(cell(p).x >= -10 && cell(p).z >= 3);
    const open = (a: Point, b: Point) => clearWalk(a, b, ground, 0.03);
    expect(crowds(dog, home, hen)).toBe(true);
    const way = roundAbout(dog, [home], [hen], open);
    expect(way.length).toBeGreaterThan(1);
    expect(way.at(-1)).toEqual(home);
    way.forEach((p, i) => {
      const last = i ? way[i - 1]! : dog;
      expect(open(last, p), JSON.stringify(p)).toBe(true);
      expect(crowds(last, p, hen), JSON.stringify(p)).toBe(false);
    });
    // It passed her on the side she stands, away from the house.
    expect(Math.min(...way.slice(0, -1).map((p) => p.x))).toBeLessThan(hen.x - hen.gap);
    // The same in open ground with a second hen standing in every near way round, as it
    // happened inside the gate of Nain.
    const dog2 = { x: -3.169, z: 9.584 };
    const home2 = { x: 2, z: 6 };
    const ahead = { x: -2.66, z: 9.29, gap: 0.572 };
    const along = Math.hypot(home2.x - dog2.x, home2.z - dog2.z);
    const [ux, uz] = [(home2.x - dog2.x) / along, (home2.z - dog2.z) / along];
    const lateral = (ahead.x - dog2.x) * -uz + (ahead.z - dog2.z) * ux;
    // The second stands 1.26 m off the dog on the side away from the first.
    const second = {
      x: dog2.x - Math.sign(lateral) * -uz * 1.2 + ux * 0.4,
      z: dog2.z - Math.sign(lateral) * ux * 1.2 + uz * 0.4,
      gap: 0.572,
    };
    const pair = [ahead, second];
    expect(crowds(dog2, home2, ahead)).toBe(true);
    const out = roundAbout(dog2, [home2], pair, () => true);
    expect(out.length).toBeGreaterThan(1);
    out.forEach((p, i) => {
      const last = i ? out[i - 1]! : dog2;
      for (const o of pair) expect(crowds(last, p, o), JSON.stringify(p)).toBe(false);
    });
  });

  it('goes right round a flock when a hen and her neighbour stand between it and a wall', () => {
    // As it happened in Capernaum after the far side was opened: a hen dead ahead, the
    // house on one hand and a second hen a stride off on the other. Every way round up to
    // twice as wide brushed the second hen, and the dog stood for most of half a minute.
    const dog = { x: -10.981, z: 3.334 };
    const home = { x: -10, z: -1 };
    const hens = [
      { x: -10.953, z: 2.762, gap: 0.572 },
      { x: -12.122, z: 2.8, gap: 0.572 },
    ];
    const cell = (p: Point) => ({ x: Math.round(p.x), z: Math.round(p.z) });
    const ground = (p: Point) => !(cell(p).x >= -10 && cell(p).z >= 3);
    const open = (a: Point, b: Point) => clearWalk(a, b, ground, 0.03);
    expect(crowds(dog, home, hens[0]!)).toBe(true);
    const way = roundAbout(dog, [home], hens, open);
    expect(way.length).toBeGreaterThan(1);
    expect(way.at(-1)).toEqual(home);
    way.forEach((p, i) => {
      const last = i ? way[i - 1]! : dog;
      expect(open(last, p), JSON.stringify(p)).toBe(true);
      for (const hen of hens) expect(crowds(last, p, hen), JSON.stringify(p)).toBe(false);
    });
    // Right round the pair, outside the second hen.
    expect(Math.min(...way.map((p) => p.x))).toBeLessThan(hens[1]!.x - hens[1]!.gap);
  });

  it('comes back to its own line past an animal when a wall shuts the straight way on', () => {
    // As it happened in Capernaum: the dog going home down the side of a house, a hen at
    // its shoulder on the open side. The way round the hen on the house side was open, but
    // the straight line on from there cut the corner of the house, so no way was taken.
    const dog = { x: -10.968, z: 5.56 };
    const home = { x: -10, z: -1 };
    const hen = { x: -11.393, z: 5.165, gap: 0.572 };
    // The house: every cell east of the lane, down to its corner. And an olive to the west.
    const cell = (p: Point) => ({ x: Math.round(p.x), z: Math.round(p.z) });
    const ground = (p: Point) => {
      const c = cell(p);
      return !(c.x >= -10 && c.z >= 3) && !(c.x <= -13 && c.z === 5);
    };
    const open = (a: Point, b: Point) => clearWalk(a, b, ground, 0.03);
    // The way the walk grid found is open, and the hen stands in it.
    expect(open(dog, home)).toBe(true);
    expect(crowds(dog, home, hen)).toBe(true);
    const way = roundAbout(dog, [home], [hen], open);
    expect(way.length).toBeGreaterThan(2);
    expect(way.at(-1)).toEqual(home);
    way.forEach((p, i) => {
      const last = i ? way[i - 1]! : dog;
      expect(open(last, p), JSON.stringify(p)).toBe(true);
      expect(crowds(last, p, hen), JSON.stringify(p)).toBe(false);
    });
    // The last turn before home is back on the line the dog was walking.
    const rejoin = way.at(-2)!;
    const off =
      Math.abs((rejoin.x - dog.x) * (home.z - dog.z) - (rejoin.z - dog.z) * (home.x - dog.x)) /
      Math.hypot(home.x - dog.x, home.z - dog.z);
    expect(off).toBeLessThan(1e-6);
    // Another animal further down that line does not stop the first being rounded: the
    // next look bends the way round it too.
    const further = { x: -10.45, z: 1.5, gap: 0.572 };
    const both = roundAbout(dog, [home], [hen, further], open);
    expect(both.length).toBeGreaterThan(way.length);
    both.forEach((p, i) => {
      const last = i ? both[i - 1]! : dog;
      expect(open(last, p), JSON.stringify(p)).toBe(true);
      for (const o of [hen, further]) expect(crowds(last, p, o), JSON.stringify(p)).toBe(false);
    });
  });

  it('asks for a way to the traveler twice a second at most, even with none in hand', () => {
    // A wall between them, and no way round it to be found.
    const wall = (p: Point) => p.x < 1 || p.x > 1.3;
    let state: CreatureState = { ...newCreature('market-dog', dog), x: 0, z: 0 };
    let companion: Companion = { interest: FOLLOW.seconds, rest: 0, route: [], replan: 0 };
    let asked = 0;
    const beyond = { x: 3.4, z: 0 };
    for (let i = 0; i < 30 * 3; i++)
      ({ state, companion } = stepCompanion(
        state,
        dog,
        companion,
        1 / 30,
        wall,
        () => (asked++, []),
        beyond,
      ));
    expect(asked).toBeGreaterThanOrEqual(5);
    expect(asked).toBeLessThanOrEqual(7);
    expect(state.x).toBe(0);
  });

  it("parts a dog and a sheep that meet nose to nose, each in the other's way home", () => {
    // As it was found in Capernaum: a sheep shooed 3 m off its ground, the dog between it
    // and its pasture, and the sheep on the dog's line home. Neither could move for good.
    const sheepTraits = traits({ home: { x: -18, z: -7 }, roam: 2.4, speed: 0.6 });
    const dogTraits = { ...dog, home: { x: -10, z: -1 }, roam: 4 };
    let sheep: CreatureState = {
      ...newCreature('pasture-sheep-1', sheepTraits),
      x: -16.09,
      z: -4.46,
    };
    let state: CreatureState = { ...newCreature('market-dog', dogTraits), x: -16.9, z: -6.2 };
    const gap = 0.793;
    const sheepWalk = keepApart(
      open,
      () => sheep,
      () => [{ x: state.x, z: state.z, gap }],
    );
    const dogWalk = keepApart(
      open,
      () => state,
      () => [{ x: sheep.x, z: sheep.z, gap }],
    );
    // The scene's way home: the found way, bent round whoever is standing close by.
    const route = (from: Point, to: Point) =>
      roundAbout(
        from,
        [{ x: -16, z: -1 }, to],
        far(from, sheep) < 3 ? [{ x: sheep.x, z: sheep.z, gap }] : [],
        (a, b) => clearWalk(a, b, open, 0.03),
      );
    let companion: Companion = {
      interest: 0,
      rest: FOLLOW.rest,
      route: [{ x: -16, z: -1 }, dogTraits.home],
      replan: 0,
    };
    for (let i = 0; i < 30 * 120; i++) {
      sheep = stepCreature(sheep, sheepTraits, 1 / 30, sheepWalk);
      ({ state, companion } = stepCompanion(state, dogTraits, companion, 1 / 30, dogWalk, route));
    }
    expect(far(state, dogTraits.home)).toBeLessThanOrEqual(dogTraits.roam);
    expect(far(sheep, sheepTraits.home)).toBeLessThanOrEqual(sheepTraits.roam + 0.2);
  });

  it('brings a dog home past a tethered donkey from anywhere it may be left', () => {
    for (const region of ['capernaum', 'capernaum-lanes', 'nain-gate'] as const) {
      const walk = grid(region);
      const placed = wildlife[region]!;
      const home = placed.find((c) => c.asset === 'dog')!;
      const t = { ...kindTraits(home) };
      const fixed = placed
        .filter((c) => c.roam === 0 && !CREATURE_KINDS[c.asset].flies)
        .map((c) => ({ x: c.x, z: c.z, gap: room(home) + room(c) }));
      const base = (p: Point) => walk.walkable(p);
      const route = (from: Point, to: Point) =>
        roundAbout(from, smoothPath(walk, from, findPath(walk, from, to)), fixed, (a, b) =>
          clearWalk(a, b, base, 0.03),
        );
      let tried = 0;
      for (let x = walk.min; x <= walk.max; x++)
        for (let z = walk.min; z <= walk.max; z++) {
          const start = { x, z };
          const away = far(start, t.home);
          if (!base(start) || away <= t.roam || away > t.roam + FOLLOW.leash) continue;
          if (fixed.some((o) => far(o, start) < o.gap)) continue;
          const first = route(start, t.home);
          if (!first.length) continue;
          tried++;
          let state: CreatureState = { ...newCreature(home.id, t), x, z };
          let companion: Companion = { interest: 0, rest: FOLLOW.rest, route: first, replan: 0 };
          const walkable = keepApart(
            base,
            () => state,
            () => fixed,
          );
          for (let i = 0; i < 30 * 90 && far(state, t.home) > t.roam; i++)
            ({ state, companion } = stepCompanion(state, t, companion, 1 / 30, walkable, route));
          expect(far(state, t.home), `${region} from ${x},${z}`).toBeLessThanOrEqual(t.roam);
        }
      expect(tried, region).toBeGreaterThan(50);
    }
  });

  it('does not leave a dog standing for good behind something in its way home', () => {
    // A way that leads straight into a neighbour, and no better one to be found.
    const blocker = { x: 6, z: 0, gap: 0.9 };
    let state: CreatureState = { ...newCreature('market-dog', dog), x: 9, z: 0 };
    let companion: Companion = { interest: 0, rest: 0, route: [{ x: 0, z: 0 }], replan: 0 };
    const walkable = keepApart(
      open,
      () => state,
      () => [blocker],
    );
    let asked = 0;
    const route = () => (asked++, [{ x: 0, z: 0 }]);
    for (let i = 0; i < 30 * 5; i++)
      ({ state, companion } = stepCompanion(state, dog, companion, 1 / 30, walkable, route));
    // It waited, looked again, and gave the way up rather than leaning on it for ever.
    expect(asked).toBeGreaterThanOrEqual(1);
    expect(companion.route).toEqual([]);
    expect(far(state, blocker)).toBeGreaterThanOrEqual(blocker.gap - 0.05);
    // So it is free to notice the traveler again,
    const beside = { x: state.x + 1, z: state.z + 2 };
    ({ companion } = stepCompanion(state, dog, companion, 1 / 30, walkable, route, beside));
    expect(companion.interest).toBeGreaterThan(FOLLOW.seconds - 0.1);
    // and left alone it asks for a way home again, a few times a minute and no more.
    companion = { interest: 0, rest: 0, route: [], replan: 0 };
    asked = 0;
    for (let i = 0; i < 30 * 30; i++) {
      const next = stepCompanion(state, dog, companion, 1 / 30, walkable, () => (asked++, []));
      companion = next.companion;
    }
    expect(asked).toBeGreaterThanOrEqual(4);
    expect(asked).toBeLessThanOrEqual(6);
  });
});
