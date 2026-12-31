import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { isLand, obstacles } from '../../src/content/region';
import { explorationAssets } from '../../src/content/inventories';
import { WalkGrid } from '../../src/game/pathfinding';
import { Actor } from '../../src/scene/actors/actor';
import { VillageActivity } from '../../src/scene/actors/village';
import { AssetLibrary } from '../../src/scene/assets';
import { HarborPresentation } from '../../src/scene/harbor';
import { fallen } from '../../src/scene/loose-rope';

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
afterEach(() => engine.dispose());

/** Both loose ropes were drawn straight from point to point: a bent wire, and a bent stick. */
it('lays the shore’s two loose ropes in loops, on the ground they lie on', async () => {
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  const scene = new Scene(engine),
    library = new AssetLibrary(scene);
  await library.load([...explorationAssets('capernaum'), 'traveler'], () => {});
  new VillageActivity(
    library,
    scene,
    new WalkGrid(obstacles, isLand),
    new Actor(library.instantiate('traveler', 'traveler')),
    new Map(),
    [0, 1].map((i) => library.instantiate('boat', 'boat-' + i).root),
  );
  new HarborPresentation(scene, library);
  for (const name of ['loose-rope', 'landing-loose-rope']) {
    const mesh = scene.getMeshByName(name)!;
    const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
    // Drawn in many short lengths, where three or four had made it a bent wire.
    expect(mesh.getTotalVertices(), name).toBeGreaterThan(150);
    // Lying down, and long enough to be in the way.
    expect(minimum.y, name).toBeGreaterThan(-0.01);
    expect(maximum.y, name).toBeLessThan(0.17);
    expect(Vector3.Distance(minimum, maximum), name).toBeGreaterThan(1.2);
  }
  library.dispose();
}, 60_000);

it('turns no corner in a rope let fall', () => {
  const line = fallen(
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([x, z]) => new Vector3(x, 0, z)),
  );
  const ways = line.slice(1).map((p, i) => p.subtract(line[i]!).normalize());
  // Laid straight through the same four points, it turns square at two of them.
  for (const [i, way] of ways.slice(1).entries())
    expect(Vector3.Dot(way, ways[i]!)).toBeGreaterThan(Math.cos(Math.PI / 4));
});
