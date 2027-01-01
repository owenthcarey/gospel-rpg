import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Actor } from '../../src/scene/actors/actor';
import { strideRate } from '../../src/game/run';
import { EverydayActivity } from '../../src/scene/actors/everyday';
import { NeighborhoodActivity } from '../../src/scene/actors/neighborhood';
import { RoadActivity } from '../../src/scene/actors/road';
import { AssetLibrary } from '../../src/scene/assets';
import { newGame, DEFAULT_SETTINGS } from '../../src/game/types';
import { distance, WalkGrid } from '../../src/game/pathfinding';

vi.mock('@babylonjs/core/Loading/sceneLoader', async (original) => {
  const actual = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return {
    ...actual,
    LoadAssetContainerAsync: (
      source: string,
      scene: Scene,
      options?: import('@babylonjs/core/Loading/sceneLoader').LoadAssetContainerOptions,
    ) =>
      actual.LoadAssetContainerAsync(
        new Uint8Array(readFileSync('public/assets/models/' + source.split('/').at(-1))),
        scene,
        { ...options, pluginExtension: '.glb' },
      ),
  };
});

let engine: NullEngine;
let scene: Scene;
let library: AssetLibrary;
beforeAll(async () => {
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  scene = new Scene(engine);
  library = new AssetLibrary(scene);
  await library.load(
    ['amos', 'villager', 'bread_basket', 'jug', 'gate', 'handcart', 'cart_handle'],
    () => {},
  );
});
afterAll(() => {
  library.dispose();
  scene.dispose();
  engine.dispose();
});

/**
 * How many frames of the walk go with so many meters in `dt` seconds. The shipped clip is measured
 * at the traveler's pace, rather than assuming its frame rate or duration.
 */
function walkFrames(): (meters: number, dt: number) => number {
  const reference = new Actor(library.instantiate('amos', 'stride-reference'));
  reference.setStrideSpeed(3.25);
  reference.sample('Walk', 0.1);
  const start = reference.playback.frame;
  reference.sample('Walk', 0.1);
  const second = (reference.playback.frame - start) / 0.1;
  reference.dispose();
  return (meters, dt) => second * dt * strideRate(meters / dt);
}

it('matches Amos and Neri foot cadence to their slower companion movement', () => {
  const frames = walkFrames();
  const grid = new WalkGrid();
  const state = newGame();
  state.region = 'capernaum-lanes';
  state.campaign.walk.stage = 'walking';
  state.campaign.walk.route = 'passage';
  const amos = new Actor(library.instantiate('amos', 'companion-amos'), true);
  const neighborhood = new NeighborhoodActivity(
    library,
    new Map([['amos', amos]]),
    () => grid,
    () => {},
    'capernaum-lanes',
  );
  neighborhood.update(state);
  neighborhood.tick(0.1, amos.root.position);
  const amosFrame = amos.playback.frame;
  const amosPosition = amos.root.position.clone();
  neighborhood.tick(0.1, amosPosition);
  expect(amos.playback.frame - amosFrame).toBeCloseTo(
    frames(distance(amosPosition, amos.root.position), 0.1),
    5,
  );

  state.region = 'roadside-farm';
  state.road.company.stage = 'walking';
  state.road.company.route = 'shade';
  const road = new RoadActivity(
    library,
    'roadside-farm',
    () => grid,
    () => {},
  );
  road.update(state);
  const neri = road.conversationActor;
  road.tick(0.1, neri.root.position);
  const neriFrame = neri.playback.frame;
  const neriPosition = neri.root.position.clone();
  road.tick(0.1, neriPosition);
  expect(neri.playback.frame - neriFrame).toBeCloseTo(
    frames(distance(neriPosition, neri.root.position), 0.1),
    5,
  );

  // Stopping the story walk must settle Amos instead of freezing his last stride.
  state.campaign.walk.position = { x: amos.root.position.x, z: amos.root.position.z };
  state.campaign.walk.stage = 'arrived';
  neighborhood.update(state);
  const waiting = amos.root.position.clone();
  neighborhood.tick(0.1, waiting);
  expect(amos.playback.clip).toBe('Idle');
  expect(amos.root.position.equals(waiting)).toBe(true);
  const idleFrame = amos.playback.frame;
  neighborhood.tick(0.1, waiting);
  expect(amos.playback.frame).toBeGreaterThan(idleFrame);
});

