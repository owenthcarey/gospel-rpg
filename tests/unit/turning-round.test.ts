import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { angleDelta } from '../../src/game/presence';
import { WalkGrid } from '../../src/game/pathfinding';
import { newGame } from '../../src/game/types';
import { Actor } from '../../src/scene/actors/actor';
import { World } from '../../src/scene/world';

let engine: NullEngine, scene: Scene;
beforeAll(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
});
afterAll(() => {
  scene.dispose();
  engine.dispose();
});

/** The scene's own turning, `navigate`, `stop` and `simulate`, with stand-ins for the rest. */
interface Turning {
  simulate(dt: number): void;
  navigate(id: string): void;
  setConversation(id?: string): void;
  paused: boolean;
  reducedMotion: boolean;
}
function standing(heading = 0) {
  const interact = vi.fn();
  const playerModel = new TransformNode('traveler', scene);
  playerModel.rotation.y = heading;
  const actorPlayer = { root: playerModel, performing: false, playback: { clip: 'Idle' } };
  const world = Object.assign(Object.create(World.prototype), {
    state: { ...newGame(), region: 'capernaum-lanes' },
    position: { x: 0, z: 0 },
    player: { position: new Vector3(), rotation: new Vector3() },
    playerModel,
    actorPlayer,
    actors: new Map(),
    camera: new ArcRotateCamera('turning', 0, 0.8, 20, Vector3.Zero(), scene),
    cameraTarget: () => new Vector3(),
    fitCamera() {},
    poseTraveler() {},
    showRoute() {},
    setRun() {},
    keys: new Set<string>(),
    path: [],
    grid: new WalkGrid([]),
    routeDots: [],
    marker: { setEnabled() {}, position: new Vector3() },
    callbacks: { interact, notice() {} },
    paused: false,
    reducedMotion: false,
    time: 0,
    walkRamp: 0,
    destinations: [{ id: 'behind', name: 'Behind', kind: 'place', x: 0, z: 1.5 }],
  }) as Turning & Record<string, unknown>;
  return { world, playerModel, interact };
}
/** Someone standing about, with no body to pose. */
const person = (root: TransformNode) =>
  new Actor({
    root,
    animations: [new AnimationGroup('Idle', scene)],
    socket: () => root,
  } as unknown as ConstructorParameters<typeof Actor>[0]);
/** Every heading over a second and a half, and the greatest turn made in one frame. */
function watch(world: Turning, root: TransformNode) {
  const seen = [root.rotation.y];
  for (let i = 0; i < 90; i++) {
    world.simulate(1 / 60);
    seen.push(root.rotation.y);
  }
  const most = Math.max(...seen.slice(1).map((now, i) => Math.abs(angleDelta(seen[i]!, now))));
  return { seen, most };
}

