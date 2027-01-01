import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Animation } from '@babylonjs/core/Animations/animation';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { isLand, obstacles } from '../../src/content/region';
import { CREATURE_CALLS, CREATURE_KINDS, regionWildlife, waters } from '../../src/content/wildlife';
import { smoothPath, stepPath } from '../../src/game/navigation';
import { WalkGrid, findPath } from '../../src/game/pathfinding';
import { newGame, type Point, type Settings } from '../../src/game/types';
import {
  CALL,
  FLIGHT,
  begunCalls,
  callAt,
  type Companion,
  type CreatureState,
} from '../../src/game/wildlife';
import { FLIGHT_SPAN, WildlifeActivity } from '../../src/scene/actors/wildlife';
import type { AssetLibrary } from '../../src/scene/assets';

describe('animals in the scene', () => {
  let engine: NullEngine;
  let scene: Scene;
  let roots: Map<string, TransformNode>;
  let library: AssetLibrary;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
    roots = new Map();
    library = {
      instantiate: (_asset: string, name: string) => {
        const root = new TransformNode(name, scene);
        new Mesh(name + ':body', scene).parent = root;
        roots.set(name.replace('wildlife-', ''), root);
        return { root, animations: [], socket: () => root };
      },
    } as unknown as AssetLibrary;
  });
  afterEach(() => engine.dispose());
  const everywhere = () => true;
  const flat = () => 0;

  it('flies the gulls of the open lake at their height, leaning, and knows whose mesh is whose', () => {
    const shadows: TransformNode[] = [];
    const lake = new WildlifeActivity(library, 'galilee-water', everywhere, flat, (root) =>
      shadows.push(root),
    );
    expect(lake.count).toBe(regionWildlife('galilee-water').length);
    // Nothing on the wing asks for a blob shadow on the ground.
    expect(shadows).toEqual([]);
    const before = lake.positions();
    let leaned = 0;
    for (let i = 0; i < 20 * 30; i++) {
      lake.tick(1 / 30);
      for (const root of roots.values()) {
        expect(root.position.y).toBeGreaterThanOrEqual(FLIGHT.low);
        expect(root.position.y).toBeLessThanOrEqual(FLIGHT.high);
        expect(Math.abs(root.rotation.z)).toBeLessThanOrEqual(FLIGHT.bank);
        if (Math.abs(root.rotation.z) > 0.2) leaned++;
      }
    }
    expect(leaned).toBeGreaterThan(30);
    lake.positions().forEach((p, i) => {
      expect(Math.hypot(p.x - before[i]!.x, p.z - before[i]!.z)).toBeGreaterThan(0.5);
    });
    const first = roots.get('lake-gull-1')!;
    expect(lake.owner(first.getChildMeshes()[0])).toEqual({ id: 'lake-gull-1', asset: 'gull' });
    expect(lake.owner(new Mesh('stray', scene))).toBeUndefined();
    // Reduce motion would hang them still in the air, so it takes them out of the sky:
    // undrawn, off the minimap and not there to be examined.
    const flying = lake.positions();
    lake.settings({ reducedMotion: true } as Settings);
    expect(lake.positions()).toEqual([]);
    expect(lake.nearest({ x: 0, z: 0 })).toBeUndefined();
    for (const root of roots.values()) expect(root.isEnabled()).toBe(false);
    lake.tick(1);
    lake.clearSight(new Vector3(0, 20, 0));
    for (const root of roots.values()) expect(root.isEnabled()).toBe(false);
    // They come back where they were when motion is allowed again.
    lake.settings({ reducedMotion: false } as Settings);
    expect(lake.positions()).toEqual(flying);
    for (const root of roots.values()) expect(root.isEnabled()).toBe(true);
    lake.dispose();
    expect(lake.count).toBe(0);
    expect(lake.owner(first.getChildMeshes()[0])).toBeUndefined();
  });

  it('seats the bakehouse cat facing the room and keeps it there', () => {
    const shadows: TransformNode[] = [];
    const bakehouse = new WildlifeActivity(library, 'bakehouse', everywhere, flat, (root) =>
      shadows.push(root),
    );
    const [placement] = regionWildlife('bakehouse');
    const cat = roots.get(placement!.id)!;
    expect(bakehouse.count).toBe(1);
    expect(shadows).toEqual([cat]);
    expect(cat.rotation.y).toBeCloseTo(Math.PI + placement!.heading!, 9);
    for (let i = 0; i < 60 * 30; i++)
      bakehouse.tick(1 / 30, { x: placement!.x + 0.3, z: placement!.z });
    expect(cat.position.x).toBe(placement!.x);
    expect(cat.position.z).toBe(placement!.z);
    expect(cat.rotation.y).toBeCloseTo(Math.PI + placement!.heading!, 9);
    expect(bakehouse.owner(cat.getChildMeshes()[0])).toEqual({ id: placement!.id, asset: 'cat' });
  });

  it('reports who is giving voice within earshot, nearest first, moving or held', () => {
    const farm = new WildlifeActivity(library, 'roadside-farm', everywhere, flat);
    const placed = regionWildlife('roadside-farm');
    const near = { x: -11.5, z: 7 };
    const clock = { now: 0 };
    const heardIds = new Set<string>();
    const step = () => {
      farm.tick(1 / 10);
      clock.now += 1 / 10;
      const heard = farm.calls(near);
      expect(heard.length).toBeLessThanOrEqual(CALL.most);
      const places = farm.positions();
      const far = heard.map(({ id }) => {
        const at = places[placed.findIndex((c) => c.id === id)]!;
        return Math.hypot(at.x - near.x, at.z - near.z);
      });
      for (const [i, line] of heard.entries()) {
        const c = placed.find((creature) => creature.id === line.id)!;
        const voice = CREATURE_CALLS[c.asset]!;
        expect(far[i]).toBeLessThanOrEqual(CALL.range);
        if (i > 0) expect(far[i]).toBeGreaterThanOrEqual(far[i - 1]!);
        expect([...voice.calls, voice.alarm]).toContain(line.text);
        // The word sits over the animal, clear of its back.
        const root = roots.get(line.id)!;
        expect(line.at.x).toBe(root.position.x);
        expect(line.at.z).toBe(root.position.z);
        expect(line.at.y).toBeGreaterThan(root.position.y + CREATURE_KINDS[c.asset].middle);
        heardIds.add(line.id);
      }
    };
    for (let i = 0; i < 1200; i++) step();
    // The hens by the house are heard from their yard; the goats across the farm are not.
    expect([...heardIds].some((id) => id.startsWith('farm-hen'))).toBe(true);
    expect([...heardIds].some((id) => id.startsWith('farm-goat'))).toBe(false);
    expect(farm.calls({ x: 400, z: 400 })).toEqual([]);

    // Held still, the clock still runs: a word is not motion.
    farm.settings({ reducedMotion: true } as Settings);
    const held = farm.positions();
    heardIds.clear();
    for (let i = 0; i < 1200; i++) step();
    expect(farm.positions()).toEqual(held);
    expect(heardIds.size).toBeGreaterThan(0);
    // And what is heard is exactly what each animal's own clock says.
    const hen = placed.find((c) => c.id === 'farm-hen-1')!;
    const quiet = farm.calls(near).every((line) => line.id !== hen.id);
    expect(quiet).toBe(callAt(hen.id, clock.now) === undefined);
  });

  it('gives a hen its alarm while it hurries out of the way, and a gull no word at all', () => {
    const farm = new WildlifeActivity(library, 'roadside-farm', everywhere, flat);
    const hen = regionWildlife('roadside-farm').find((c) => c.asset === 'hen')!;
    expect(farm.startle(hen.id, { x: hen.x + 0.3, z: hen.z })).toBe(true);
    const heard = farm.calls({ x: hen.x, z: hen.z });
    expect(heard[0]).toMatchObject({ id: hen.id, text: CREATURE_CALLS.hen!.alarm });
    const lake = new WildlifeActivity(library, 'galilee-water', everywhere, flat);
    for (let i = 0; i < 900; i++) {
      lake.tick(1 / 10);
      expect(lake.calls(lake.positions()[0]!)).toEqual([]);
    }
  });

  it('has a petted animal answer at once, and a dog speak when it takes to the traveler', () => {
    const bakehouse = new WildlifeActivity(library, 'bakehouse', everywhere, flat);
    const [cat] = regionWildlife('bakehouse');
    const beside = { x: cat!.x + 1, z: cat!.z };
    // Whatever its own clock says, a friendly hand gets its answer for as long as a call lasts.
    bakehouse.speak(cat!.id);
    expect(bakehouse.calls(beside)).toMatchObject([{ id: cat!.id, text: 'Purr.' }]);
    for (let i = 0; i < CALL.lasts * 10 - 1; i++) bakehouse.tick(1 / 10);
    expect(bakehouse.calls(beside)[0]?.text).toBe(CREATURE_CALLS.cat!.answer);
    bakehouse.tick(0.3);
    expect(bakehouse.calls(beside).some((line) => line.text === 'Purr.')).toBe(false);
    bakehouse.speak('nobody');
    expect(bakehouse.calls(beside).some((line) => line.text === 'Purr.')).toBe(false);

    const lanes = new WildlifeActivity(library, 'capernaum-lanes', everywhere, flat);
    const dog = regionWildlife('capernaum-lanes').find((c) => c.asset === 'dog')!;
    const traveler = { x: dog.x + 2.5, z: dog.z };
    let greeted = -1;
    for (let i = 0; i < 300 && greeted < 0; i++) {
      lanes.tick(1 / 10, traveler);
      const line = lanes.calls(traveler).find(({ id }) => id === dog.id);
      // Its own clock is quiet in these first seconds, so this word is the greeting.
      if (line && callAt(dog.id, (i + 1) / 10) === undefined) greeted = i;
    }
    expect(greeted).toBeGreaterThanOrEqual(0);
    expect(lanes.calls(traveler).find(({ id }) => id === dog.id)?.text).toBe('Woof!');
  });

  it('puts a held gull out of view only while it hangs across a line of sight', () => {
    const lake = new WildlifeActivity(library, 'galilee-water', everywhere, flat);
    const gull = roots.get('lake-gull-2')!;
    const other = roots.get('lake-gull-1')!;
    const above = gull.position.add(new Vector3(0, 12, 0));
    const below = gull.position.add(new Vector3(0.4, -5, 0));
    const aside = gull.position.add(new Vector3(9, -5, 0));
    lake.clearSight(above, [aside, below]);
    expect(gull.isEnabled()).toBe(false);
    expect(other.isEnabled()).toBe(true);
    // The camera moves on to a line it does not cross.
    lake.clearSight(above, [aside, aside]);
    expect(gull.isEnabled()).toBe(true);
    // Short of the bird, or past it, the line is clear too.
    lake.clearSight(above, [gull.position.add(new Vector3(0, 6, 0))]);
    expect(gull.isEnabled()).toBe(true);
    lake.clearSight(above, [below]);
    expect(gull.isEnabled()).toBe(false);
    // No conversation, no lines: everything shows.
    lake.clearSight(above);
    expect(gull.isEnabled()).toBe(true);
  });

  /** Animals of one leg each, that goes from 0 to 1 over a stride. */
  const oneLegged = () =>
    ({
      instantiate: (_asset: string, name: string) => {
        const root = new TransformNode(name, scene);
        const leg = new TransformNode(name + ':leg', scene);
        leg.parent = root;
        const walk = new AnimationGroup('Walk', scene);
        const swing = new Animation('swing', 'position.x', 30, Animation.ANIMATIONTYPE_FLOAT);
        swing.setKeys([
          { frame: 0, value: 0 },
          { frame: 30, value: 1 },
        ]);
        walk.addTargetedAnimation(swing, leg);
        return { root, animations: [walk], socket: () => root };
      },
    }) as unknown as AssetLibrary;

  /** Its legs kept time with the ground covered alone, so one turning where it stood spun. */
  it('has a sheep step round as it turns, before it sets off', () => {
    const legged = oneLegged();
    const farm = new WildlifeActivity(legged, 'roadside-farm', everywhere, flat);
    type Animal = { placement: { id: string; asset: string }; state: CreatureState };
    const sheep = (farm as unknown as { creatures: Animal[] }).creatures.find(
      (c) => c.placement.asset === 'sheep',
    )!;
    const { x, z } = sheep.state;
    sheep.state = { ...sheep.state, heading: 0, mood: 'walk', target: { x, z: z - 2 }, time: 0 };
    const leg = scene.getTransformNodeByName('wildlife-' + sheep.placement.id + ':leg')!;
    let steps = 0;
    for (let i = 0; i < 30; i++) {
      const was = leg.position.x;
      farm.tick(1 / 60);
      steps += (leg.position.x - was + 1) % 1;
    }
    // Still turning on the spot, its feet have already gone a good way through a stride.
    expect(Math.hypot(sheep.state.x - x, sheep.state.z - z)).toBeLessThan(0.05);
    expect(Math.abs(sheep.state.heading)).toBeGreaterThan(0.5);
    expect(steps).toBeGreaterThan(0.25);
    farm.dispose();
  });

  it('draws a gull that passes near the camera as a small silhouette, never wing to wing', () => {
    const winged: AssetLibrary = {
      instantiate: (_asset: string, name: string) => {
        const root = new TransformNode(name, scene);
        // A gull's spread wings, a meter and a quarter across.
        MeshBuilder.CreateBox(
          name + ':body',
          { width: 1.25, height: 0.2, depth: 0.5 },
          scene,
        ).parent = root;
        roots.set(name.replace('wildlife-', ''), root);
        return { root, animations: [], socket: () => root };
      },
    } as unknown as AssetLibrary;
    const lake = new WildlifeActivity(winged, 'galilee-water', everywhere, flat);
    const gull = roots.get('lake-gull-1')!;
    const camera = new FreeCamera('eye', Vector3.Zero(), scene);
    camera.fov = 0.8;
    const look = (meters: number) => {
      camera.position.copyFrom(gull.position.add(new Vector3(0, 0, -meters)));
      camera.setTarget(gull.position);
      scene.render();
      const shorter = Math.min(engine.getRenderWidth(), engine.getRenderHeight());
      const focal = engine.getRenderHeight() / 2 / Math.tan(camera.fov / 2);
      return { scale: gull.scaling.x, pixels: ((1.25 * gull.scaling.x) / meters) * focal, shorter };
    };
    const near = look(2);
    expect(near.scale).toBeLessThan(0.5);
    expect(near.pixels).toBeLessThanOrEqual(FLIGHT_SPAN * near.shorter + 0.5);
    // Seen from the usual distance it keeps its own size.
    expect(look(60).scale).toBe(1);
    lake.dispose();
    scene.render();
    expect(scene.onBeforeRenderObservable.hasObservers()).toBe(false);
  });

  it('leaves the ground under a gull free for the animals that walk there', () => {
    const shadows: TransformNode[] = [];
    const shore = new WildlifeActivity(
      library,
      'capernaum',
      everywhere,
      flat,
      (root) => shadows.push(root),
      waters.capernaum,
    );
    const placed = regionWildlife('capernaum');
    expect(shore.count).toBe(placed.length);
    const grounded = placed.filter(
      (c) => !CREATURE_KINDS[c.asset].swims && !CREATURE_KINDS[c.asset].flies,
    );
    expect(shadows).toHaveLength(grounded.length);
    // Ducks ride the water's surface and gulls their own height; the rest stand on the ground.
    for (const c of placed) {
      const y = roots.get(c.id)!.position.y;
      if (CREATURE_KINDS[c.asset].flies) expect(y).toBeGreaterThanOrEqual(FLIGHT.low);
      else expect(y).toBe(CREATURE_KINDS[c.asset].swims ? waters.capernaum!.level : 0);
    }
    // Ten seconds with a gull's home right over the hens: none of them is pushed about by it.
    for (let i = 0; i < 300; i++) shore.tick(1 / 30);
    for (const c of grounded) {
      const at = shore.at(c.id)!;
      expect(Math.hypot(at.x - c.x, at.z - c.z), c.id).toBeLessThanOrEqual(c.roam + 1e-6);
    }
    // Without water the swimmers stay away rather than walking the lake bed.
    const dry = new WildlifeActivity(library, 'capernaum', everywhere, flat);
    expect(dry.count).toBe(placed.filter((c) => !CREATURE_KINDS[c.asset].swims).length);
  });
  /** Hurrying after the traveler it took more than five strides a second, its legs a blur. */
  it('has a dog reach out as it trots, rather than run its walk faster', () => {
    const market = new WildlifeActivity(oneLegged(), 'capernaum', everywhere, flat);
    const dog = regionWildlife('capernaum').find((c) => c.asset === 'dog')!;
    const leg = scene.getTransformNodeByName('wildlife-' + dog.id + ':leg')!;
    let traveler = { x: dog.x + 2.5, z: dog.z };
    for (let i = 0; i < 60 * 8; i++) market.tick(1 / 60, traveler);
    let steps = 0;
    const from = market.at(dog.id)!;
    for (let i = 0; i < 60 * 3; i++) {
      traveler = { x: traveler.x + 2.6 / 60, z: traveler.z };
      const was = leg.position.x;
      market.tick(1 / 60, traveler);
      if (i >= 60) steps += (leg.position.x - was + 1) % 1;
    }
    expect(market.at(dog.id)!.x - from.x).toBeGreaterThan(6);
    // Two seconds of it.
    expect(steps / 2).toBeLessThan(3.4);
    expect(steps / 2).toBeGreaterThan(2);
    market.dispose();
  });

  it('holds a dog that is following, so a hand can reach it', () => {
    const market = new WildlifeActivity(
      library,
      'capernaum',
      everywhere,
      flat,
      undefined,
      undefined,
      (_from, to) => [to],
    );
    const dog = regionWildlife('capernaum').find((c) => c.asset === 'dog')!;
    // Stand by it until it takes an interest, then lead it off its own ground.
    let traveler = { x: dog.x + 2.5, z: dog.z };
    for (let i = 0; i < 60 * 8; i++) market.tick(1 / 60, traveler);
    for (let i = 0; i < 60 * 3; i++) {
      traveler = { x: traveler.x, z: traveler.z + 2.5 / 60 };
      market.tick(1 / 60, traveler);
    }
    for (let i = 0; i < 60 * 2; i++) market.tick(1 / 60, traveler);
    const came = market.at(dog.id)!;
    expect(Math.hypot(came.x - dog.x, came.z - dog.z)).toBeGreaterThan(dog.roam);
    expect(Math.hypot(came.x - traveler.x, came.z - traveler.z)).toBeLessThan(2.2);
    // Asked to wait for a hand, it waits: it neither wanders home nor loses interest.
    market.hold(dog.id, 5);
    for (let i = 0; i < 60 * 4; i++) market.tick(1 / 60, traveler);
    expect(market.at(dog.id)).toEqual(came);
    // Let go, it is still following: walk on and it comes too.
    for (let i = 0; i < 60 * 2; i++) market.tick(1 / 60, traveler);
    traveler = { x: traveler.x + 3, z: traveler.z };
    for (let i = 0; i < 60 * 3; i++) market.tick(1 / 60, traveler);
    const after = market.at(dog.id)!;
    expect(Math.hypot(after.x - traveler.x, after.z - traveler.z)).toBeLessThan(2.2);
  });

  // Three wanders in each region. The second found a dog boxed in between a house and a hen,
  // and the third is one of those a review found it stopped beside an animal on.
  it.each(
    (['capernaum', 'capernaum-lanes', 'nain-gate'] as const).flatMap((region) =>
      [0, 3, region === 'nain-gate' ? 50 : 14].map((wander) => [region, wander] as const),
    ),
  )(
    'never leaves the dog of %s standing off its ground, twenty minutes of a traveler wandering (%i)',
    (region, wander) => {
      const layout = campaignLayout(region);
      const grid = layout
        ? new WalkGrid(
            layoutObstacles({ ...newGame(), region }),
            layout.terrain,
            layout.bounds.min,
            layout.bounds.max,
          )
        : new WalkGrid([...obstacles], isLand);
      const asked: number[] = [];
      let now = 0;
      const activity = new WildlifeActivity(
        library,
        region,
        (p) => grid.walkable(p),
        flat,
        undefined,
        waters[region],
        (from, to) => {
          asked.push(now);
          return smoothPath(grid, from, findPath(grid, from, to));
        },
      );
      const placed = regionWildlife(region);
      const home = placed.find((c) => c.asset === 'dog')!;
      const tethered = placed.find((c) => c.roam === 0)!;
      // The dog's own rules, read where the scene keeps them: only to tell following from not.
      const dog = (
        activity as unknown as {
          creatures: { placement: { id: string }; companion?: Companion }[];
        }
      ).creatures.find((c) => c.placement.id === home.id)!;
      // A seeded traveler who keeps walking to somewhere near the dog, the donkey or anywhere.
      let seed = 12345 + region.length + wander * 7919;
      const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      let traveler: Point = grid.nearest({ x: home.x + 1, z: home.z + 1 })!;
      let path: Point[] = [];
      let wait = 0;
      let followed = 0;
      let before = 0;
      let adrift = -1;
      let longest = 0;
      const dt = 1 / 60;
      for (let frame = 0; frame < 60 * 60 * 20; frame++) {
        now = frame * dt;
        if (path.length) ({ position: traveler, path } = stepPath(traveler, path, dt, 3.25));
        else if (wait > 0) wait -= dt;
        else {
          const roll = random();
          const about = roll < 0.45 ? home : roll < 0.75 ? tethered : { x: 0, z: 0 };
          const span = roll < 0.75 ? 9 : 20;
          const target = {
            x: about.x + (random() - 0.5) * 2 * span,
            z: about.z + (random() - 0.5) * 2 * span,
          };
          path = smoothPath(grid, traveler, findPath(grid, traveler, target));
          wait = random() * 6;
        }
        activity.tick(dt, traveler);
        const at = activity.at(home.id)!;
        expect(Number.isFinite(at.x) && Number.isFinite(at.z)).toBe(true);
        const interest = dog.companion!.interest;
        if (before <= 0 && interest > 0) followed++;
        before = interest;
        // Off its own ground with nobody to follow, it should be on its way home.
        if (Math.hypot(at.x - home.x, at.z - home.z) > home.roam && interest <= 0) {
          if (adrift < 0) adrift = now;
          longest = Math.max(longest, now - adrift);
        } else adrift = -1;
        // And it never stands inside an animal that keeps its place.
        const still = activity.at(tethered.id)!;
        expect(Math.hypot(at.x - still.x, at.z - still.z)).toBeGreaterThan(0.85);
      }
      expect(followed).toBeGreaterThan(8);
      // A walk home takes a few seconds, and six more if it must wait for something in its way
      // and try again; standing stuck took a minute and more.
      expect(longest).toBeLessThan(20);
      // Never more than a few requests for a way in any one second.
      let busiest = 0;
      for (let i = 0, j = 0; i < asked.length; i++) {
        while (asked[i]! - asked[j]! > 1) j++;
        busiest = Math.max(busiest, i - j + 1);
      }
      expect(busiest).toBeLessThanOrEqual(4);
    },
    // Seventy-two thousand frames: quick alone, slow beside a browser run.
    60_000,
  );

  it('names each saying of a word, so one call is never taken for two', () => {
    const farm = new WildlifeActivity(library, 'roadside-farm', everywhere, flat);
    const near = { x: -11.5, z: 7 };
    // Each animal's sayings in order: the key holds while the word is up and never returns.
    const sayings = new Map<string, string[]>();
    for (let i = 0; i < 3000; i++) {
      farm.tick(1 / 10);
      for (const line of farm.calls(near)) {
        const said = sayings.get(line.id) ?? [];
        if (said.at(-1) !== line.key) {
          expect(said, line.id).not.toContain(line.key);
          said.push(line.key);
        }
        sayings.set(line.id, said);
      }
    }
    const most = Math.max(...[...sayings.values()].map((said) => said.length));
    expect(most).toBeGreaterThan(3);
    // A hen's call lasts CALL.lasts seconds, so it is not a new key on every look.
    expect(most).toBeLessThan(3000 / 10 / CALL.lasts);

    // With the world held still behind a panel the clock stops, and so does the key.
    const hen = farm.at('farm-hen-1')!;
    const beside = { x: hen.x + 0.3, z: hen.z };
    farm.tick(1 / 60, beside);
    const alarm = () => farm.calls(beside).find((line) => line.id === 'farm-hen-1')!;
    const first = alarm();
    expect(first.text).toBe(CREATURE_CALLS.hen!.alarm);
    for (let i = 0; i < 50; i++) farm.tick(0, beside);
    expect(alarm().key).toBe(first.key);

    // The same animal at the same moment of another visit says it anew.
    const again = new WildlifeActivity(library, 'roadside-farm', everywhere, flat);
    const home = again.at('farm-hen-1')!;
    const by = { x: home.x + 0.3, z: home.z };
    again.tick(1 / 60, by);
    const second = again.calls(by).find((line) => line.id === 'farm-hen-1')!;
    expect(second.text).toBe(first.text);
    expect(second.key).not.toBe(first.key);
  });

  it('gives a petted animal a new saying each time it answers', () => {
    const bakehouse = new WildlifeActivity(library, 'bakehouse', everywhere, flat);
    const cat = regionWildlife('bakehouse').find((c) => c.asset === 'cat')!;
    const beside = { x: cat.x + 0.5, z: cat.z };
    const purr = () => bakehouse.calls(beside).find((line) => line.id === cat.id)!;
    bakehouse.speak(cat.id);
    const first = purr();
    expect(first.text).toBe('Purr.');
    bakehouse.tick(0.5);
    expect(purr().key).toBe(first.key);
    bakehouse.speak(cat.id);
    expect(purr().key).not.toBe(first.key);
  });

  it('counts every fright a hen is given, whoever gives it', () => {
    const farm = new WildlifeActivity(library, 'roadside-farm', everywhere, flat);
    const id = 'farm-hen-1';
    const alarm = () => farm.calls(farm.at(id)!).find((line) => line.id === id);
    const beside = () => ({ x: farm.at(id)!.x + 0.3, z: farm.at(id)!.z });
    const settle = () => {
      for (let i = 0; i < 600 && alarm()?.text === CREATURE_CALLS.hen!.alarm; i++)
        farm.tick(1 / 60);
      expect(alarm()?.text).not.toBe(CREATURE_CALLS.hen!.alarm);
    };
    // Petted, it hurries off with a cry; petted again before it next clucks, it cries again.
    expect(farm.startle(id, beside())).toBe(true);
    farm.tick(1 / 60);
    const first = alarm()!;
    expect(first.text).toBe(CREATURE_CALLS.hen!.alarm);
    for (let i = 0; i < 30; i++) farm.tick(1 / 60);
    expect(alarm()!.key).toBe(first.key);
    settle();
    expect(farm.startle(id, beside())).toBe(true);
    farm.tick(1 / 60);
    const second = alarm()!;
    expect(second.text).toBe(first.text);
    expect(second.key).not.toBe(first.key);
    settle();
    // Walked at, it takes fright by itself; petted while it runs, it is frightened anew.
    const from = beside();
    farm.tick(1 / 60, from);
    const walked = alarm()!;
    expect(walked.text).toBe(first.text);
    expect([first.key, second.key]).not.toContain(walked.key);
    farm.hold(id, 0.1);
    expect(farm.startle(id, beside())).toBe(true);
    farm.tick(1 / 60);
    const petted = alarm()!;
    expect(petted.text).toBe(first.text);
    expect([first.key, second.key, walked.key]).not.toContain(petted.key);
    // Four frights, four cries, and none of them twice.
    const heard = new Map<string, string[]>();
    expect(
      [first, second, walked, petted].flatMap((line) => begunCalls(heard, [line])),
    ).toHaveLength(4);
  });

  it('sounds a cluck once though a fright breaks into it and is over first', () => {
    const farm = new WildlifeActivity(library, 'roadside-farm', everywhere, flat);
    const id = 'farm-hen-1';
    const line = () => farm.calls(farm.at(id)!).find((call) => call.id === id);
    // Wait for the hen to begin a call of its own.
    let waited = 0;
    while (!line() && waited++ < 60 * 120) farm.tick(1 / 60);
    const cluck = line()!;
    expect(CREATURE_CALLS.hen!.calls).toContain(cluck.text);
    const heard = new Map<string, string[]>();
    const sounded: string[] = [];
    const listen = () => {
      const now = line();
      for (const begun of begunCalls(heard, now ? [now] : [])) sounded.push(begun.text);
    };
    listen();
    // The traveler steps up a moment later; the scurry is shorter than the call.
    for (let i = 0; i < 12; i++) {
      farm.tick(1 / 60);
      listen();
    }
    const at = farm.at(id)!;
    farm.tick(1 / 60, { x: at.x + 0.3, z: at.z });
    listen();
    let back = false;
    for (let i = 0; i < 60 * 4; i++) {
      farm.tick(1 / 60);
      listen();
      back ||= sounded.length === 2 && line()?.key === cluck.key;
    }
    // The cluck did come back up after the alarm, and was not given voice a second time.
    expect(back).toBe(true);
    expect(sounded).toEqual([cluck.text, CREATURE_CALLS.hen!.alarm]);
  });

  it("drops a hen's alarm when Reduce motion stops it mid-scurry", () => {
    const farm = new WildlifeActivity(library, 'roadside-farm', everywhere, flat);
    const hen = farm.at('farm-hen-1')!;
    const traveler = { x: hen.x + 0.3, z: hen.z };
    farm.tick(1 / 60, traveler);
    const said = () => farm.calls(traveler).find((call) => call.id === 'farm-hen-1')?.text;
    expect(said()).toBe(CREATURE_CALLS.hen!.alarm);
    farm.settings({ reducedMotion: true } as Settings);
    // Held where it is, it is no longer hurrying anywhere and has nothing to cry about.
    let cried = 0;
    for (let i = 0; i < 60 * 20; i++) {
      farm.tick(1 / 60, traveler);
      if (said() === CREATURE_CALLS.hen!.alarm) cried++;
    }
    expect(cried).toBe(0);
  });

  it.each(['capernaum', 'capernaum-lanes', 'roadside-farm', 'nain-gate'] as const)(
    'keeps every nose and tail out of the walls and the people of %s',
    (region) => {
      const layout = campaignLayout(region);
      const solids = layout ? layoutObstacles({ ...newGame(), region }) : [...obstacles];
      const grid = layout
        ? new WalkGrid(solids, layout.terrain, layout.bounds.min, layout.bounds.max)
        : new WalkGrid(solids, isLand);
      const wandering = regionWildlife(region).filter(
        (c) => c.roam > 0 && CREATURE_KINDS[c.asset].body,
      );
      // Somebody standing about near each of them.
      const people = wandering.map((c, i) => ({
        x: c.x + Math.sin(i * 2) * 1.3,
        z: c.z + Math.cos(i * 2) * 1.3,
      }));
      const activity = new WildlifeActivity(
        library,
        region,
        (p) => grid.walkable(p),
        flat,
        undefined,
        waters[region],
        (from, to) => smoothPath(grid, from, findPath(grid, from, to)),
        () => solids,
        () => people,
      );
      expect(wandering.length).toBeGreaterThan(3);
      const dt = 1 / 20;
      const was = new Map<string, { x: number; z: number; turn: number; still: number }>();
      let stood = 0;
      // Seconds in which any of them is thrust off something faster than people here stroll.
      let thrust = 0;
      const { creatures } = activity as unknown as {
        creatures: { placement: { id: string }; off: Point }[];
      };
      const offs = new Map<string, Point>();
      // Somebody walking a round of the place now and then, for the dog to take to.
      const round = [...solids].slice(0, 12).map((o) => grid.nearest({ x: o.x, z: o.z })!);
      for (let i = 0; i < 20 * 360; i++) {
        activity.tick(dt, round[Math.floor(i / 160) % round.length]);
        for (const c of wandering) {
          const root = roots.get(c.id)!;
          const { x, z } = root.position;
          const turn = root.rotation.y - Math.PI;
          const last = was.get(c.id);
          const { off } = creatures.find(({ placement }) => placement.id === c.id)!,
            before = offs.get(c.id) ?? off;
          if (Math.hypot(off.x - before.x, off.z - before.z) / dt > 1.35) thrust += dt;
          offs.set(c.id, { ...off });
          const step = last ? Math.hypot(x - last.x, z - last.z) : 0;
          // It gives way as an animal steps, and never leaps.
          expect(step, `${c.id} at ${i}`).toBeLessThan(0.36);
          const same = last && step < 1e-6 && Math.abs(turn - last.turn) < 1e-6;
          const still = same ? last.still + 1 : 0;
          was.set(c.id, { x, z, turn, still });
          if (still !== 5) continue;
          stood++;
          const { front, back } = CREATURE_KINDS[c.asset].body!;
          const scale = c.scale ?? 1;
          for (const reach of [front, front / 2, -back]) {
            const px = x + Math.sin(turn) * reach * scale,
              pz = z + Math.cos(turn) * reach * scale;
            for (const o of solids) {
              const inside = Math.min(
                o.width / 2 - Math.abs(px - o.x),
                o.depth / 2 - Math.abs(pz - o.z),
              );
              expect(inside, `${c.id} in the thing at ${o.x},${o.z}`).toBeLessThan(0.02);
            }
            for (const p of people)
              expect(
                Math.hypot(px - p.x, pz - p.z),
                `${c.id} in somebody at ${p.x},${p.z}`,
              ).toBeGreaterThan(0.36);
          }
        }
      }
      expect(stood).toBeGreaterThan(50);
      expect(thrust).toBeLessThan(0.75);
    },
  );
});