it('keeps lane neighbors and the water tender strides at their actual unhurried pace', () => {
  const frames = walkFrames();
  const state = newGame();
  state.region = 'capernaum-lanes';
  const neighborhood = new NeighborhoodActivity(
    library,
    new Map(),
    () => new WalkGrid(),
    () => {},
    state.region,
  );
  neighborhood.update(state);
  const crowd = neighborhood as unknown as { crowd: { actor: Actor }[] };
  // Turned about and set off, all three are out on their walks.
  neighborhood.tick(2.2, state.position);
  const before = crowd.crowd.map(({ actor }) => ({
    frame: actor.playback.frame,
    position: actor.root.position.clone(),
  }));
  neighborhood.tick(0.1, state.position);
  for (const [i, { actor }] of crowd.crowd.entries())
    expect(actor.playback.frame - before[i]!.frame).toBeCloseTo(
      frames(distance(before[i]!.position, actor.root.position), 0.1),
      5,
    );

  const everyday = new EverydayActivity(library, new Map(), state);
  const stations = everyday as unknown as { stations: { actor: Actor }[] };
  const tender = stations.stations[0]!.actor;
  everyday.tick(11.5, state.position);
  expect(tender.playback.clip).toBe('Walk');
  const start = { frame: tender.playback.frame, position: tender.root.position.clone() };
  everyday.tick(0.1, state.position);
  expect(tender.playback.frame - start.frame).toBeCloseTo(
    frames(distance(start.position, tender.root.position), 0.1),
    5,
  );
  everyday.dispose();
});

it('leaves everyone turned as they are when the story moves on around them', () => {
  const state = newGame();
  state.region = 'capernaum-lanes';
  const everyday = new EverydayActivity(library, new Map(), state);
  const { stations } = everyday as unknown as {
    stations: { actor: Actor; active: boolean; definition: { id: string } }[];
  };
  const working = stations.filter((s) => s.active);
  expect(working.length).toBeGreaterThan(0);
  // Set down, they already face their work.
  const set = working.map((s) => s.actor.root.rotation.y);
  everyday.tick(1 / 60, state.position);
  working.forEach((s, i) => expect(s.actor.root.rotation.y).toBeCloseTo(set[i]!, 1));
  // Turned to somebody, they are not spun back to it by every action anyone takes.
  for (const s of working) s.actor.root.rotation.y += 1.4;
  const turned = working.map((s) => s.actor.root.rotation.y);
  everyday.update(structuredClone(state));
  expect(working.map((s) => s.actor.root.rotation.y)).toEqual(turned);
  // They go back to it as time passes.
  for (let i = 0; i < 120; i++) everyday.tick(1 / 60, { x: 60, z: 60 });
  working.forEach((s, i) =>
    expect(Math.abs(s.actor.root.rotation.y - turned[i]!)).toBeGreaterThan(0.5),
  );
  everyday.dispose();
});

/**
 * He turns to the way he will go before he goes it, and comes to his pace over a few frames. He
 * went on at once at the whole of it, sideways or backward until he had come round.
 */
function walksOn(actor: Actor, tick: (dt: number) => void): void {
  const from = actor.root.position.clone();
  let last = from.clone(),
    pace = 0,
    frames = 0;
  while (distance(from, last) < 0.5 && frames++ < 90) {
    tick(1 / 30);
    const now = actor.root.position.clone(),
      step = now.subtract(last),
      next = step.length() * 30;
    expect(next - pace, `frame ${frames}`).toBeLessThan(0.35);
    if (next > 0.01) {
      const way = Math.PI + Math.atan2(step.x, step.z);
      expect(Math.cos(way - actor.root.rotation.y), `frame ${frames}`).toBeGreaterThan(0.75);
    }
    [last, pace] = [now, next];
  }
  expect(actor.playback.clip).toBe('Walk');
  expect(distance(from, last)).toBeGreaterThan(0.45);
}

