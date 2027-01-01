import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { BYSTANDER_GREETINGS, CHATTER, greets, ownGreeting } from '../../src/content/chatter';
import { TRAVELER_EXAMINE } from '../../src/content/scenery-examine';
import { WalkGrid } from '../../src/game/pathfinding';
import { newGame, type Point } from '../../src/game/types';
import { World } from '../../src/scene/world';

/** A villager model's mesh as the scene has it: where it was put, and where it stands now. */
const neighbor = (placement: string, at: Point, extra: Record<string, unknown> = {}) =>
  ({
    metadata: { assetId: 'villager', placement, ...extra },
    isEnabled: () => true,
    getBoundingInfo: () => ({
      boundingBox: {
        centerWorld: new Vector3(at.x, 0.9, at.z),
        maximumWorld: new Vector3(at.x + 0.3, 1.8, at.z + 0.3),
      },
    }),
  }) as unknown as AbstractMesh;

/**
 * The traveler walking over to a neighbor, with the scene's own `talkTo`, `simulate`, `stop`
 * and `emote` and stand-ins for everything they draw.
 */
function traveler(position: Point, walls: ConstructorParameters<typeof WalkGrid>[0] = []) {
  const log: string[] = [];
  let gesture: string | undefined;
  const world: World = Object.assign(Object.create(World.prototype), {
    state: { ...newGame(), region: 'capernaum-lanes' },
    position,
    player: { position: new Vector3(), rotation: new Vector3() },
    actorPlayer: {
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
    },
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
    paused: false,
    reducedMotion: false,
    time: 0,
    strideTime: 0,
    walkRamp: 0,
    destinations: [],
    greetings: 0,
    greeted: new Set<string>(),
  });
  const walk = (frames = 2000) => {
    const steps = world as unknown as { path: Point[]; simulate: (dt: number) => void };
    for (let i = 0; i < frames && steps.path.length; i++) steps.simulate(1 / 60);
    for (let i = 0; i < 5; i++) steps.simulate(1 / 60);
  };
  const reply = () => (world as unknown as { reply?: { text: string; mesh: AbstractMesh } }).reply;
  return { world, log, walk, reply, at: () => (world as unknown as { position: Point }).position };
}

