import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { compositionArea } from '../../src/game/presence';
import { STORM_SCENES, type StormScene } from '../../src/game/lake/types';
import { transition } from '../../src/game/quest';
import { DEFAULT_SETTINGS } from '../../src/game/types';
import { REEDS_OUT, bankReach } from '../../src/content/lake/coast';
import { WATER_LEVEL, departureEdge } from '../../src/scene/regions/departure';
import { StormRegion } from '../../src/scene/regions/storm';
import type { Wake } from '../../src/scene/environment/wake';
import type { WaterPresentation } from '../../src/scene/presentation/water';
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

let engine: NullEngine, region: StormRegion, now: number;
let state = stormStart();
const settings = { ...DEFAULT_SETTINGS, quality: 'high' as const };
/** Play the scene on for `seconds`, as its frames would. */
const play = (seconds: number, each?: () => void) => {
  for (let k = 0; k < seconds * 10; k++) {
    now += 100;
    region.renderFrame();
    each?.();
  }
};
const on = (checkpoint: StormScene) => {
  state = transition(state, { type: 'storm-next', checkpoint });
  region.update(state);
};
const shore = () => region.scene.getTransformNodeByName('departure-shore')!;
const crowd = () =>
  region.scene.transformNodes.filter(
    (n) => /^departure-neighbor-\d+$/.test(n.name) && n.isEnabled(),
  );
const setup = async (
  width: number,
  height: number,
  panel: Parameters<typeof compositionArea>[2],
) => {
  engine = new NullEngine({
    renderWidth: width,
    renderHeight: height,
    textureSize: 512,
    deterministicLockstep: false,
    lockstepMaxSteps: 1,
  });
  engine.getCaps().maxVertexUniformVectors = 1024;
  const canvas = { clientWidth: width, clientHeight: height, dataset: {} };
  engine.getRenderingCanvas = () => canvas as unknown as HTMLCanvasElement;
  state = stormStart();
  region = new StormRegion(engine, state);
  region.setReadingBounds(panel);
  await region.load(() => {});
  region.applySettings({ ...settings, reducedMotion: false });
  region.setPaused(false);
};
beforeEach(() => {
  now = 1000;
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('performance', { now: () => now });
});
afterEach(() => {
  region.dispose();
  engine.dispose();
  vi.unstubAllGlobals();
});
const DESKTOP = { left: 700, right: 1254, top: 90, bottom: 672 };

/**
 * The scene's text has the boats leave the shore, the shore recede and its last strip lie in the
 * distance, and Mark has them leave the multitude; the boats lay on open water with three rocks.
 */
