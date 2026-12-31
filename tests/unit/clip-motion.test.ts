import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { AssetLibrary } from '../../src/scene/assets';
import { Actor } from '../../src/scene/actors/actor';
import { World } from '../../src/scene/world';
import { WalkGrid } from '../../src/game/pathfinding';
import { RUN_SPEED, WALK_ROUND, footfalls } from '../../src/game/run';
import { newGame } from '../../src/game/types';
import { ACTOR_ASSETS } from '../../src/content/assets';
import type { ActorClip } from '../../src/content/assets';
import { posedVertices, posedLowerVertices } from '../helpers/posed-geometry';
import { benchMotion, BENCH_WALK_SPEED, BENCH_TURN_TIME } from '../../src/scene/bench-motion';

vi.mock('@babylonjs/core/Loading/sceneLoader', async (original) => {
  const actual = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return {
    ...actual,
    LoadAssetContainerAsync: (
      source: string,
      scene: import('@babylonjs/core/scene').Scene,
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
  await library.load([...ACTOR_ASSETS], () => {});
}, 60_000);
afterAll(() => {
  library.dispose();
  scene.dispose();
  engine.dispose();
});

const centre = (points: Vector3[]) =>
  points.reduce((sum, p) => sum.addInPlace(p), Vector3.Zero()).scale(1 / points.length);

/** The head's centre and the lowest foot point, posed at evenly spaced phases of a clip. */
function trace(actor: Actor, clip: ActorClip, steps = 12) {
  return Array.from({ length: steps }, (_, i) => {
    actor.sampleAt(clip, i / steps);
    const feet = posedLowerVertices(actor.root);
    return {
      head: centre(posedVertices(actor.root, 'head')),
      floor: Math.min(...feet.map((p) => p.y)),
    };
  });
}
const range = (values: number[]) => Math.max(...values) - Math.min(...values);

/**
 * The walk was played in plain proportion to the traveler's own brisk pace, so a neighbor out for
 * a stroll took four seconds over a stride, legs in slow motion and feet sliding under them.
 */
it('takes strides that match the ground at a stroll, and springs from step to step at a run', () => {
  for (const name of ['villager', 'hannah', 'simon', 'jesus', 'traveler'] as const) {
    const actor = new Actor(library.instantiate(name, 'stroll-' + name));
    const facing = Matrix.Invert(actor.root.computeWorldMatrix(true));
    /** Meters walked in one round of the clip, from how long that takes at this speed. */
    const covers = (speed: number) => {
      actor.setStrideSpeed(speed);
      actor.setClip('Idle');
      actor.sample('Walk', 0);
      const { from, to } = actor.model.animations.find((g) => /Walk$/.test(g.name))!;
      const first = actor.playback.frame;
      actor.sample('Walk', 0.02);
      const rounds = (actor.playback.frame - first) / (to - from);
      return (speed * 0.02) / rounds;
    };
    // How far one foot reaches from its foremost to its hindmost, along the way he goes.
    const reach = range(
      Array.from({ length: 24 }, (_, i) => {
        actor.sampleAt('Walk', i / 24);
        const foot = posedLowerVertices(actor.root).filter(
          (p) => Vector3.TransformCoordinates(p, facing).x > 0,
        );
        return centre(foot.map((p) => Vector3.TransformCoordinates(p, facing))).z;
      }),
    );
    expect(reach, name).toBeGreaterThan(0.4);
    for (const speed of [0.4, 0.66, 1, 1.3]) {
      expect(covers(speed), `${name} at ${speed}`).toBeGreaterThan(reach * 1.6);
      expect(covers(speed), `${name} at ${speed}`).toBeLessThan(reach * 2.6);
    }
    // The traveler's own pace is as it was drawn, and nobody hurrying takes slower strides.
    expect(covers(3.25), name).toBeCloseTo(2.7, 1);
    const rates = [0.5, 1, 1.35, 1.65, 2, 2.6, 3.25, 5].map((speed) => speed / covers(speed));
    for (let i = 1; i < rates.length; i++) expect(rates[i]!).toBeGreaterThan(rates[i - 1]!);
    actor.dispose();
  }
});

it('keeps walking and carrying at a pace set by actual movement', () => {
  for (const clip of ['Walk', 'Carry', 'MatCarry'] as const) {
    const actor = new Actor(library.instantiate('traveler', 'pace-' + clip));
    actor.setStrideSpeed(3.25);
    actor.sample(clip, 0.1);
    const first = actor.playback.frame;
    actor.sample(clip, 0.1);
    const full = actor.playback.frame - first;
    // At half the speed, more than half as many strides: they are shorter ones.
    actor.setStrideSpeed(1.625);
    actor.sample(clip, 0.1);
    const half = actor.playback.frame - first - full;
    expect(half).toBeGreaterThan(full / 2);
    expect(half).toBeLessThan(full);
    actor.setStrideSpeed(0);
    const stopped = actor.playback.frame;
    actor.sample(clip, 0.1);
    expect(actor.playback.frame).toBe(stopped);
    actor.dispose();
  }
});

/**
 * Greeted from behind, a neighbor went a tenth of the way round in his first frame, both feet
 * turning under him like a figure on a stand.
 */
it('comes round to someone behind without a jerk, one foot after the other', () => {
  for (const name of ['villager', 'hannah', 'simon', 'traveler'] as const) {
    const actor = new Actor(library.instantiate(name, 'round-' + name), true);
    const soles = () => {
      const into = Matrix.Invert(actor.root.computeWorldMatrix(true));
      const feet = posedLowerVertices(actor.root).map((p) => Vector3.TransformCoordinates(p, into));
      return [-1, 1].map((side) =>
        Math.min(...feet.filter((p) => p.x * side > 0.01).map((p) => p.y)),
      );
    };
    actor.sample('Idle', 0.5);
    const stood = soles();
    const from = actor.root.rotation.y;
    const lifted = [0, 0];
    let was = 0,
      took = 0;
    for (let i = 0; i < 90; i++) {
      const before = actor.root.rotation.y;
      // Behind him and a little to one side.
      actor.turnTo({ x: 0.4, z: 3 }, 1 / 60, 5);
      actor.sample('Idle', 1 / 60);
      const rate = Math.abs(actor.root.rotation.y - before) * 60;
      expect(rate - was, `${name}, frame ${i}`).toBeLessThan(0.6);
      if (rate > 0.01) took = (i + 1) / 60;
      was = rate;
      const up = soles().map((y, side) => y - stood[side]!);
      up.forEach((y, side) => (lifted[side] = Math.max(lifted[side]!, y)));
      expect(Math.min(...up), `${name} keeps a foot down, frame ${i}`).toBeLessThan(0.01);
    }
    expect(Math.abs(actor.root.rotation.y - from), name).toBeGreaterThan(2);
    expect(took, name).toBeGreaterThan(0.6);
    expect(took, name).toBeLessThan(1.4);
    for (const y of lifted) expect(y, name).toBeGreaterThan(0.02);
    // Come round, he stands on both as he did.
    soles().forEach((y, side) => expect(y, name).toBeCloseTo(stood[side]!, 2));
    actor.dispose();
  }
});

it('sounds a step as each foot lands, strolling, walking and running, moving or held still', () => {
  const { world, actor, dispose } = actionWorld();
  const legs = ['left', 'right'].map((side) => actor.model.socket('leg_' + side));
  const spread = () => {
    actor.root.computeWorldMatrix(true);
    const [left, right] = legs.map((leg) => {
      leg.computeWorldMatrix(true);
      return leg.getAbsolutePosition().z;
    });
    return Math.abs(left! - right!);
  };
  try {
    actor.cancelAction();
    let landed = 0;
    world.callbacks.stepped = () => landed++;
    const counted: number[] = [];
    for (const speed of [1.35, 3.25, 3.25 * RUN_SPEED]) {
      world.poseTraveler(false, 1, 0);
      const at: number[] = [];
      let widest = 0;
      landed = 0;
      for (let i = 0; i < 20 * 120; i++) {
        const before = landed;
        world.poseTraveler(true, 1 / 120, speed);
        const reach = spread();
        // The first steps blend out of standing.
        if (i > 120) widest = Math.max(widest, reach);
        if (i > 120 && landed > before) at.push(reach);
      }
      for (const reach of at) expect(reach / widest, `${speed} m/s`).toBeGreaterThan(0.95);
      counted.push(landed);
      // With motion held still the ground is still walked, and heard to be.
      world.reducedMotion = true;
      world.poseTraveler(false, 1, 0);
      landed = 0;
      for (let i = 0; i < 20 * 120; i++) world.poseTraveler(true, 1 / 120, speed);
      expect(landed).toBe(counted.at(-1));
      world.reducedMotion = false;
    }
    // Twice in a round of the walk, however fast that goes round.
    expect(counted).toEqual([40, 48, 82]);
    expect(actor.clipDuration('Walk')).toBeCloseTo(WALK_ROUND, 5);
    expect(actor.clipDuration('Carry')).toBeCloseTo(WALK_ROUND, 5);
  } finally {
    dispose();
  }
});

it('finishes practical gestures at their own pace while the traveler is stationary', () => {
  const actor = new Actor(library.instantiate('traveler', 'stationary-work'));
  actor.setStrideSpeed(0);
  actor.playOnce('Repair');
  actor.sample('Idle', 0.1);
  const start = actor.playback.frame;
  actor.sample('Idle', 0.1);
  expect(actor.playback.clip).toBe('Repair');
  expect(actor.playback.frame).toBeGreaterThan(start);
  actor.dispose();
});

function actionWorld() {
  vi.stubGlobal('document', { hidden: false });
  const actor = new Actor(library.instantiate('traveler', 'work-to-walk'), true);
  const player = new TransformNode('work-to-walk-root', scene);
  actor.root.parent = player;
  const camera = new ArcRotateCamera(
    'work-to-walk-camera',
    -Math.PI / 2,
    0.8,
    24,
    Vector3.Zero(),
    scene,
  );
  const world = Object.assign(Object.create(World.prototype), {
    state: newGame(),
    position: { x: 0, z: 0.3 },
    player,
    playerModel: actor.root,
    actorPlayer: actor,
    actors: new Map(),
    camera,
    keys: new Set<string>(),
    path: [],
    grid: new WalkGrid(),
    routeDots: [],
    marker: { setEnabled: vi.fn() },
    stage: { atmosphere: { footstep: vi.fn() } },
    showRoute: vi.fn(),
    callbacks: { interact: vi.fn() },
    paused: false,
    reducedMotion: false,
    time: 0,
    strideTime: 0,
    walkRamp: 0,
    destinations: [],
  });
  actor.playOnce('Repair');
  actor.sample('Idle', 0.1);
  const dispose = () => {
    actor.dispose();
    player.dispose();
    camera.dispose();
    vi.unstubAllGlobals();
  };
  return { world, actor, dispose };
}

function skinDelta(before: readonly Vector3[], after: readonly Vector3[]): number {
  expect(after.length).toBe(before.length);
  return Math.max(...before.map((point, i) => Vector3.Distance(point, after[i]!)));
}

it.each([0.3, 0.55])(
  'retains the displayed imported Repair pose when accepted work restarts at phase %s',
  (phase) => {
    const { world, actor, dispose } = actionWorld();
    try {
      const duration = actor.clipDuration('Repair');
      const remaining = duration * phase - actor.snapshotPose().oneShot!.time;
      expect(remaining).toBeGreaterThan(0.16);
      // Natural simulation steps finish the initial blend before the next accepted turn.
      for (let left = remaining; left > 0;) {
        const dt = Math.min(0.02, left);
        world.simulate(dt);
        left -= dt;
      }
      expect(actor.playback.action).toBe('Repair');
      expect(actor.playback.frame).toBeGreaterThan(0);
      const displayed = posedVertices(actor.root),
        nav = { ...world.position },
        player = world.player.position.clone(),
        saved = JSON.stringify(world.state),
        time = world.time,
        elapsed = actor.snapshotPose().elapsed;

      // Actual accepted-work ordering: play the gesture, then Work's refresh stops
      // navigation and asks for a zero-elapsed normal traveler presentation.
      world.performInteraction('Repair');
      world.stop();
      expect(actor.playback).toEqual({ clip: 'Repair', frame: 0, action: 'Repair' });
      expect(actor.snapshotPose().oneShot).toEqual({ name: 'Repair', time: 0 });
      expect(actor.snapshotPose().elapsed).toBe(elapsed);
      expect(skinDelta(displayed, posedVertices(actor.root))).toBeLessThan(0.000001);
      expect(world.position).toEqual(nav);
      expect(world.player.position.equals(player)).toBe(true);
      expect(world.time).toBe(time);
      expect(JSON.stringify(world.state)).toBe(saved);

      // A real pause retains this unfinished transition; resuming spends its normal
      // clock and eventually completes the new gesture rather than freezing it.
      world.setPaused(true);
      const paused = posedVertices(actor.root),
        pausedPose = actor.snapshotPose();
      world.simulate(0.1);
      expect(actor.snapshotPose()).toEqual(pausedPose);
      expect(skinDelta(paused, posedVertices(actor.root))).toBe(0);
      world.setPaused(false);
      world.simulate(0.04);
      expect(actor.snapshotPose().oneShot!.time).toBe(0.04);
      expect(skinDelta(paused, posedVertices(actor.root))).toBeGreaterThan(0.000001);
      for (let left = duration; left > 0;) {
        const dt = Math.min(0.02, left);
        world.simulate(dt);
        left -= dt;
      }
      expect(actor.performing).toBe(false);
      expect(actor.playback.clip).toBe('Idle');
      expect(world.position).toEqual(nav);
      expect(JSON.stringify(world.state)).toBe(saved);
    } finally {
      dispose();
    }
  },
);

it('keeps exact, nonblending and reduced finite restart controls on their existing poses', () => {
  const plain = new Actor(library.instantiate('traveler', 'restart-plain')),
    exact = new Actor(library.instantiate('traveler', 'restart-exact'), true),
    reference = new Actor(library.instantiate('traveler', 'restart-reference')),
    current = actionWorld();
  try {
    reference.sampleAt('Repair', 0);
    plain.playOnce('Repair');
    plain.sample('Idle', plain.clipDuration('Repair') * 0.4);
    plain.playOnce('Repair');
    plain.sample('Idle', 0);
    expect(skinDelta(posedVertices(plain.root), posedVertices(reference.root))).toBe(0);

    // This current clip is exact, without an active finite clock to restart.
    exact.sampleAt('Repair', 0.4);
    exact.playOnce('Repair');
    exact.sample('Idle', 0);
    expect(skinDelta(posedVertices(exact.root), posedVertices(reference.root))).toBe(0);

    current.world.simulate(0.3);
    current.world.reducedMotion = true;
    current.world.performInteraction('Repair');
    const reduced = posedVertices(current.actor.root),
      reducedPose = current.actor.snapshotPose();
    expect(current.actor.playback).toEqual({ clip: 'Idle', frame: 0, action: '' });
    current.world.simulate(0.2);
    expect(current.actor.snapshotPose()).toEqual(reducedPose);
    expect(skinDelta(reduced, posedVertices(current.actor.root))).toBe(0);
  } finally {
    plain.dispose();
    exact.dispose();
    reference.dispose();
    current.dispose();
  }
});

it.each(['keyboard', 'route', 'carrying'] as const)(
  'resumes the actual locomotion clip after %s movement interrupts a practical gesture',
  (mode) => {
    const { world, actor, dispose } = actionWorld();
    try {
      if (mode === 'route') world.path = [{ x: 0, z: 2 }];
      else world.keys.add('w');
      if (mode === 'carrying') world.state.campaign.carrying = 'cart-handle';
      const position = { ...world.position };
      world.simulate(0.1);
      expect(world.position).not.toEqual(position);
      expect(actor.performing).toBe(false);
      expect(actor.playback.action).toBe('');
      expect(actor.playback.clip).toBe(mode === 'carrying' ? 'Carry' : 'Walk');
      expect(actor.playback.frame).toBeGreaterThan(0);
    } finally {
      dispose();
    }
  },
);

it.each(['stationary', 'blocked', 'paused', 'seated'] as const)(
  'keeps the practical gesture intact while %s',
  (mode) => {
    const { world, actor, dispose } = actionWorld();
    try {
      if (mode !== 'stationary') world.keys.add('w');
      if (mode === 'blocked') world.grid = new WalkGrid([], (point) => point.z <= 0);
      if (mode === 'paused') world.paused = true;
      if (mode === 'seated') {
        world.seatedAction = benchMotion(world.position, { x: 0.3, z: 0.5 }, 0);
        world.seatedAction.time =
          world.seatedAction.length / BENCH_WALK_SPEED + BENCH_TURN_TIME + 0.3;
        actor.playOnce('SitDown');
      }
      const position = { ...world.position };
      const frame = actor.playback.frame;
      world.simulate(0.1);
      expect(world.position).toEqual(position);
      expect(actor.performing).toBe(true);
      expect(actor.playback.action).toBe(mode === 'seated' ? 'SitDown' : 'Repair');
      if (mode === 'paused') expect(actor.playback.frame).toBe(frame);
      else expect(actor.playback.frame).toBeGreaterThan(frame);
    } finally {
      dispose();
    }
  },
);

it('is heard to walk round to a bench, sit as the seat is reached, and walk back', () => {
  const { world, actor, dispose } = actionWorld();
  try {
    const heard: string[] = [];
    world.callbacks.stepped = () => heard.push(actor.playback.clip);
    world.callbacks.seated = () => heard.push('seated');
    world.destinations = [{ id: 'bench', x: 0.3, z: 3 }];
    expect(world.performInteraction('Repair')).toBe(false);
    expect(world.performInteraction('SitDown', 'bench')).toBe(true);
    const { length } = world.seatedAction;
    for (let i = 0; i < 60 * 20 && world.seatedAction; i++) world.simulate(1 / 60);
    expect(world.seatedAction).toBeUndefined();
    const steps = footfalls(length / BENCH_WALK_SPEED);
    expect(steps).toBeGreaterThan(1);
    const walk = Array<string>(steps).fill('Walk');
    expect(heard).toEqual([...walk, 'seated', ...walk]);
  } finally {
    dispose();
  }
});

/** Keep the same physical nose vertices as the traveler turns and the imported skin moves. */
function trackFaceDirection(actor: Actor): () => Vector3 {
  actor.sampleAt('Idle', 0);
  const head = posedVertices(actor.root, 'head');
  const front = Math.min(...head.map((p) => p.z));
  const noseIndices = head.flatMap((p, i) => (p.z <= front + 0.003 ? [i] : []));
  const joint = actor.model.socket('head');
  expect(noseIndices.length).toBeGreaterThan(0);
  return () => {
    const points = posedVertices(actor.root, 'head');
    const nose = noseIndices
      .reduce((sum, i) => sum.addInPlace(points[i]!), Vector3.Zero())
      .scale(1 / noseIndices.length);
    const forward = nose.subtract(joint.getAbsolutePosition());
    forward.y = 0;
    return forward.normalize();
  };
}

function startBenchCheck(world: ReturnType<typeof actionWorld>['world']) {
  world.position = { x: 3, z: 5.4 };
  world.player.position.set(3, 0, 5.4);
  world.destinations = [{ id: 'landing-bench', x: 3, z: 7 }];
  world.performInteraction('SitDown', 'landing-bench');
  return world.seatedAction!;
}

it.each(['approach', 'retreat'] as const)('faces the actual cosmetic bench %s route', (phase) => {
  const { world, actor, dispose } = actionWorld();
  try {
    const faceDirection = trackFaceDirection(actor);
    const seat = startBenchCheck(world);
    const navigationPosition = { ...world.position };
    seat.time =
      phase === 'approach'
        ? 0.2
        : seat.length / BENCH_WALK_SPEED + BENCH_TURN_TIME + actor.clipDuration('SitDown') + 0.05;
    world.simulate(0.05);
    actor.root.computeWorldMatrix(true);
    const before = actor.root.getAbsolutePosition().clone();
    world.simulate(0.1);
    actor.root.computeWorldMatrix(true);
    const movement = actor.root.getAbsolutePosition().subtract(before);
    movement.y = 0;
    movement.normalize();
    expect(movement.lengthSquared()).toBeGreaterThan(0);
    expect(Vector3.Dot(faceDirection(), movement)).toBeGreaterThan(0.99);
    expect(actor.playback.clip).toBe('Walk');
    expect(world.position).toEqual(navigationPosition);
  } finally {
    dispose();
  }
});

it('settles backward facing outward while preserving the authored navigation root', () => {
  const { world, actor, dispose } = actionWorld();
  try {
    const faceDirection = trackFaceDirection(actor);
    const seat = startBenchCheck(world);
    const navigationPosition = { ...world.position };
    seat.time =
      seat.length / BENCH_WALK_SPEED + BENCH_TURN_TIME + actor.clipDuration('SitDown') * 0.5;
    world.simulate(0);
    expect(Vector3.Dot(faceDirection(), new Vector3(0, 0, 1))).toBeGreaterThan(0.99);
    expect(actor.root.position.x).toBeCloseTo(-0.45);
    expect(actor.root.position.z).toBeCloseTo(1.6);
    expect(actor.root.position.y).toBe(0);
    expect(actor.root.rotation.y).toBe(Math.PI);
    expect(actor.playback.action).toBe('SitDown');
    expect(world.position).toEqual(navigationPosition);
    expect(world.player.position.asArray()).toEqual([3, 0, 5.4]);
  } finally {
    dispose();
  }
});

it('freezes and resumes the whole bench check when paused, then restores the navigation pose', () => {
  const { world, actor, dispose } = actionWorld();
  try {
    const seat = startBenchCheck(world);
    seat.time = seat.length / BENCH_WALK_SPEED + BENCH_TURN_TIME + 0.6;
    world.simulate(0);
    const before = actor.root.position.clone(),
      frame = actor.playback.frame,
      time = seat.time;
    world.setPaused(true);
    world.simulate(0.1);
    expect(world.seatedAction).toBe(seat);
    expect(seat.time).toBe(time);
    expect(actor.playback.frame).toBe(frame);
    expect(actor.root.position.equals(before)).toBe(true);
    world.setPaused(false);
    world.simulate(0.1);
    expect(seat.time).toBeCloseTo(time + 0.1);
    world.simulate(10);
    expect(world.seatedAction).toBeUndefined();
    expect(actor.root.position.x).toBe(0);
    expect(actor.root.position.z).toBe(0);
    expect(actor.performing).toBe(false);
    expect(world.position).toEqual({ x: 3, z: 5.4 });
  } finally {
    dispose();
  }
});

it.each(['cancel', 'reduced-motion', 'reset'] as const)(
  'clears bench offsets and finite action on %s',
  (mode) => {
    const { world, actor, dispose } = actionWorld();
    try {
      const seat = startBenchCheck(world);
      seat.time = seat.length / BENCH_WALK_SPEED + BENCH_TURN_TIME + 0.6;
      world.simulate(0);
      if (mode === 'cancel') world.stop();
      else if (mode === 'reduced-motion') {
        world.reducedMotion = true;
        world.simulate(0);
      } else world.setPosition({ x: 2, z: 5 });
      expect(world.seatedAction).toBeUndefined();
      expect(actor.root.position.x).toBe(0);
      expect(actor.root.position.z).toBe(0);
      expect(actor.root.rotation.z).toBe(0);
      expect(actor.performing).toBe(false);
      expect(actor.playback.clip).toBe('Idle');
    } finally {
      dispose();
    }
  },
);

// Measured on the exported files: the walk has a visible vertical bob, and the idle has a small,
// continuous breath that never lifts the feet. Each actor is checked separately, so a rebuilt
// character whose clips collapse to a still pose (or an exaggerated bounce) fails by name.
it.each(ACTOR_ASSETS)('%s walks with a bob and breathes at rest', (id) => {
  const actor = new Actor(library.instantiate(id, 'motion-' + id), true);
  actor.face({ x: 0, z: 5 });
  const walk = trace(actor, 'Walk');
  const idle = trace(actor, 'Idle');
  const walkBob = range(walk.map((s) => s.head.y));
  const idleHead = Math.max(...idle.map((s) => Vector3.Distance(s.head, idle[0]!.head)));
  expect(walkBob, 'walk bob').toBeGreaterThan(0.015);
  expect(walkBob, 'walk bob').toBeLessThan(0.08);
  expect(idleHead, 'idle breath').toBeGreaterThan(0.002);
  expect(idleHead, 'idle breath').toBeLessThan(0.03);
  expect(walkBob).toBeGreaterThan(range(idle.map((s) => s.head.y)) * 2);
  // Idle keeps both feet planted within a few millimetres.
  expect(range(idle.map((s) => s.floor)), 'planted feet').toBeLessThan(0.01);
  actor.root.dispose();
});

/**
 * The body and head bones point up and the limbs down, so one sign turns them opposite ways.
 * Written as though they matched, the bow arched backward with the face to the sky, the greeting
 * leaned away, and stooping to pick something up leaned back as the hands reached forward. Bent
 * at the waist, a skirt carried with the torso also swung its hem out behind and bared the legs.
 */
it('bows, greets and stoops toward what is in front, the skirt hanging from the waist', () => {
  const actor = new Actor(library.instantiate('traveler', 'lean'));
  const at = (clip: ActorClip, phase: number, joint: string) => {
    actor.sampleAt(clip, phase);
    return centre(posedVertices(actor.root, joint));
  };
  // The traveler's front, as the hands reach toward something to pick up.
  const hand = at('PickUp', 0.5, 'forearm_right').subtract(at('PickUp', 0, 'forearm_right'));
  const front = new Vector3(hand.x, 0, hand.z).normalize();
  // Measured from standing upright, as the bow begins; some clips hold their lean throughout.
  const lean = (clip: ActorClip, phase: number, joint = 'head') =>
    Vector3.Dot(at(clip, phase, joint).subtract(at('Bow', 0, joint)), front);
  expect(lean('Bow', 0.5)).toBeGreaterThan(0.3);
  expect(lean('Greet', 0.35)).toBeGreaterThan(0.05);
  for (const clip of ['PickUp', 'PutDown', 'Repair'] as const)
    expect(lean(clip, 0.5), clip).toBeGreaterThan(0.15);
  for (const clip of ['Use', 'Kneel', 'Listen'] as const)
    expect(lean(clip, 0.5), clip).toBeGreaterThan(0.02);
  // A walker leans a touch into the stride, never back from it.
  for (const phase of [0, 0.25, 0.5, 0.75]) expect(lean('Walk', phase)).toBeGreaterThan(0.01);
  // A thinking head drops its chin to the hand; a cheering one lifts to look up.
  expect(lean('Think', 0.5)).toBeGreaterThan(0.005);
  expect(lean('Cheer', 0.4)).toBeLessThan(-0.005);
  // Through the deepest of the bow the hem stays about where it hung.
  expect(Math.abs(lean('Bow', 0.5, 'seat_hem'))).toBeLessThan(0.08);
  // And as a hauler leans back on a rope, it hangs over the sandals rather than lifting off them.
  expect(Math.abs(lean('Haul', 0.25, 'seat_hem'))).toBeLessThan(0.04);
  actor.dispose();
});

/**
 * Everyone seated or kneeling was as still as the bench: the company at the courtyard table, those
 * resting by the road, and all four in the boats through scene after scene.
 */
it('has those who sit and kneel breathe and look about, and never drift from the pose', () => {
  for (const [name, clip] of [
    ['villager', 'BenchSit'],
    ['jesus', 'Sit'],
    ['simon', 'Kneel'],
  ] as const) {
    const actor = new Actor(library.instantiate(name, 'breathing-' + clip), true);
    actor.setClip(clip);
    actor.settle();
    const at = (joint: 'head' | 'foot') =>
      centre(joint === 'head' ? posedVertices(actor.root, 'head') : posedLowerVertices(actor.root));
    actor.sample(clip, 0, true);
    const drawn = at('head'),
      feet = at('foot');
    let furthest = 0,
      last = drawn;
    for (let i = 0; i < 60 * 30; i++) {
      actor.sample(clip, 1 / 60);
      const now = at('head');
      furthest = Math.max(furthest, Vector3.Distance(now, drawn));
      expect(Vector3.Distance(now, last)).toBeLessThan(0.002);
      expect(Vector3.Distance(at('foot'), feet)).toBeLessThan(0.01);
      last = now;
    }
    expect(furthest, clip).toBeGreaterThan(0.004);
    expect(furthest, clip).toBeLessThan(0.03);
    // With motion reduced they hold the pose itself.
    actor.sample(clip, 0.5, true);
    expect(Vector3.Distance(at('head'), drawn)).toBeLessThan(1e-6);
    // Nobody is seen to breathe on his bier.
    actor.setClip('Recline');
    actor.settle();
    actor.sample('Recline', 0.4);
    const lies = at('head');
    actor.sample('Recline', 0.4);
    expect(Vector3.Distance(at('head'), lies)).toBeLessThan(1e-6);
    actor.dispose();
  }
}, 60_000);
