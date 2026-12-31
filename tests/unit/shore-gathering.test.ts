import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { episodePlaces, interactables, isLand, obstacles } from '../../src/content/region';
import { explorationAssets } from '../../src/content/inventories';
import { WalkGrid, distance } from '../../src/game/pathfinding';
import { transition } from '../../src/game/quest';
import { DEFAULT_SETTINGS, newGame, type GameState } from '../../src/game/types';
import { Actor } from '../../src/scene/actors/actor';
import { VillageActivity } from '../../src/scene/actors/village';
import { AssetLibrary } from '../../src/scene/assets';
import { completedPrelude, episodeAction } from '../helpers/journey';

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
let engine: NullEngine, scene: Scene, library: AssetLibrary;
beforeAll(async () => {
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  scene = new Scene(engine);
  library = new AssetLibrary(scene);
  await library.load([...explorationAssets('capernaum'), 'traveler'], () => {});
}, 60_000);
afterAll(() => {
  library.dispose();
  scene.dispose();
  engine.dispose();
});

const teacher = interactables.find((place) => place.id === 'jesus')!;
const begun = transition(completedPrelude(), { type: 'start-episode' });
const gathered = episodeAction(begun, 'join-gathering');
const ground = new WalkGrid(obstacles, isLand);
/** The shore as it is found in this state, and the neighbors who come to hear. */
function shore(state: GameState) {
  const village = new VillageActivity(
    library,
    scene,
    new Actor(library.instantiate('traveler', 'traveler'), true),
    new Map(),
    [0, 1].map((i) => library.instantiate('boat', 'boat-' + i).root),
  );
  village.update(state);
  return { village, crowd: (village as unknown as { crowd: Actor[] }).crowd };
}
/** How near someone comes to facing the teacher, 1 being squarely. */
const attends = ({ root }: Actor) => {
  const to = new Vector3(teacher.x - root.position.x, 0, teacher.z - root.position.z).normalize();
  return -Math.sin(root.rotation.y) * to.x - Math.cos(root.rotation.y) * to.z;
};

/**
 * The neighbors walked up in step like a squad, went from standing to a full walk and back in one
 * frame, two of them straight through each other, and then stood looking the way their last step had pointed, past the teacher they had
 * come to hear.
 */
it('has the neighbors come up each in his own time, and turn to the teacher', () => {
  const { village, crowd } = shore(begun);
  village.update(gathered);
  // Nor does any of them tread in the basket of cord that stands by the way.
  const basket = new Vector3(1, 0, 3);
  let last = crowd.map(({ root }) => root.position.clone()),
    paces = crowd.map(() => 0);
  const setOff = new Set<number>(),
    began = crowd.map(() => 0);
  for (let ms = 25; ms <= 12_000; ms += 25) {
    village.tick(0.025, false);
    const now = crowd.map(({ root }) => root.position.clone());
    const next = now.map((p, i) => Vector3.Distance(p, last[i]!) / 0.025);
    for (const [i, pace] of next.entries()) {
      expect(Vector3.Distance(now[i]!, basket), `${i} at ${ms} ms`).toBeGreaterThan(0.6);
      expect(Math.abs(pace - paces[i]!), `the ${i}th at ${ms} ms`).toBeLessThan(0.3);
      if (pace && !began[i]) setOff.add((began[i] = ms));
      for (let j = 0; j < i; j++)
        expect(Vector3.Distance(now[i]!, now[j]!), `${i} and ${j} at ${ms} ms`).toBeGreaterThan(
          0.8,
        );
    }
    last = now;
    paces = next;
  }
  expect(setOff.size).toBe(crowd.length);
  for (const [i, person] of crowd.entries()) {
    expect(began[i], `the ${i}th`).toBeLessThan(1_300);
    expect(paces[i], `the ${i}th`).toBe(0);
    expect(attends(person), `the ${i}th`).toBeGreaterThan(0.999);
  }
  // Nor do any two of them breathe together.
  expect(new Set(crowd.map(({ playback }) => playback.frame.toFixed(1))).size).toBe(crowd.length);
}, 60_000);

/**
 * Every time the shore was come back to, or a journey opened, they walked up from the well again,
 * two of them making for the ground the bench stands on.
 */
it('finds them there already on coming back to the shore', () => {
  const { village, crowd } = shore(gathered);
  const at = crowd.map(({ root }) => root.position.asArray());
  village.tick(1, false);
  expect(crowd.map(({ root }) => root.position.asArray())).toEqual(at);
  for (const person of crowd) {
    const { x, z } = person.root.position;
    expect(ground.walkable({ x, z }), `${x}, ${z}`).toBe(true);
    expect(
      Vector3.Distance(person.root.position, new Vector3(teacher.x, 0, teacher.z)),
    ).toBeLessThan(7);
    expect(attends(person)).toBeGreaterThan(0.999);
    expect(person.playback.clip).toBe('Idle');
  }
}, 60_000);

/**
 * As Simon's talk closed on "I'll help make room", James, John, a basket and a rope were all there
 * in one frame, the basket and rope being what he had just said were lying about.
 */
it('has what Simon asks to be put in order lying there before he asks', () => {
  const props = (village: VillageActivity) => {
    const { props, looseRope } = village as unknown as {
      props: Map<string, { root: { isEnabled(): boolean } }>;
      looseRope: { isEnabled(): boolean; metadata: object };
    };
    return {
      basket: props.get('market-basket')!.root.isEnabled(),
      rope: looseRope.isEnabled(),
      post: props.get('rope-coil')!.root.isEnabled(),
    };
  };
  const lying = { basket: true, rope: true, post: true };
  for (const state of [newGame(), completedPrelude(), begun])
    expect(props(shore(state).village)).toEqual(lying);
  const { village } = shore(begun);
  village.update(episodeAction(begun, 'secure-mooring'));
  expect(props(village)).toEqual({ ...lying, rope: false });
});

it('brings James and John to the shore on foot as the work on it begins', () => {
  const places = episodePlaces.filter((p) => p.asset);
  expect(places.map((p) => p.id)).toEqual(['james', 'john']);
  const at = (village: VillageActivity, id: string) => {
    const { root } = village.conversationActor(id)!;
    return root.isEnabled() ? { x: root.position.x, z: root.position.z } : undefined;
  };
  const { village } = shore(completedPrelude());
  for (const { id } of places) expect(at(village, id)).toBeUndefined();
  village.update(begun);
  const last = places.map(({ id }) => at(village, id)!);
  places.forEach((place, i) => expect(distance(last[i]!, place), place.id).toBeGreaterThan(5));
  for (let i = 0; i < 30 * 16; i++) {
    village.tick(1 / 30, false);
    places.forEach((place, j) => {
      const now = at(village, place.id)!;
      expect(distance(now, last[j]!)).toBeLessThan(0.06);
      if (distance(now, place) > 1.5)
        expect(ground.walkable({ x: Math.round(now.x), z: Math.round(now.z) }), place.id).toBe(
          true,
        );
      last[j] = now;
    });
  }
  places.forEach((place, i) => expect(distance(last[i]!, place), place.id).toBe(0));
  // Come back to, or with motion reduced, they are there.
  const found = shore(begun).village;
  const still = shore(completedPrelude()).village;
  still.settings({ ...DEFAULT_SETTINGS, reducedMotion: true });
  still.update(begun);
  still.tick(1 / 30, false);
  for (const { id, x, z } of places)
    for (const village of [found, still]) expect(at(village, id)).toEqual({ x, z });
});
