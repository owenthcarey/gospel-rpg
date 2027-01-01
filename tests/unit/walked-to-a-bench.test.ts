import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Actor } from '../../src/scene/actors/actor';
import { NeighborhoodActivity } from '../../src/scene/actors/neighborhood';
import { RoadActivity } from '../../src/scene/actors/road';
import { AssetLibrary } from '../../src/scene/assets';
import { DEFAULT_SETTINGS, type GameState, type Point } from '../../src/game/types';
import { transition } from '../../src/game/quest';
import { WalkGrid, distance } from '../../src/game/pathfinding';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { activeInteractables } from '../../src/content/region';
import { WALK_ROUTES } from '../../src/content/campaign/places';
import { COMPANY_PATHS } from '../../src/content/road/routes';
import { contextView } from '../../src/ui/views/campaign';
import { roadContext } from '../../src/ui/views/road';
import { action, district, gateway } from '../helpers/campaign';
import { roadAction, roadStart } from '../helpers/road';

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

const gridFor = (state: GameState) => {
  const layout = campaignLayout(state.region)!;
  return new WalkGrid(layoutObstacles(state), layout.terrain, layout.bounds.min, layout.bounds.max);
};
/** Amos walked to the courtyard, and Neri to Nain, each with their thanks still to be said. */
function amosArrived(): GameState {
  let s = action(action(action(district(), 'walk-accept'), 'walk-outer'), 'walk-start');
  for (const point of WALK_ROUTES.outer) {
    s = { ...s, region: 'capernaum-lanes', position: { ...point } };
    s.campaign.walk.position = { ...point };
    s = transition(s, { type: 'walk-step' });
  }
  return s;
}
function neriArrived(): GameState {
  let s = roadAction(gateway(roadStart(), 'to-farm'), 'company-accept');
  s = roadAction(transition(s, { type: 'road-route', id: 'shade' }), 'company-start');
  for (const node of COMPANY_PATHS.shade) {
    if (node.exit) {
      s.road.company.position = { x: node.x, z: node.z };
      s = gateway(s, node.exit);
    } else {
      s.position = { x: node.x, z: node.z };
      s.road.company.position = { ...s.position };
      s = transition(s, { type: 'road-step', step: s.road.company.step });
    }
  }
  return s;
}
function amosView(still: boolean) {
  const actor = new Actor(library.instantiate('amos', 'amos'), true),
    activity = new NeighborhoodActivity(
      library,
      new Map([['amos', actor]]),
      () => gridFor(amosArrived()),
      () => {},
      'capernaum-lanes',
    );
  activity.settings({ ...DEFAULT_SETTINGS, reducedMotion: still });
  return { actor, activity };
}
function neriView(still: boolean) {
  const activity = new RoadActivity(
    library,
    'nain-gate',
    () => gridFor(neriArrived()),
    () => {},
  );
  activity.settings({ ...DEFAULT_SETTINGS, reducedMotion: still });
  return { actor: activity.conversationActor, activity };
}
const walkers = [
  ['Amos', amosArrived, amosView, 'walk-finish', 'capernaum-lanes'],
  ['Neri', neriArrived, neriView, 'company-finish', 'nain-gate'],
] as const;
const finished = (s: GameState, id: 'walk-finish' | 'company-finish') =>
  id === 'walk-finish' ? action(s, id) : roadAction(s, id);
/** The benches as they are built, whose planks people are set down on. */
const benches = (region: 'capernaum-lanes' | 'nain-gate') =>
  campaignLayout(region)!.decor.filter((d) => d.asset === 'bench');
const nearestBench = (region: 'capernaum-lanes' | 'nain-gate', at: Point) =>
  Math.min(...benches(region).map((b) => (Math.abs(b.x - at.x) < 0.8 ? Math.abs(b.z - at.z) : 9)));

/**
 * Amos went on standing in the lane under the sun, told of as resting in the shade by a wall, and
 * Neri was on his bench in one frame, in the middle of the talk that finished his walk.
 */
it.each(walkers)(
  '%s goes to the bench and sits once the talk is over',
  (_, arrived, view, id, region) => {
    const before = arrived(),
      after = finished(before, id),
      { actor, activity } = view(false);
    activity.update(before);
    activity.tick(1 / 30, before.position);
    const stood = actor.root.position.clone();
    activity.update(after);
    // The talk that finished it is still open, and the world waits for it.
    expect(actor.root.position.asArray()).toEqual(stood.asArray());
    expect(actor.playback.clip).toBe('Idle');
    let from = stood,
      seated = Infinity;
    const clips = new Set<string>();
    for (let i = 0; i < 240; i++) {
      activity.tick(1 / 30, after.position);
      expect(distance(from, actor.root.position), `frame ${i}`).toBeLessThan(0.06);
      expect(Math.abs(from.y - actor.root.position.y), `frame ${i}`).toBeLessThan(0.02);
      from = actor.root.position.clone();
      clips.add(actor.playback.clip);
      if (actor.playback.clip === 'BenchSit' && i < seated) seated = i;
    }
    expect([...clips]).toEqual(expect.arrayContaining(['Walk', 'BenchSit']));
    expect(seated / 30).toBeLessThan(5);
    expect(nearestBench(region, actor.root.position)).toBeLessThan(0.05);
    // What is saved is still the place they came to together.
    expect(activity.position()).toEqual(
      id === 'walk-finish' ? after.campaign.walk.position : after.road.company.position,
    );
    // A later look at the journey, or another talk, leaves him sitting.
    activity.update(structuredClone(after));
    expect(actor.root.position.asArray()).toEqual(from.asArray());

    // Found there on another day, or with motion reduced, he is simply on it.
    for (const still of [false, true]) {
      const later = view(still);
      if (still) later.activity.update(before);
      later.activity.update(after);
      later.activity.tick(1 / 30, after.position);
      expect(later.actor.playback.clip).toBe('BenchSit');
      expect(distance(later.actor.root.position, from)).toBeLessThan(0.001);
      expect(later.actor.root.position.y).toBeCloseTo(from.y, 5);
    }
  },
);

it('and what is said of them is so, standing or seated', () => {
  const amos = finished(amosArrived(), 'walk-finish'),
    neri = finished(neriArrived(), 'company-finish');
  for (const [s, id] of [
    [amos, 'amos'],
    [neri, 'neri'],
  ] as const)
    expect(activeInteractables(s).find((p) => p.id === id)!.role).toMatch(
      /with you · Resting in the courtyard$/,
    );
  expect(contextView('amos', amos)!.body).not.toMatch(/shade|rests/);
  expect(roadContext('neri', neri)!.body).not.toMatch(/seated/);
});