it('has a greeted worker stop, turn to the traveler and go on from the same step', () => {
  const state = newGame();
  state.region = 'capernaum-lanes';
  const everyday = new EverydayActivity(library, new Map(), state);
  const { stations } = everyday as unknown as {
    stations: { actor: Actor; definition: { id: string } }[];
  };
  const tender = stations.find((s) => s.definition.id === 'water-tender')!.actor;
  // Out on the walk between the water point and the lane.
  everyday.tick(11.5, state.position);
  expect(tender.playback.clip).toBe('Walk');
  // The scene works out where everyone stands once a frame; no frame is drawn here.
  tender.root.computeWorldMatrix(true);
  const stood = tender.root.position.clone();
  const traveler = { x: stood.x + 1.6, z: stood.z };
  expect(everyday.attend('everyday-water-tender', 4)).toBe(true);
  for (let i = 0; i < 40; i++) everyday.tick(0.05, traveler);
  // Two seconds on they have not moved, stand at ease and face east to the traveler.
  expect(distance(stood, tender.root.position)).toBe(0);
  expect(tender.playback.clip).toBe('Idle');
  expect(Math.sin(tender.root.rotation.y - Math.PI)).toBeCloseTo(1, 2);
  for (let i = 0; i < 41; i++) everyday.tick(0.05, traveler);
  // The greeting over, the round goes on from that step, not from where the clock has run to.
  walksOn(tender, (dt) => everyday.tick(dt, traveler));
  // Company on a bench answers from it, and nobody else's greeting stops the tender.
  expect(everyday.attend('everyday-courtyard-company', 4)).toBe(false);
  expect(everyday.attend('street-neighbor-0', 4)).toBe(false);
  expect(everyday.attend(undefined, 4)).toBe(false);
  everyday.dispose();
});

it.each([
  ['outbound', 40, 1],
  ['return', 93, -1],
] as const)('resumes the %s lane patrol from its reduced-motion hold', (_leg, steps, direction) => {
  const frames = walkFrames(),
    state = newGame(),
    saved = structuredClone(state),
    dt = 0.05;
  state.region = 'capernaum-lanes';
  saved.region = state.region;
  const make = () => {
    const activity = new NeighborhoodActivity(
      library,
      new Map(),
      () => new WalkGrid(),
      () => {},
      state.region,
    );
    const crowd = (activity as unknown as { crowd: { actor: Actor }[] }).crowd;
    try {
      activity.update(state);
      activity.settings(DEFAULT_SETTINGS);
    } catch (error) {
      crowd.forEach(({ actor }) => actor.dispose());
      activity.dispose();
      throw error;
    }
    return {
      activity,
      crowd,
      tick: () => activity.tick(dt, state.position),
      placement: () =>
        crowd.map(({ actor }) => ({
          position: actor.root.position.asArray(),
          heading: actor.root.rotation.y,
        })),
      dispose() {
        crowd.forEach(({ actor }) => actor.dispose());
        activity.dispose();
      },
    };
  };

  // Finish the independent uninterrupted reference before constructing the actual activity.
  // Its expected arrays/scalars own no live transform or global clock.
  const reference = make();
  let held: ReturnType<typeof reference.placement>,
    first: ReturnType<typeof reference.placement>,
    second: ReturnType<typeof reference.placement>;
  try {
    for (let i = 0; i < steps; i++) reference.tick();
    held = reference.placement();
    reference.tick();
    first = reference.placement();
    reference.tick();
    second = reference.placement();
  } finally {
    reference.dispose();
  }

  const actual = make();
  try {
    expect(actual.crowd).toHaveLength(3);
    for (let i = 0; i < steps; i++) actual.tick();
    expect(actual.placement()).toEqual(held);
    actual.activity.settings({ ...DEFAULT_SETTINGS, reducedMotion: true });
    expect(actual.placement()).toEqual(held);
    for (let i = 0; i < 40; i++) {
      actual.tick();
      expect(actual.placement()).toEqual(held);
      for (const { actor } of actual.crowd)
        expect(actor.playback).toMatchObject({ clip: 'Idle', frame: 0 });
    }
    actual.activity.settings(DEFAULT_SETTINGS);
    expect(actual.placement()).toEqual(held);
    actual.tick();
    expect(actual.placement()).toEqual(first);
    const started = actual.crowd.map(({ actor }) => ({
      frame: actor.playback.frame,
      position: actor.root.position.clone(),
    }));
    for (const [i, { actor }] of actual.crowd.entries()) {
      const moved = distance(
        { x: held[i]!.position[0]!, z: held[i]!.position[2]! },
        actor.root.position,
      );
      expect(moved).toBeGreaterThan(0);
      expect(moved).toBeLessThan(0.05);
      expect(actor.playback.clip).toBe('Walk');
    }
    // The first neighbor is genuinely on the selected outbound or return leg.
    expect((first[0]!.position[2]! - held[0]!.position[2]!) * direction).toBeGreaterThan(0);
    actual.tick();
    expect(actual.placement()).toEqual(second);
    for (const [i, { actor }] of actual.crowd.entries()) {
      const moved = distance(started[i]!.position, actor.root.position);
      expect(moved).toBeGreaterThan(0);
      expect(moved).toBeLessThan(0.05);
      expect(actor.playback.frame - started[i]!.frame).toBeCloseTo(frames(moved, dt), 5);
    }
    expect(state).toEqual(saved);
  } finally {
    actual.dispose();
  }
});

