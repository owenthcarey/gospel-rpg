import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { roadLayouts } from '../../src/content/road/layouts';
import { pathDistance } from '../../src/content/terrain';
import type { PathSegment } from '../../src/content/ways';
import { DEFAULT_SETTINGS, type GameState } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import { WAYS, departureEdge } from '../../src/scene/regions/departure';
import { LakeRegion, SHORE_WAYS } from '../../src/scene/regions/lake';
import { NainRegion, TOWN_WAYS } from '../../src/scene/regions/nain';
import { HOUSE_LANES, RoofRegion } from '../../src/scene/regions/roof';
import { StormRegion } from '../../src/scene/regions/storm';
import { stormStart } from '../helpers/lake';

vi.mock('@babylonjs/core/Loading/sceneLoader', async (original) => {
  const actual = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return {
    ...actual,
    LoadAssetContainerAsync: (
      source: string,
      scene: import('@babylonjs/core/scene').Scene,
      options?: import('@babylonjs/core/Loading/sceneLoader').LoadAssetContainerOptions,
    ) =>
      actual.LoadAssetContainerAsync(
        new Uint8Array(readFileSync('public/assets/models/' + source.split('/').at(-1))),
        scene,
        { ...options, pluginExtension: '.glb' },
      ),
  };
});

type Account = LakeRegion | RoofRegion | NainRegion | StormRegion;
let engine: NullEngine | undefined, region: Account | undefined;
afterEach(() => {
  region?.dispose();
  region = undefined;
  engine?.dispose();
  vi.unstubAllGlobals();
});
const walked = () =>
  parseSave(JSON.parse(readFileSync('tests/fixtures/saves/v7-road-complete.json', 'utf8'))).state;
/** An account as it stands at the highest quality, and every plant that grows in it. */
async function plants(
  open: new (engine: NullEngine, state: GameState) => Account,
): Promise<{ scene: Scene; grown: { x: number; y: number; z: number }[] }> {
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  engine.getRenderingCanvas = () =>
    ({ clientWidth: 1440, clientHeight: 900, dataset: {} }) as unknown as HTMLCanvasElement;
  const state = open === StormRegion ? stormStart() : walked();
  region = new open(engine, state);
  await region.load(() => {});
  region.applySettings({ ...DEFAULT_SETTINGS, quality: 'high' });
  const grown = region.scene.meshes
    .filter((m): m is Mesh => m.name.startsWith('ground-cover-') && 'thinInstanceCount' in m)
    .flatMap((m) => m.thinInstanceGetWorldMatrices().map((at) => at.getTranslation()));
  return { scene: region.scene, grown };
}
/** The blocks of open ground, 8 m a side, with next to nothing growing on them. */
function bare(
  grown: readonly { x: number; z: number }[],
  ways: readonly PathSegment[],
  from: { x: number; z: number },
  to: { x: number; z: number },
  built: (p: { x: number; z: number }) => boolean,
): string[] {
  const found: string[] = [];
  for (let x = from.x; x < to.x; x += 8)
    for (let z = from.z; z < to.z; z += 8) {
      let open = 0;
      for (let i = 0.5; i < 8; i++)
        for (let j = 0.5; j < 8; j++) {
          const p = { x: x + i, z: z + j };
          if (pathDistance(p, ways) >= 0.9 && !built(p)) open++;
        }
      const here = grown.filter((p) => p.x >= x && p.x < x + 8 && p.z >= z && p.z < z + 8);
      if (open >= 20 && here.length < open * 0.04) found.push(`${x},${z}`);
    }
  return found;
}

/**
 * The traveler walks among grass and flowers; in the accounts they stopped short of the town at
 * Nain, and on a straight line behind the homes of the other two, with flat paint beyond.
 */
describe('The grass in the accounts', () => {
  it('grows before Nain and within it, and none in its walls, its gate or its houses', async () => {
    const { grown } = await plants(NainRegion);
    const town = roadLayouts['nain-gate'],
      north = 6 - town.decor.find((d) => d.asset === 'town_gate')!.z;
    const floors = town.floors!.map((f) => ({ ...f, z: f.z + north }));
    const homes = town.decor.filter((d) => d.asset.startsWith('house'));
    const built = (p: { x: number; z: number }) =>
      homes.some((h) => Math.hypot(p.x - h.x, p.z - h.z - north) < 3.6) ||
      floors.some((f) => Math.hypot(p.x - f.x, p.z - f.z) < f.radius + 0.6);
    expect(bare(grown, TOWN_WAYS, { x: -24, z: -21 }, { x: 24, z: 27 }, built)).toEqual([]);
    for (const d of town.decor) {
      // Half the breadth and depth of what stands there, over the ground.
      const half = d.asset.startsWith('house')
        ? [2, 2]
        : d.asset === 'low_wall'
          ? d.rotation
            ? [0.3, 1.5]
            : [1.5, 0.3]
          : d.asset === 'town_gate'
            ? [5, 1]
            : undefined;
      if (!half) continue;
      const inside = grown.filter(
        (p) => Math.abs(p.x - d.x) < half[0]! && Math.abs(p.z - d.z - north) < half[1]!,
      );
      expect(inside, `${d.asset} ${d.x},${d.z}`).toEqual([]);
    }
  }, 60_000);
  it('grows all about the house the roof is dug through, and up the land beyond', async () => {
    const { grown } = await plants(RoofRegion);
    const built = (p: { x: number; z: number }) =>
      (Math.abs(p.x) < 6.8 && Math.abs(p.z) < 6.8) || (Math.abs(p.x) < 17 && p.z > 10 && p.z < 18);
    expect(bare(grown, HOUSE_LANES, { x: -24, z: -24 }, { x: 24, z: 24 }, built)).toEqual([]);
    // Level where the ground is, and risen with the land past it.
    const level = grown.filter((p) => Math.abs(p.x) < 18 && Math.abs(p.z) < 18);
    for (const p of level) expect(p.y).toBeCloseTo(-0.01, 3);
    expect(Math.max(...grown.map((p) => p.y))).toBeGreaterThan(1);
    expect(Math.min(...grown.map((p) => p.y))).toBeGreaterThan(-0.05);
  }, 60_000);
  it('grows among the homes on the lake shore and past the last of them', async () => {
    const { grown } = await plants(LakeRegion);
    const built = (p: { x: number; z: number }) =>
      p.x > -16 || (p.x > -32 && p.x < -17 && p.z > -14 && p.z < 17);
    expect(bare(grown, SHORE_WAYS, { x: -48, z: -22 }, { x: -16, z: 26 }, built)).toEqual([]);
    // None on the sand.
    expect(grown.filter((p) => p.x > -15)).toEqual([]);
  }, 60_000);
  /** The cove is thick with grass to walk in; the boats put out from a bare one. */
  it('grows on the shore the boats put out from, and goes with it', async () => {
    const { scene, grown } = await plants(StormRegion);
    const built = (p: { x: number; z: number }) =>
      p.z < departureEdge(p.x) + 1.6 ||
      Math.hypot(p.x + 13.5, p.z - 11) < 2.4 ||
      Math.hypot(p.x - 17, p.z) < 4;
    expect(bare(grown, WAYS, { x: -32, z: 0 }, { x: 24, z: 40 }, built)).toEqual([]);
    expect(grown.filter((p) => p.z < departureEdge(p.x) + 1)).toEqual([]);
    const shore = scene.getTransformNodeByName('departure-shore')!;
    for (const mesh of scene.meshes.filter((m) => m.name.startsWith('ground-cover-')))
      expect(mesh.parent, mesh.name).toBe(shore);
  }, 60_000);
});
