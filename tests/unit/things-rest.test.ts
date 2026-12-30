import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AssetId } from '../../src/content/assets';
import { campaignLayout, type Decor } from '../../src/content/campaign/layouts';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { explorationAssets } from '../../src/content/inventories';
import { props } from '../../src/content/region';
import type { ExplorationRegion } from '../../src/game/campaign/types';
import { WalkGrid } from '../../src/game/pathfinding';
import { newGame } from '../../src/game/types';
import { Actor } from '../../src/scene/actors/actor';
import { LifeActivity } from '../../src/scene/actors/life';
import { NeighborhoodActivity } from '../../src/scene/actors/neighborhood';
import { VillageActivity } from '../../src/scene/actors/village';
import { AssetLibrary } from '../../src/scene/assets';
import { HarborPresentation } from '../../src/scene/harbor';
import { modelPieces, type Piece } from '../helpers/pieces';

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
afterEach(() => engine?.dispose());

type Point = Piece['points'][number];
interface Thing {
  name: string;
  pieces: Point[][][];
}

const stand = (
  name: string,
  asset: AssetId,
  at: { x: number; y?: number; z: number; rotation?: number },
  scale: { x: number; y: number; z: number },
): Thing => {
  const cos = Math.cos(at.rotation ?? 0),
    sin = Math.sin(at.rotation ?? 0);
  return {
    name,
    pieces: modelPieces(asset).map((piece) =>
      piece.triangles.map((t) =>
        t.map((p): Point => {
          const x = p[0] * scale.x,
            z = p[2] * scale.z;
          return [at.x + x * cos + z * sin, p[1] * scale.y + (at.y ?? 0), at.z - x * sin + z * cos];
        }),
      ),
    ),
  };
};
const scenery = (list: readonly Decor[]) =>
  list
    .filter((p) => !p.cutaway && p.asset !== 'door_awning')
    .map((p, i) =>
      stand(
        `${p.asset} ${i}`,
        p.asset,
        p,
        ((s) => ({ x: s * (p.scaleX ?? 1), y: s, z: s }))(p.scale ?? 1),
      ),
    );

/** The things a story sets out, read from the running scene's own code. */
async function storyThings(
  region: ExplorationRegion,
  make: (library: AssetLibrary, scene: Scene) => void,
) {
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  const scene = new Scene(engine),
    library = new AssetLibrary(scene);
  await library.load([...new Set([...explorationAssets(region), 'traveler' as const])], () => {});
  const made: { asset: AssetId; root: TransformNode }[] = [];
  const instantiate = library.instantiate.bind(library);
  library.instantiate = (asset, ...rest) => {
    const model = instantiate(asset, ...rest);
    made.push({ asset, root: model.root });
    return model;
  };
  make(library, scene);
  return (names: readonly string[]) =>
    names.map((name) => {
      const { asset, root } = made.find((m) => m.root.name === name)!;
      const { x, y, z } = root.position;
      return stand(name, asset, { x, y, z, rotation: root.rotation.y }, root.scaling);
    });
}
const points = (thing: Thing) => thing.pieces.flat(2);

/** How far the lowest of a thing is above what lies under it, or the ground. */
function floating(thing: Thing, others: readonly Thing[]): number {
  const low = Math.min(...points(thing).map((p) => p[1]));
  const foot = points(thing).filter((p) => p[1] < low + 0.015);
  const middle = [0, 2].map((k) => foot.reduce((sum, p) => sum + p[k]!, 0) / foot.length);
  let under = 0;
  // A little to each side as well: a roll lies across the crack between two boards.
  for (const p of foot.flatMap((p) =>
    [-0.03, 0, 0.03].map((d) => [p[0] + d, p[1], p[2] + d] as const),
  )) {
    // Just in from the edge of its foot.
    const x = middle[0]! + (p[0] - middle[0]!) * 0.8,
      z = middle[1]! + (p[2] - middle[1]!) * 0.8;
    for (const [a, b, c] of others.flatMap((o) => o.pieces.flat())) {
      const area = (b![2] - c![2]) * (a![0] - c![0]) + (c![0] - b![0]) * (a![2] - c![2]);
      if (Math.abs(area) < 1e-9) continue;
      const u = ((b![2] - c![2]) * (x - c![0]) + (c![0] - b![0]) * (z - c![2])) / area,
        v = ((c![2] - a![2]) * (x - c![0]) + (a![0] - c![0]) * (z - c![2])) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = u * a![1] + v * b![1] + (1 - u - v) * c![1];
      if (y < low + 0.02) under = Math.max(under, y);
    }
  }
  return low - under;
}