it('preserves companion travel with reduced motion while holding a stable animation frame', () => {
  const state = newGame();
  state.region = 'capernaum-lanes';
  state.campaign.walk.stage = 'walking';
  state.campaign.walk.route = 'passage';
  const amos = new Actor(library.instantiate('amos', 'reduced-amos'), true);
  const neighborhood = new NeighborhoodActivity(
    library,
    new Map([['amos', amos]]),
    () => new WalkGrid(),
    () => {},
    state.region,
  );
  neighborhood.update(state);
  neighborhood.settings({ ...DEFAULT_SETTINGS, reducedMotion: true });
  neighborhood.tick(0.1, amos.root.position);
  const start = { frame: amos.playback.frame, position: amos.root.position.clone() };
  neighborhood.tick(0.1, start.position);
  expect(distance(start.position, amos.root.position)).toBeGreaterThan(0.1);
  expect(amos.playback.frame).toBe(start.frame);

  state.region = 'roadside-farm';
  state.road.company.stage = 'walking';
  state.road.company.route = 'shade';
  const road = new RoadActivity(
    library,
    state.region,
    () => new WalkGrid(),
    () => {},
  );
  road.update(state);
  road.settings({ ...DEFAULT_SETTINGS, reducedMotion: true });
  const neri = road.conversationActor;
  road.tick(0.1, neri.root.position);
  const neriStart = { frame: neri.playback.frame, position: neri.root.position.clone() };
  road.tick(0.1, neriStart.position);
  expect(distance(neriStart.position, neri.root.position)).toBeGreaterThan(0.1);
  expect(neri.playback.frame).toBe(neriStart.frame);
});

/**
 * At the far end of a walk the way they went flipped in a single frame, and the body took a third
 * of a second to come round: each slid home backwards first, and set off and stopped at full pace.
 */
