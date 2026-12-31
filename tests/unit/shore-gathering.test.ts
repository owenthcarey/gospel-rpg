import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { interactables, isLand, obstacles } from '../../src/content/region';
import { explorationAssets } from '../../src/content/inventories';
import { WalkGrid } from '../../src/game/pathfinding';
import { transition } from '../../src/game/quest';
import type { GameState } from '../../src/game/types';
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
    ground,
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
  let last = crowd.map(({ root }) => root.position.clone()),
    paces = crowd.map(() => 0);
  const setOff = new Set<number>(),
    began = crowd.map(() => 0);
  for (let ms = 25; ms <= 12_000; ms += 25) {
    village.tick(0.025, false);
    const now = crowd.map(({ root }) => root.position.clone());
    const next = now.map((p, i) => Vector3.Distance(p, last[i]!) / 0.025);
    for (const [i, pace] of next.entries()) {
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
