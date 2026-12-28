import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ROOF_ASSETS } from '../../src/content/assets';
import { houseLayout } from '../../src/content/campaign/layouts';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { ROOF_SCENES, type RoofSceneId } from '../../src/game/campaign/types';
import { DEFAULT_SETTINGS } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';
import type { Actor } from '../../src/scene/actors/actor';
import { NainRegion } from '../../src/scene/regions/nain';
import { RoofRegion } from '../../src/scene/regions/roof';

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

let engine: NullEngine, region: RoofRegion | NainRegion | undefined;
afterEach(() => {
  region?.dispose();
  region = undefined;
  engine?.dispose();
  vi.unstubAllGlobals();
});
const at = (id: RoofSceneId) => {
  const state = structuredClone(
    parseSave(JSON.parse(readFileSync('tests/fixtures/saves/v5-interrupted-roof.json', 'utf8')))
      .state,
  );
  state.campaign.roof.checkpoint = id;
  return state;
};
function studio() {
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  engine = new NullEngine();
  engine.getCaps().maxVertexUniformVectors = 1024;
  engine.getRenderingCanvas = () =>
    ({ clientWidth: 1440, clientHeight: 900, dataset: {} }) as unknown as HTMLCanvasElement;
  return engine;
}
async function open(quality: 'high' | 'low' = 'high') {
  studio();
  const roof = new RoofRegion(engine, at('house'), quality);
  region = roof;
  await roof.load(() => {});
  roof.applySettings({ ...DEFAULT_SETTINGS, quality });
  return roof;
}
const shadows = (view: unknown) => (name: string) =>
  (
    view as { stage: { contact: { casters: { node: { name: string }; length: number }[] } } }
  ).stage.contact.casters.find((c) => c.node.name === name);
const shown = (roof: RoofRegion) =>
  [...(roof as unknown as { actors: Map<string, Actor> }).actors].filter(([, a]) =>
    a.root.isEnabled(),
  );

/**
 * The account was staged in a bare earth-floored box on an empty lawn, though the traveler walks
 * into it from the paved and furnished gathering house, among the homes of Capernaum, and is
 * returned there after it.
 */
describe('The house the roof is dug through', () => {
  it('is the gathering house the traveler came in by, floor and furnishings', async () => {
    const roof = await open();
    expect(roof.scene.getMeshByName('house-floor')!.getTotalVertices()).toBeGreaterThan(1000);
    expect(roof.scene.getMeshByName('inhabited-room-textiles')).toBeTruthy();
    const stores = houseLayout.decor.filter((p) => ['lampstand', 'amphora'].includes(p.asset));
    expect(stores.length).toBeGreaterThanOrEqual(2);
    for (const p of stores)
      expect(
        roof.scene.transformNodes.some(
          (n) => Math.hypot(n.position.x - p.x, n.position.z - p.z) < 0.01,
        ),
        p.asset,
      ).toBe(true);
    // The lamp on the stand is lit, as it is in the room.
    expect(roof.scene.getMeshByName('fire-flames')).toBeTruthy();
    for (const p of [...stores, ...capernaumScenery['gathering-house']!])
      expect(ROOF_ASSETS, p.asset).toContain(p.asset);
  });

  it('stands among other homes, none of them between a shot and its people', async () => {
    const roof = await open();
    const homes = roof.scene.transformNodes.filter((n) =>
      /^house-scenery:house(_large)?$/.test(n.name),
    );
    expect(homes.length).toBeGreaterThanOrEqual(4);
    for (const id of ROOF_SCENES) {
      roof.update(at(id));
      const camera = roof.scene.activeCamera!;
      camera.getViewMatrix(true);
      const eye = camera.globalPosition;
      for (const [name, actor] of shown(roof)) {
        const to = actor.root.position;
        for (const home of homes) {
          const dx = to.x - eye.x,
            dz = to.z - eye.z;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((home.position.x - eye.x) * dx + (home.position.z - eye.z) * dz) /
                (dx * dx + dz * dz),
            ),
          );
          expect(
            Math.hypot(home.position.x - eye.x - dx * t, home.position.z - eye.z - dz * t),
            `${id}: ${home.name} before ${name}`,
          ).toBeGreaterThan(3);
        }
      }
    }
  });

  // Mark 2:2: "so that there was no more room, not even around the door".
  it('is full of listeners, who leave the floor the mat comes down to', async () => {
    const roof = await open();
    for (const id of ROOF_SCENES) {
      roof.update(at(id));
      const people = shown(roof).filter(([name]) => /listener|neighbor/.test(name));
      expect(people.length, id).toBeGreaterThanOrEqual(24);
      const seated = people.filter(([name]) => name.startsWith('floor-listener-'));
      for (const [name, actor] of seated) {
        const { x, y, z } = actor.root.position;
        expect(Math.abs(x) < 5.4 && Math.abs(z) < 5.4, `${id}: ${name} inside the walls`).toBe(
          true,
        );
        // Let down so the robe meets the floor, the legs under it.
        expect(y).toBeLessThan(-0.3);
        // From the roof on, the middle and the way from it to the door are clear.
        if (id !== 'house' && id !== 'bearers')
          expect(Math.abs(x) > 1.8 || z > 3.8, `${id}: ${name} off the mat`).toBe(true);
      }
      if (id === 'house')
        expect(seated.filter(([, a]) => Math.abs(a.root.position.x) < 1).length).toBe(4);
      const cast = shown(roof);
      for (let i = 0; i < cast.length; i++)
        for (let j = i + 1; j < cast.length; j++) {
          const [a, b] = [cast[i]![1].root.position, cast[j]![1].root.position];
          if (Math.abs(a.y - b.y) > 2) continue;
          expect(
            Math.hypot(a.x - b.x, a.z - b.z),
            `${id}: ${cast[i]![0]} and ${cast[j]![0]}`,
          ).toBeGreaterThan(0.7);
        }
    }
  });

  it('keeps half the crowd at the lower quality, on both sides of the room', async () => {
    const roof = await open('low');
    const seated = shown(roof).filter(([name]) => name.startsWith('floor-listener-'));
    expect(seated.length).toBe(6);
    roof.update(at('forgiven'));
    const xs = seated.map(([, a]) => a.root.position.x);
    expect(xs.filter((x) => x < 0).length).toBeGreaterThanOrEqual(2);
    expect(xs.filter((x) => x > 0).length).toBeGreaterThanOrEqual(2);
  });

  it('puts a shadow under everyone standing, and one the mat’s length under the man on it', async () => {
    const roof = await open('low');
    const casts = shadows(roof);
    roof.update(at('forgiven'));
    expect(casts('jesus')).toBeTruthy();
    expect(casts('neighbor-0')).toBeTruthy();
    expect(casts('patient')).toBeUndefined();
    expect(casts('lowered-mat')!.length).toBeGreaterThan(1.5);
    roof.update(at('amazement'));
    expect(casts('patient')).toBeTruthy();
  });
});

it('does the same at the gate of Nain, for the bier and the young man given back', async () => {
  const state = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v7-nain-checkpoint.json', 'utf8')),
  ).state;
  region = new NainRegion(studio(), state, 'low');
  await region.load(() => {});
  const casts = shadows(region);
  expect(casts('jesus')).toBeTruthy();
  expect(casts('son')).toBeUndefined();
  expect(casts('procession-frame')!.length).toBeGreaterThan(1.5);
  const after = structuredClone(state);
  after.road.chapter.checkpoint = 'wonder';
  region.update(after);
  expect(casts('son')).toBeTruthy();
});
