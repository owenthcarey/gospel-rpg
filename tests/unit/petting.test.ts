import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CREATURE_TOUCH } from '../../src/content/wildlife';
import { WalkGrid } from '../../src/game/pathfinding';
import { newGame, type Point } from '../../src/game/types';
import { World } from '../../src/scene/world';

/**
 * The traveler walking over to an animal, with the scene's own `pet`, `simulate`, `stop`
 * and `emote` and stand-ins for everything they draw.
 */
function traveler(
  position: Point,
  animals: Record<string, Point>,
  walls: ConstructorParameters<typeof WalkGrid>[0] = [],
) {
  const log: string[] = [];
  let gesture: string | undefined;
  const actorPlayer = {
    get performing() {
      return Boolean(gesture);
    },
    playOnce(name: string) {
      gesture = name;
      log.push('gesture ' + name);
    },
    cancelAction() {
      if (gesture) log.push('cancelled ' + gesture);
      gesture = undefined;
    },
    sampleAt() {},
  };
  const world: World = Object.assign(Object.create(World.prototype), {
    state: { ...newGame(), region: 'capernaum-lanes' },
    position,
    player: { position: new Vector3() },
    actorPlayer,
    actors: new Map(),
    camera: { alpha: 0, target: new Vector3() },
    cameraTarget: () => new Vector3(),
    keys: new Set<string>(),
    path: [],
    grid: new WalkGrid(walls),
    routeDots: [],
    marker: { setEnabled() {}, position: new Vector3() },
    showRoute() {},
    setRun() {},
    callbacks: { interact() {}, notice: (text: string) => log.push('notice ' + text) },
    wildlife: {
      at: (id: string) => animals[id],
      kind: () => 'goat',
      reach: () => 1.6,
      hold: (id: string, seconds: number) => log.push(`hold ${id} ${seconds}`),
      speak: (id: string) => log.push('speak ' + id),
      startle() {},
      tick() {},
    },
    paused: false,
    reducedMotion: false,
    time: 0,
    strideTime: 0,
    walkRamp: 0,
    destinations: [],
  });
  const walk = (frames = 2000) => {
    const steps = world as unknown as { path: Point[]; simulate: (dt: number) => void };
    for (let i = 0; i < frames && steps.path.length; i++) steps.simulate(1 / 60);
    // A few frames standing there afterward.
    for (let i = 0; i < 5; i++) steps.simulate(1 / 60);
  };
  return { world, log, walk, gesture: () => gesture };
}

describe('walking over to pet an animal', () => {
  beforeEach(() => vi.stubGlobal('document', { hidden: false }));
  afterEach(() => vi.unstubAllGlobals());

  it('stoops to it on arriving, and the stoop is not cancelled as the walk ends', () => {
    const { world, log, walk, gesture } = traveler({ x: 0, z: 0 }, { goat: { x: 5, z: 0 } });
    expect(world.pet('goat')).toBe(true);
    // The animal is asked to wait while the traveler comes.
    expect(log).toEqual(['hold goat 40']);
    walk();
    expect(log).toEqual([
      'hold goat 40',
      'hold goat 5',
      'speak goat',
      'gesture PickUp',
      'notice ' + CREATURE_TOUCH.goat!.text,
    ]);
    expect(gesture()).toBe('PickUp');
  });

  it('does the same at once for an animal already within reach', () => {
    const { world, log, walk, gesture } = traveler({ x: 4, z: 0 }, { goat: { x: 5, z: 0 } });
    expect(world.pet('goat')).toBe(true);
    walk();
    expect(log).toEqual([
      'hold goat 5',
      'speak goat',
      'gesture PickUp',
      'notice ' + CREATURE_TOUCH.goat!.text,
    ]);
    expect(gesture()).toBe('PickUp');
  });

  it('lets the first animal go when the traveler turns to another or stops', () => {
    const animals = { first: { x: 6, z: 0 }, second: { x: 0, z: 6 } };
    const { world, log, walk } = traveler({ x: 0, z: 0 }, animals);
    world.pet('first');
    world.pet('second');
    // The first is released (a one-second hold) before the second is asked to wait.
    expect(log).toEqual(['hold first 40', 'hold first 1', 'hold second 40']);
    world.stop();
    expect(log.at(-1)).toBe('hold second 1');
    // Nothing is petted afterward: the walk was called off.
    walk();
    expect(log.some((line) => line.startsWith('gesture'))).toBe(false);
    // Stopping again with nothing pending releases nothing.
    const lines = log.length;
    world.stop();
    expect(log).toHaveLength(lines);
  });

  it('still pets the first when a second, clicked on the way, cannot be reached', () => {
    // The second stands walled in on every side.
    const animals = { first: { x: 6, z: 0 }, second: { x: 10, z: 10 } };
    const { world, log, walk, gesture } = traveler({ x: 0, z: 0 }, animals, [
      { x: 10, z: 10, width: 6, depth: 6 },
    ]);
    expect(world.pet('first')).toBe(true);
    expect(world.pet('second')).toBe(false);
    // The first was not let go for nothing: the walk to it goes on and ends in a pat.
    expect(log).toEqual(['hold first 40', 'notice There is no clear path to it.']);
    walk();
    expect(log.slice(2)).toEqual([
      'hold first 5',
      'speak first',
      'gesture PickUp',
      'notice ' + CREATURE_TOUCH.goat!.text,
    ]);
    expect(gesture()).toBe('PickUp');
  });
});