describe('The shore the boats leave in Peace, be still', () => {
  it('leaves the boats’ wakes behind with it, until the wind rises', async () => {
    await setup(1280, 720, DESKTOP);
    const { wakes } = region as unknown as { wakes: Wake[] };
    const lying = () => wakes.map(({ mesh }) => mesh.thinInstanceCount);
    on('evening');
    play(2);
    // His boat and both of the others, each with strokes to either side.
    for (const strokes of lying()) expect(strokes).toBeGreaterThan(4);
    // They keep their place on the lake, and so go with the shore while the boats stay in view.
    for (const { mesh } of wakes) expect(mesh.position.z).toBeCloseTo(shore().position.z, 5);
    // The shore all but stands once it has fallen back, and the water closes.
    play(8);
    expect(lying()).toEqual([0, 0, 0]);
    on('boats');
    play(2.5);
    expect(lying()).toEqual([0, 0, 0]);
  });
  it('has shallows and foam along its edge that fall back with it', async () => {
    await setup(1280, 720, DESKTOP);
    const { water } = region as unknown as { water: WaterPresentation };
    const behind = vi.spyOn(water, 'setBehind');
    on('evening');
    play(1);
    const near = behind.mock.lastCall![0];
    expect(near).toBeCloseTo(shore().position.z - bankReach(WATER_LEVEL), 9);
    on('boats');
    play(5);
    expect(behind.mock.lastCall![0]).toBeCloseTo(shore().position.z - bankReach(WATER_LEVEL), 9);
    expect(behind.mock.lastCall![0]).toBeGreaterThan(near + 8);
    // The shader draws the edge the ground is built to.
    const source = readFileSync('src/scene/presentation/water.ts', 'utf8');
    const edge = source.match(/behind \+ (.*) - p\.y\)/)![1]!;
    for (const x of [-30, -7, 0, 11, 40]) {
      const drawn = new Function('p', 'sin', `return ${edge}`)({ x }, Math.sin) as number;
      expect(drawn).toBeCloseTo(departureEdge(x), 9);
    }
    // Its reeds stand in those shallows, bedded just under the water.
    const beds = region.scene.transformNodes.filter((n) => n.name === 'departure:reed_bank');
    expect(beds).toHaveLength(2);
    for (const { position } of beds) {
      const out = departureEdge(position.x) - bankReach(WATER_LEVEL) - position.z;
      expect(out).toBeCloseTo(REEDS_OUT, 9);
      expect(position.y).toBeLessThan(WATER_LEVEL);
    }
  });

  it('rings every boat at rest on calm water, and none while the wind blows', async () => {
    await setup(1280, 720, DESKTOP);
    const { water } = region as unknown as { water: WaterPresentation };
    const rings = vi.spyOn(water, 'setRipples');
    const strengths = () => rings.mock.lastCall![0].map(({ strength }) => strength);
    for (const id of STORM_SCENES) {
      play(12);
      const seen = strengths();
      expect(seen, id).toHaveLength(3);
      for (const strength of seen)
        if (id === 'storm' || id === 'waking') expect(strength, id).toBeLessThan(0.05);
        else expect(strength, id).toBeGreaterThan(0.3);
      on(id);
    }
  });
  it('shows no wake with motion paused', async () => {
    await setup(1280, 720, DESKTOP);
    on('evening');
    play(2);
    region.applySettings({ ...settings, reducedMotion: true });
    play(1);
    for (const { mesh } of (region as unknown as { wakes: Wake[] }).wakes)
      expect(mesh.isEnabled()).toBe(false);
  });
  it('falls back behind them without a jump, and lies far off from the storm on', async () => {
    await setup(1280, 720, DESKTOP);
    play(1);
    const evening = shore().position.z;
    expect(shore().isEnabled()).toBe(true);
    // Behind the sterns of the boats that follow, and close by.
    for (const i of [0, 1]) {
      const boat = region.scene.getTransformNodeByName('other-small-boat-' + i)!;
      expect(evening).toBeGreaterThan(boat.position.z + 2);
    }
    expect(evening).toBeLessThan(16);
    let last = evening;
    const watch = () => {
      const z = shore().position.z;
      expect(z).toBeGreaterThanOrEqual(last);
      expect(z - last).toBeLessThan(0.7);
      last = z;
    };
    on('evening');
    play(6, watch);
    expect(last).toBeGreaterThan(evening + 8);
    on('boats');
    play(6, watch);
    const far = last;
    expect(far).toBeGreaterThan(evening + 20);
    for (const id of STORM_SCENES.slice(2, -1)) {
      on(id);
      play(1, watch);
      expect(last, id).toBe(far);
    }
  });

  it('is there at once with motion reduced, and holds still', async () => {
    await setup(1280, 720, DESKTOP);
    region.applySettings({ ...settings, reducedMotion: true });
    on('evening');
    play(0.1);
    const at = shore().position.z;
    play(3);
    expect(shore().position.z).toBe(at);
    on('boats');
    play(0.1);
    const far = shore().position.z;
    expect(far).toBeGreaterThan(at + 8);
    play(3);
    expect(shore().position.z).toBe(far);
  });

  // "The distant boats and a faint shoreline are visible again", and the cove's colors "return at
  // the edge of the frame": the text describes both to those who cannot see the picture.
  it('comes back into view with the calm, as the scenes describe', async () => {
    await setup(1280, 720, DESKTOP);
    region.applySettings({ ...settings, reducedMotion: true });
    /** Whether the water's edge, over the breadth clear of the text, shows below the top. */
    const seen = () => {
      const z = shore().position.z;
      return Array.from({ length: 61 }, (_, i) => i - 40).some((x) => {
        const p = Vector3.Project(
          new Vector3(x, 0, z + departureEdge(x)),
          Matrix.Identity(),
          region.scene.getTransformMatrix(),
          region.scene.activeCamera!.viewport.toGlobal(1280, 720),
        );
        return p.x > 0 && p.x < 1280 && p.y > 8 && p.y < DESKTOP.top;
      });
    };
    for (const id of STORM_SCENES) {
      play(0.2);
      expect(seen(), id).toBe(['evening', 'boats', 'calm', 'question'].includes(id));
      on(id);
    }
  });

  // Mark 4:36: "Leaving the multitude, they took him with them".
  it.each([
    ['a desktop window', 1280, 720, DESKTOP],
    ['a phone', 390, 844, { left: 10, right: 380, top: 386, bottom: 850 }],
  ] as const)('shows the multitude on it in %s, apart from each other', async (_, w, h, panel) => {
    await setup(w, h, panel);
    region.applySettings({ ...settings, reducedMotion: true });
    for (const id of ['evening', 'boats'] as const) {
      if (id === 'boats') on('evening');
      play(0.2);
      const people = crowd();
      expect(people.length).toBeGreaterThanOrEqual(12);
      const at = people.map((n) => n.computeWorldMatrix(true) && n.getAbsolutePosition().clone());
      for (const [i, a] of at.entries())
        for (const b of at.slice(i + 1)) expect(Vector3.Distance(a, b)).toBeGreaterThan(0.6);
      const seen = at.filter((p) => {
        const [head, foot] = [1.7, 0].map((y) =>
          Vector3.Project(
            p.add(new Vector3(0, y, 0)),
            Matrix.Identity(),
            region.scene.getTransformMatrix(),
            region.scene.activeCamera!.viewport.toGlobal(w, h),
          ),
        );
        // Below a phone's bar and above its text, or left of the text on a desktop.
        const clear = w < 480 ? foot!.y < panel.top : head!.x < panel.left;
        return clear && head!.y > (w < 480 ? 74 : 0) && head!.x > 0 && head!.x < w;
      });
      expect(seen.length, `${id}: heads in view`).toBeGreaterThanOrEqual(8);
    }
  });
});