it('has a lane neighbor and the water tender stop to turn about, and never slide backwards', () => {
  const state = newGame();
  state.region = 'capernaum-lanes';
  const neighborhood = new NeighborhoodActivity(
    library,
    new Map(),
    () => new WalkGrid(),
    () => {},
    state.region,
  );
  neighborhood.update(state);
  neighborhood.settings(DEFAULT_SETTINGS);
  const everyday = new EverydayActivity(library, new Map(), state);
  const { stations } = everyday as unknown as {
    stations: { actor: Actor; definition: { id: string } }[];
  };
  const { crowd } = neighborhood as unknown as { crowd: { actor: Actor }[] };
  const walkers = [
    ...crowd.map(({ actor }) => actor),
    stations.find((s) => s.definition.id === 'water-tender')!.actor,
  ];
  const dt = 1 / 60,
    away = { x: 60, z: 60 };
  const places = () => walkers.map(({ root }) => root.position.clone());
  let last = places(),
    speeds = walkers.map(() => 0);
  const most = walkers.map(() => 0);
  for (let i = 0; i < 25 * 60; i++) {
    scene.incrementRenderId();
    neighborhood.tick(dt, away);
    everyday.tick(dt, away);
    const now = places();
    const next = now.map((p, k) => (p.z - last[k]!.z) / dt);
    for (const [k, speed] of next.entries()) {
      const at = `${walkers[k]!.root.name} at ${(i * dt).toFixed(2)} s`;
      expect(Math.abs(speed - speeds[k]!), at).toBeLessThan(0.1);
      // He faces -z at no turn at all.
      if (Math.abs(speed) > 0.15)
        expect(-Math.cos(walkers[k]!.root.rotation.y) * Math.sign(speed), at).toBeGreaterThan(0.6);
      most[k] = Math.max(most[k]!, Math.abs(speed));
    }
    last = now;
    speeds = next;
  }
  // All of them did walk, at no more than a stroll.
  for (const speed of most) {
    expect(speed).toBeGreaterThan(0.5);
    expect(speed).toBeLessThan(1.35);
  }
  crowd.forEach(({ actor }) => actor.dispose());
  neighborhood.dispose();
  everyday.dispose();
});

it('stops a greeted lane neighbor in their walk to face the traveler, then lets them walk on', () => {
  const state = newGame();
  state.region = 'capernaum-lanes';
  const neighborhood = new NeighborhoodActivity(
    library,
    new Map(),
    () => new WalkGrid(),
    () => {},
    state.region,
  );
  const crowd = (neighborhood as unknown as { crowd: { actor: Actor }[] }).crowd;
  try {
    neighborhood.update(state);
    neighborhood.settings(DEFAULT_SETTINGS);
    const [first, second] = crowd.map(({ actor }) => actor);
    const dt = 0.05;
    // Two seconds into the round, both are walking north.
    const traveler = { x: first!.root.position.x + 1.4, z: first!.root.position.z };
    for (let i = 0; i < 40; i++) neighborhood.tick(dt, traveler);
    expect(first!.playback.clip).toBe('Walk');
    const stopped = first!.root.position.clone();
    const walkingHeading = first!.root.rotation.y;
    // Nobody by that name, and the crowd of a Gospel account, are not theirs to stop.
    expect(neighborhood.attend('shore-listener-0', 4)).toBe(false);
    expect(neighborhood.attend(undefined, 4)).toBe(false);
    expect(neighborhood.attend('street-neighbor-0', 4)).toBe(true);
    // A drawn frame has passed, as one does between any two ticks in the game, so each
    // figure's place in the world is its place now.
    scene.incrementRenderId();
    const other = second!.root.position.clone();
    for (let i = 0; i < 79; i++) neighborhood.tick(dt, traveler);
    // Four seconds standing where they were greeted, turned a quarter round to the traveler.
    expect(first!.root.position.equals(stopped)).toBe(true);
    expect(first!.playback.clip).toBe('Idle');
    const toTraveler = Math.PI + Math.atan2(traveler.x - stopped.x, traveler.z - stopped.z);
    expect(Math.cos(first!.root.rotation.y - toTraveler)).toBeGreaterThan(0.99);
    expect(Math.cos(first!.root.rotation.y - walkingHeading)).toBeLessThan(0.2);
    // The neighbor beside them walked on all the while.
    expect(distance(other, second!.root.position)).toBeGreaterThan(0.3);
    // Then on from the same step, not from wherever the clock has got to; and as well from
    // having turned right about to someone behind.
    neighborhood.tick(dt, traveler);
    walksOn(first!, (dt) => neighborhood.tick(dt, traveler));
    const at = first!.root.position,
      behind = { x: at.x, z: at.z + 1.5 * Math.cos(first!.root.rotation.y) };
    expect(neighborhood.attend('street-neighbor-0', 4)).toBe(true);
    for (let i = 0; i < 80; i++) neighborhood.tick(dt, behind);
    walksOn(first!, (dt) => neighborhood.tick(dt, behind));
  } finally {
    crowd.forEach(({ actor }) => actor.dispose());
    neighborhood.dispose();
  }
});
