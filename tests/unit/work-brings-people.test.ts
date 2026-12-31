import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Actor } from '../../src/scene/actors/actor';
import { ConnectionActivity } from '../../src/scene/actors/connection';
import { CoveCompany } from '../../src/scene/actors/cove';
import { EverydayActivity } from '../../src/scene/actors/everyday';
import { GalileeActivity } from '../../src/scene/actors/galilee';
import { LifeActivity } from '../../src/scene/actors/life';
import { AssetLibrary } from '../../src/scene/assets';
import { explorationAssets } from '../../src/content/inventories';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { isLand, obstacles } from '../../src/content/region';
import type { ExplorationRegion } from '../../src/game/campaign/types';
import { WalkGrid, distance } from '../../src/game/pathfinding';
import { DEFAULT_SETTINGS, newGame, type GameState, type Point } from '../../src/game/types';
import { completedJourney } from '../helpers/connection';
import { arrangedShelter, chosenShelter, connectSpring, preparedSpring } from '../helpers/galilee';
import { coveStart, stormAftermath } from '../helpers/lake';
import { roadStart } from '../helpers/road';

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
let engine: NullEngine | undefined;
afterEach(() => engine?.dispose());

const edited = (s: GameState, change: (s: GameState) => void) => {
  const next = structuredClone(s);
  change(next);
  return next;
};
const lanes = () =>
  edited(newGame(), (s) => {
    s.episode.stage = 'complete';
    s.life.bench = { ...s.life.bench, stage: 'fitted', method: 'brace', cleared: true };
    s.campaign.table = { ...s.campaign.table, stage: 'preparing', location: 'bakehouse' };
  });
type Activity = {
  update: (s: GameState) => void;
  settings: (s: typeof DEFAULT_SETTINGS) => void;
  coming: (name: string) => { answers: (at: Point, seconds: number) => void } | undefined;
  tick: (dt: number, player: Point) => void;
};
const life = (library: AssetLibrary, _: Scene, region: ExplorationRegion): Activity =>
  new LifeActivity(library, new Actor(library.instantiate('traveler', 'traveler')), region);
const galilee = (library: AssetLibrary, scene: Scene, region: ExplorationRegion): Activity =>
  new GalileeActivity(library, scene, region);
const home = (library: AssetLibrary, _: Scene, __: ExplorationRegion, s: GameState): Activity =>
  new ConnectionActivity(library, s);

const cove = (library: AssetLibrary): Activity => new CoveCompany(library);
const everyday = (library: AssetLibrary, _: Scene, __: ExplorationRegion, s: GameState): Activity =>
  new EverydayActivity(library, new Map(), s);

const finishes = [
  {
    work: 'the landing bench',
    region: 'capernaum',
    before: lanes,
    done: (s: GameState) => (s.life.bench.stage = 'complete'),
    make: life,
    who: ['life-resting-neighbor'],
    from: 10,
  },
  {
    work: 'a table indoors',
    region: 'bakehouse',
    before: lanes,
    done: (s: GameState) => (s.campaign.table.stage = 'complete'),
    make: life,
    who: ['life-table-neighbor-0', 'life-table-neighbor-1'],
    // In at the door of the one room.
    from: 5,
  },
  ...(['north', 'south'] as const).map((outlet) => ({
    work: `the spring, let ${outlet}`,
    region: 'galilean-road' as const,
    before: () => connectSpring(preparedSpring(), outlet),
    done: (s: GameState) => (s.galilee.spring.stage = 'complete'),
    make: galilee,
    who: ['galilee-water-traveler'],
    from: 10,
  })),
  ...(['shade', 'breeze'] as const).map((site) => ({
    work: `a resting place in the ${site}`,
    region: 'roadside-farm' as const,
    before: () => arrangedShelter(chosenShelter(roadStart(), site)),
    done: (s: GameState) => (s.galilee.shelter.stage = 'complete'),
    make: galilee,
    who: ['galilee-resting-traveler-0', 'galilee-resting-traveler-1'],
    from: 7,
  })),
  {
    work: 'the account of the roof',
    region: 'gathering-house',
    before: () => edited(lanes(), (s) => (s.campaign.roof.stage = 'aftermath')),
    done: (s: GameState) => (s.campaign.roof.stage = 'complete'),
    make: everyday,
    who: ['everyday-house-company'],
    // In at the door of the one room.
    from: 5,
  },
  {
    work: 'the crossing to the cove',
    region: 'sheltered-cove',
    before: () => coveStart(),
    done: (s: GameState) => (s.lake.trail.stage = 'complete'),
    make: cove,
    who: ['cove-resting-company'],
    from: 14,
  },
  {
    work: 'the account of the storm',
    region: 'sheltered-cove',
    before: () => stormAftermath(),
    done: (s: GameState) => (s.lake.chapter.stage = 'complete'),
    make: cove,
    who: ['cove-resting-company'],
    from: 14,
  },
  {
    work: 'the way home',
    region: 'capernaum',
    before: () => edited(completedJourney(), (s) => (s.connection.home.reflection = null)),
    done: (s: GameState) => (s.connection.home.reflection = 'gratitude' as never),
    make: home,
    who: ['home-company-0', 'home-company-1'],
    from: 7,
  },
] as const;