/** Whether two things take up the same space, by the boxes round their pieces. */
function shared(one: Thing, other: Thing): boolean {
  const box = (piece: Point[][]) =>
    ([0, 1, 2] as const).map((k) => {
      const at = piece.flat().map((p) => p[k]);
      return [Math.min(...at) + 0.012, Math.max(...at) - 0.012] as const;
    });
  const theirs = other.pieces.map(box);
  return one.pieces
    .map(box)
    .some((a) =>
      theirs.some((b) => a.every(([low, high], k) => low < b[k]![1] && high > b[k]![0])),
    );
}

/**
 * Things set down by hand hung over what carries them: the bread and jug three centimeters above
 * the table and the shelf, a folded net a hand's breadth above the path. In the bakehouse the jug
 * stood inside a rolled mat, and a basket inside the shelf's own jars.
 */
describe('Things rest on what carries them', () => {
  const home = (region: ExplorationRegion) =>
    scenery([...campaignLayout(region)!.decor, ...(capernaumScenery[region] ?? [])]);

  it.each(['gathering-house', 'bakehouse', 'roadside-farm'] as const)(
    'in the furnishing of %s',
    (region) => {
      const all = home(region);
      const raised = all.filter((t) => Math.min(...points(t).map((p) => p[1])) > 0.05);
      expect(raised.length).toBeGreaterThan(1);
      for (const thing of raised) {
        const others = all.filter((o) => o !== thing);
        expect(floating(thing, others), thing.name).toBeLessThan(0.008);
        for (const other of others)
          expect(shared(thing, other), `${thing.name} in ${other.name}`).toBe(false);
      }
    },
  );

  it('on the bakehouse’s shelves and tables', async () => {
    for (const set of [false, true]) {
      const things = await storyThings('bakehouse', (library) => {
        const s = newGame();
        s.region = 'bakehouse';
        s.campaign.table.location = 'bakehouse';
        if (set) s.campaign.table.delivered = ['bread', 'water'];
        new NeighborhoodActivity(
          library,
          new Map(),
          () => new WalkGrid([]),
          () => {},
          'bakehouse',
        ).update(s);
      });
      const all = home('bakehouse');
      for (const thing of things(
        set ? ['table-bread', 'table-water'] : ['shelf-bread', 'shelf-jug'],
      )) {
        expect(floating(thing, all), thing.name).toBeLessThan(0.008);
        for (const other of all)
          expect(shared(thing, other), `${thing.name} in ${other.name}`).toBe(false);
      }
      engine.dispose();
    }
  });

  it('along the shore', async () => {
    const boats = props.filter((p) => p.asset === 'boat');
    const things = await storyThings('capernaum', (library, scene) => {
      const player = new Actor(library.instantiate('traveler', 'player'));
      const grid = new WalkGrid([]);
      new VillageActivity(
        library,
        scene,
        grid,
        player,
        new Map(),
        boats.map((_, i) => library.instantiate('boat', 'boat-' + i).root),
      );
      new LifeActivity(library, player, 'capernaum');
      new HarborPresentation(scene, library).update(newGame().harbor);
    });
    const crates = scenery(props.filter((p) => p.asset === 'crate') as Decor[]);
    const loads = things(['delivered-bread', 'delivered-net', 'rack-net', 'life-pouch']);
    for (const thing of loads) expect(floating(thing, crates), thing.name).toBeLessThan(0.012);
    const landing = things(['working-net-cargo', 'working-jar-cargo']);
    for (const thing of landing)
      expect(Math.min(...points(thing).map((p) => p[1])), thing.name).toBeLessThan(0.092);
  });
});