describe('turning round on the spot', () => {
  beforeEach(() => vi.stubGlobal('document', { hidden: false }));
  afterEach(() => vi.unstubAllGlobals());

  it('brings the traveler round to what stands behind them over several frames', () => {
    const { world, playerModel, interact } = standing();
    // The world is held by whatever the visit opens; the turn goes on behind it.
    interact.mockImplementation(() => (world.paused = true));
    world.navigate('behind');
    expect(interact).toHaveBeenCalledWith('behind');
    const { seen, most } = watch(world, playerModel);
    expect(Math.abs(angleDelta(seen[0]!, 0))).toBeLessThan(0.01);
    expect(most).toBeLessThan(0.7);
    expect(angleDelta(seen.at(-1)!, Math.PI)).toBe(0);
  });
  it('turns them at once under Reduce motion', () => {
    const { world, playerModel } = standing();
    world.reducedMotion = true;
    world.navigate('behind');
    expect(angleDelta(playerModel.rotation.y, Math.PI)).toBe(0);
  });
  it('lets someone spoken to turn back as they stood, and lets anything else turn them first', () => {
    const { world } = standing();
    const root = new TransformNode('miriam', scene);
    const partner = person(root);
    const close = () => {
      root.rotation.y = 2.4;
      world.conversationView = {
        active: true,
        partner,
        clear() {
          root.rotation.y = 0.2;
        },
      };
      world.setConversation(undefined);
      world.conversationView = undefined;
    };
    close();
    const { seen, most } = watch(world, root);
    expect(seen[0]).toBe(2.4);
    expect(most).toBeLessThan(0.11);
    // Setting off gently into it, rather than fastest in the first frame.
    expect(Math.abs(seen[1]! - seen[0]!)).toBeLessThan(0.02);
    expect(seen.at(-1)).toBe(0.2);
    // Set to work before they are back, they face their work and stay facing it.
    close();
    world.simulate(1 / 60);
    root.rotation.y = -1;
    world.simulate(1 / 60);
    world.simulate(1 / 60);
    expect(root.rotation.y).toBe(-1);
  });
  // People can be walked through: a talk begun in someone's very spot drew the two as one figure.
  it('steps out of someone they walked into before anything is said', () => {
    const { world, interact } = standing();
    const at = () => world.position as { x: number; z: number };
    const simon = { id: 'simon', name: 'Simon', kind: 'person', x: 0, z: 0 };
    world.destinations = [simon];
    world.navigate('simon');
    expect(interact).not.toHaveBeenCalled();
    for (let i = 0; i < 90 && !interact.mock.calls.length; i++) world.simulate(1 / 60);
    expect(interact).toHaveBeenCalledExactlyOnceWith('simon');
    expect(Math.hypot(at().x, at().z)).toBeCloseTo(1, 1);
    // Beside them now, asked again, they stay where they are.
    const stood = { ...at() };
    world.navigate('simon');
    expect(interact).toHaveBeenCalledTimes(2);
    expect(at()).toEqual(stood);
    // A place, not a person, is used from where the traveler stands.
    world.destinations = [{ ...simon, id: 'well', kind: 'place', ...stood }];
    world.navigate('well');
    expect(interact).toHaveBeenLastCalledWith('well');
    expect(at()).toEqual(stood);
  });
  it('steps out of a donkey before reaching out to it', () => {
    const { world } = standing();
    const pet = world as unknown as { pet(id: string): boolean; finishPet(id: string): void };
    const petted = vi.spyOn(pet, 'finishPet').mockImplementation(() => {});
    const donkey = { x: 0.2, z: 0 };
    world.wildlife = { at: () => donkey, reach: () => 1.74, hold() {}, tick() {} };
    expect(pet.pet('donkey')).toBe(true);
    expect(petted).not.toHaveBeenCalled();
    for (let i = 0; i < 90 && !petted.mock.calls.length; i++) world.simulate(1 / 60);
    expect(petted).toHaveBeenCalledExactlyOnceWith('donkey');
    const at = world.position as { x: number; z: number };
    expect(Math.hypot(at.x - donkey.x, at.z)).toBeGreaterThan(0.9);
  });
  it('remembers how someone stood though they are spoken to again before they are back', () => {
    const { world, playerModel } = standing();
    const root = new TransformNode('simon', scene);
    root.position.z = 1.5;
    const actor = Object.assign(person(root), { lookAt() {}, tick() {} });
    (world.actors as Map<string, unknown>).set('simon', actor);
    root.rotation.y = 2.4;
    const select = vi.fn();
    world.conversationView = {
      active: true,
      partner: actor,
      clear: () => (root.rotation.y = 0.2),
      select,
      setPaused() {},
    };
    world.setConversation(undefined);
    world.conversationView = Object.assign({}, world.conversationView, { active: false });
    world.simulate(1 / 60);
    expect(root.rotation.y).toBeGreaterThan(2);
    world.setConversation('simon');
    expect(select.mock.lastCall!.slice(0, 3)).toEqual(['simon', actor, world.actorPlayer]);
    expect(select.mock.lastCall![4]).toEqual({ facing: undefined, stood: 0.2 });
    // And the traveler, still coming round as it opens, is left facing them.
    world.destinations = [{ id: 'simon', name: 'Simon', kind: 'person', x: 0, z: 1.5 }];
    world.navigate('simon');
    expect(playerModel.rotation.y).toBe(0);
    world.setConversation('simon');
    expect(angleDelta(select.mock.lastCall![4].facing, Math.PI)).toBe(0);
  });
});