describe('Talk-to with an unnamed neighbor', () => {
  beforeEach(() => vi.stubGlobal('document', { hidden: false }));
  afterEach(() => vi.unstubAllGlobals());

  it('walks over, waves, and is answered over their head and in the chatbox', () => {
    const { world, log, walk, reply, at } = traveler({ x: 0, z: 0 });
    const them = neighbor('street-neighbor-1', { x: 6, z: 0 });
    expect(world.talkTo(them)).toBe(true);
    // Nothing is said until the traveler is there.
    expect(log).toEqual([]);
    walk();
    const [first, second] = BYSTANDER_GREETINGS.villager;
    expect(log).toEqual(['gesture Greet', 'notice Villager: ' + first]);
    expect(reply()).toMatchObject({ text: first, mesh: them });
    // Near enough to speak to, and not on top of them.
    const gap = Math.hypot(at().x - 6, at().z);
    expect(gap).toBeLessThan(2.2);
    expect(gap).toBeGreaterThan(0.6);
    // Greeted again from where the traveler stands, they have something else to say.
    expect(world.talkTo(them)).toBe(true);
    expect(log.slice(2)).toEqual(['gesture Greet', 'notice Villager: ' + second]);
    expect(reply()!.text).toBe(second);
  });

  it('meets a neighbor walking toward the traveler, and does not run on past them', () => {
    const { world, log, at } = traveler({ x: 0, z: 0 });
    const spot = { x: 12, z: 0 };
    const them = neighbor('street-neighbor-1', spot);
    const centre = them.getBoundingInfo().boundingBox.centerWorld;
    Object.assign(them, {
      getBoundingInfo: () => ({ boundingBox: { centerWorld: centre, maximumWorld: centre } }),
    });
    expect(world.talkTo(them)).toBe(true);
    let furthest = 0;
    const steps = world as unknown as { path: Point[]; simulate: (dt: number) => void };
    for (let i = 0; i < 600 && steps.path.length; i++) {
      centre.x -= 1.35 / 60;
      steps.simulate(1 / 60);
      furthest = Math.max(furthest, at().x);
    }
    expect(furthest).toBeLessThan(centre.x);
    expect(centre.x - at().x).toBeGreaterThan(1);
    expect(log.at(-1)).toBe('notice Villager: ' + BYSTANDER_GREETINGS.villager[0]);
  });

  it('gives a traveler resting by the road a traveler’s word', () => {
    const { world, log, walk } = traveler({ x: 0, z: 0 });
    const them = neighbor('galilee-resting-traveler-0', { x: 3, z: 3 });
    expect(world.talkTo(them)).toBe(true);
    walk();
    // Under the name Examine gives them, which is not the player's own. Their first word is
    // of the resting place they sit in; after it, a traveler's greetings in turn.
    expect(TRAVELER_EXAMINE.name).toBe('Wayfarer');
    expect(log.at(-1)).toBe('notice Wayfarer: A kind place to rest, this.');
    expect(world.talkTo(them)).toBe(true);
    expect(log.at(-1)).toBe('notice Wayfarer: ' + BYSTANDER_GREETINGS.traveler[0]);
  });

  it('keeps a word of the bench until the neighbor on the way to it is there', () => {
    const { world, log, walk } = traveler({ x: 0, z: 0 });
    let there = false;
    const answers = vi.fn();
    Object.assign(world, {
      life: {
        tick() {},
        coming: (name: string) => (there || !name.startsWith('life-') ? undefined : { answers }),
      },
    });
    const them = neighbor('life-resting-neighbor', { x: 3, z: 0 });
    world.talkTo(them);
    walk();
    // Stopped on the path, they have only a neighbor's greeting to give.
    expect(answers).toHaveBeenCalledOnce();
    expect(log.at(-1)).toBe('notice Villager: ' + BYSTANDER_GREETINGS.villager[0]);
    there = true;
    world.talkTo(them);
    expect(answers).toHaveBeenCalledOnce();
    expect(log.at(-1)).toBe('notice Villager: A good bench, this. It holds.');
  });

  it('has each neighbor at a place or a task say a word of it first, once', () => {
    const { world, log, walk } = traveler({ x: 0, z: 0 });
    const bench = neighbor('life-resting-neighbor', { x: 3, z: 0 });
    const table = neighbor('life-table-neighbor-1', { x: 0, z: 3 });
    const said = () => log.filter((line) => line.startsWith('notice ')).map((l) => l.slice(7));
    const greet = (mesh: AbstractMesh) => {
      expect(world.talkTo(mesh)).toBe(true);
      walk();
    };
    greet(bench);
    greet(table);
    greet(bench);
    greet(table);
    const [first, second] = BYSTANDER_GREETINGS.villager;
    expect(said()).toEqual([
      'Villager: A good bench, this. It holds.',
      'Villager: Good bread, this.',
      // Their own word is said; from here they share the common greetings, taken in turn.
      'Villager: ' + first,
      'Villager: ' + second,
    ]);
    // Each answer is a new one to show, though the same neighbor gives it.
    expect(new Set([bench, table]).size).toBe(2);
  });

  it('never sends the traveler to the bakehouse from inside it', () => {
    const { world, log, walk } = traveler({ x: 0, z: 0 });
    (world as unknown as { state: { region: string } }).state.region = 'bakehouse';
    const them = neighbor('life-table-neighbor-0', { x: 3, z: 0 });
    for (let i = 0; i < 9; i++) {
      expect(world.talkTo(them)).toBe(true);
      walk();
    }
    const said = log.filter((line) => line.startsWith('notice '));
    expect(said).toHaveLength(9);
    for (const line of said) expect(line).not.toMatch(/at the bakehouse|goats/);
  });

  it('gives no words to the crowd of a Gospel account, a named person or an animal', () => {
    const { world, log, walk, reply } = traveler({ x: 0, z: 0 });
    for (const mesh of [
      neighbor('shore-listener-1', { x: 3, z: 0 }),
      neighbor('neighbor-0', { x: 3, z: 0 }),
      neighbor('doorway-listener-2', { x: 3, z: 0 }),
      neighbor('other-boat-rower-0', { x: 3, z: 0 }),
      neighbor('ruth', { x: 3, z: 0 }, { interactionId: 'ruth' }),
      neighbor('street-neighbor-0', { x: 3, z: 0 }, { assetId: 'goat' }),
    ]) {
      expect(world.talkTo(mesh), mesh.metadata.placement).toBe(false);
      walk();
    }
    expect(log).toEqual([]);
    expect(reply()).toBeUndefined();
  });

  it('says nothing when the traveler walks somewhere else instead, or has no way over', () => {
    const { world, log, walk, reply } = traveler({ x: 0, z: 0 }, [
      { x: 10, z: 10, width: 6, depth: 6 },
    ]);
    expect(world.talkTo(neighbor('street-neighbor-1', { x: 6, z: 0 }))).toBe(true);
    expect(world.walkTo({ x: 0, z: 5 })).toBe(true);
    walk();
    expect(log).toEqual([]);
    // Walled in on every side: the traveler stays put and is told why.
    expect(world.talkTo(neighbor('street-neighbor-2', { x: 10, z: 10 }))).toBe(false);
    expect(log).toEqual(['notice There is no clear path to them.']);
    expect(reply()).toBeUndefined();
  });

  it('keeps every greeting short, whole and unlike the named neighbors’ remarks', () => {
    const named = new Set(Object.values(CHATTER).flat());
    const placed = [
      'everyday-water-tender',
      'everyday-bread-worker',
      'everyday-house-company',
      'everyday-courtyard-company',
      'life-table-neighbor-0',
      'life-table-neighbor-1',
      'life-resting-neighbor',
      'home-company-0',
      'home-company-1',
      'galilee-water-traveler',
      'galilee-resting-traveler-0',
      'galilee-resting-traveler-1',
      'cove-resting-company',
    ];
    const own = placed.map((placement) => ownGreeting(placement));
    // Everyone who keeps a place has a word of it, no two the same, and they all greet.
    expect(own.every((text) => typeof text === 'string')).toBe(true);
    expect(new Set(own).size).toBe(placed.length);
    for (const placement of placed) expect(greets(placement), placement).toBe(true);
    // The neighbors out walking keep to the common greetings, and no crowd is given a word.
    for (const placement of ['street-neighbor-0', 'neighbor-2', 'shore-listener-1', undefined])
      expect(ownGreeting(placement), String(placement)).toBeUndefined();
    for (const text of [
      ...BYSTANDER_GREETINGS.villager,
      ...BYSTANDER_GREETINGS.traveler,
      ...(own as string[]),
    ]) {
      expect(text.length, text).toBeLessThanOrEqual(40);
      expect(text, text).toMatch(/^[A-Z].*[.?]$/);
      expect(named.has(text), text).toBe(false);
    }
    for (const placement of [
      'street-neighbor-0',
      'everyday-water-tender',
      'everyday-courtyard-company',
      'life-table-neighbor-1',
      'life-resting-neighbor',
      'home-company-0',
      'galilee-water-traveler',
      'galilee-resting-traveler-1',
      'cove-resting-company',
    ])
      expect(greets(placement), placement).toBe(true);
    for (const placement of [
      'neighbor-3',
      'shore-listener-0',
      'doorway-listener-1',
      'other-boat-rower-1',
      'jesus',
      'simon',
      'miriam',
      undefined,
    ])
      expect(greets(placement), String(placement)).toBe(false);
  });
});