/**
 * Those whom a finished piece of work brings were there in the frame it was finished in: on the
 * mended bench at the traveler's elbow, and at the door they had just come back to.
 */
it.each(finishes)(
  'finishing $work brings people to it on foot',
  async (f) => {
    engine = new NullEngine();
    engine.getCaps().maxVertexUniformVectors = 1024;
    const scene = new Scene(engine),
      library = new AssetLibrary(scene);
    await library.load(explorationAssets(f.region), () => {});
    const before = f.before();
    before.region = f.region;
    const after = edited(before, f.done),
      people = () => f.who.map((name) => scene.getTransformNodeByName(name)!);
    const layout = campaignLayout(f.region),
      grid = layout
        ? new WalkGrid(layoutObstacles(after), layout.terrain, layout.bounds.min, layout.bounds.max)
        : new WalkGrid(obstacles, isLand);

    // Found there on another day, or with motion reduced, they are simply there.
    const places = [false, true].map((still) => {
      const activity = f.make(library, scene, f.region, still ? before : after);
      activity.settings({ ...DEFAULT_SETTINGS, quality: 'high', reducedMotion: still });
      if (still) activity.update(before);
      activity.update(after);
      activity.tick(1 / 30, after.position);
      const at = people().map((p) => p.position.clone());
      for (const p of people()) {
        expect(p.isEnabled()).toBe(true);
        p.dispose();
      }
      return at;
    });
    places[1]!.forEach((p, i) => expect(distance(p, places[0]![i]!)).toBeLessThan(0.001));

    const activity = f.make(library, scene, f.region, before);
    activity.settings({ ...DEFAULT_SETTINGS, quality: 'high' });
    activity.update(before);
    activity.tick(1 / 30, after.position);
    for (const p of people()) expect(p.isEnabled()).toBe(false);
    activity.update(after);
    let last = people().map((p) => p.position.clone());
    last.forEach((p, i) => expect(distance(p, places[0]![i]!), f.who[i]).toBeGreaterThan(f.from));
    const [greeted] = people(),
      aside = { x: 0, z: 0 };
    for (let frame = 0; frame < 30 * 28; frame++) {
      // Greeted on the way, they stop and turn to the traveler, and then set off again.
      if (frame === 60) {
        Object.assign(aside, { x: greeted!.position.x + 2, z: greeted!.position.z });
        // As a drawn frame does.
        greeted!.computeWorldMatrix(true);
        activity.coming(f.who[0])!.answers(aside, 2);
      }
      activity.tick(1 / 30, after.position);
      if (frame >= 60 && frame < 119)
        expect(distance(greeted!.position, last[0]!), `at frame ${frame}`).toBe(0);
      if (frame === 118) expect(Math.sin(greeted!.rotation.y)).toBeLessThan(-0.95);
      people().forEach((p, i) => {
        expect(p.isEnabled()).toBe(true);
        expect(distance(p.position, last[i]!), `${f.who[i]} at frame ${frame}`).toBeLessThan(0.06);
        // Till they come to it, they are on ground anyone could walk; or beyond all that is,
        // on the open land behind the cove.
        if (distance(p.position, places[0]![i]!) > 2.2 && p.position.z < 12)
          expect(
            grid.walkable({ x: Math.round(p.position.x), z: Math.round(p.position.z) }),
            `${f.who[i]} at ${p.position.x.toFixed(1)}, ${p.position.z.toFixed(1)}`,
          ).toBe(true);
      });
      last = people().map((p) => p.position.clone());
      // Another look at the same journey does not send them back.
      if (frame === 40) activity.update(structuredClone(after));
    }
    last.forEach((p, i) => {
      expect(distance(p, places[0]![i]!), f.who[i]).toBeLessThan(0.001);
      expect(p.y).toBeCloseTo(places[0]![i]!.y, 5);
    });
    // Settled, nobody is still on the way.
    for (const name of f.who) expect(activity.coming(name)).toBeUndefined();
    library.dispose();
    scene.dispose();
  },
  60_000,
);

/**
 * The cord basket, its cord and the pouch by the nets were all there at once as the first chapter
 * was completed on the shore, in sight of whoever had completed it.
 */
it('has the shore’s things lying there before anyone has a use for them', async () => {
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  const scene = new Scene(engine),
    library = new AssetLibrary(scene);
  await library.load(explorationAssets('capernaum'), () => {});
  const activity = new LifeActivity(
    library,
    new Actor(library.instantiate('traveler', 'traveler')),
    'capernaum',
  );
  const lying = (state: GameState) => {
    activity.update(state);
    return scene.transformNodes
      .filter((node) => /^life-(?!resting)/.test(node.name) && !node.parent && node.isEnabled())
      .map((node) => node.name);
  };
  const things = ['pouch', 'bench_loose', 'pieces', 'cord-basket', 'cord'];
  expect(lying(newGame())).toEqual(things.map((id) => 'life-' + id));
  const complete = edited(newGame(), (s) => (s.episode.stage = 'complete'));
  expect(lying(complete)).toEqual(lying(newGame()));
  library.dispose();
}, 60_000);
