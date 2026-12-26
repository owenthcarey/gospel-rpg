import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TitleView } from '../../src/scene/regions/title';
import { StageEnvironment } from '../../src/scene/environment/stage';
import { WaterPresentation } from '../../src/scene/presentation/water';
import { DEFAULT_SETTINGS, newGame } from '../../src/game/types';
import { GameRuntime } from '../../src/scene/runtime';
import * as worlds from '../../src/scene/world';

let engine: NullEngine;
afterEach(() => {
  try {
    engine?.dispose();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

function studio(
  size?: { width: number; height: number },
  box?: () => { left: number; right: number } | undefined,
) {
  engine = size
    ? new NullEngine({
        renderWidth: size.width,
        renderHeight: size.height,
        textureSize: 512,
        deterministicLockstep: false,
        lockstepMaxSteps: 4,
      })
    : new NullEngine();
  const document = { hidden: false, removeEventListener: vi.fn() };
  vi.stubGlobal('document', document);
  let now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  // Advance the actual title's frame logic without rendering thousands of GPU frames
  // or recalculating unrelated procedural waves and particles.
  vi.spyOn(Scene.prototype, 'render').mockImplementation(() => {});
  vi.spyOn(StageEnvironment.prototype, 'tick').mockImplementation(() => {});
  vi.spyOn(WaterPresentation.prototype, 'tick').mockImplementation(() => {});
  const view = new TitleView(engine, 'high', box);
  view.applySettings({ ...DEFAULT_SETTINGS, quality: 'low' });
  const boats = view.scene.transformNodes.filter((node) => node.name === 'title-boat');
  expect(boats).toHaveLength(2);
  const frame = (elapsed = 100) => {
    now += elapsed;
    view.renderFrame();
  };
  view.renderFrame();
  return { view, boats, frame, document };
}

function runtimeStudio() {
  engine = new NullEngine();
  const canvas = { dataset: {} as Record<string, string>, setAttribute: vi.fn() };
  vi.stubGlobal('window', { removeEventListener: vi.fn() });
  vi.stubGlobal('document', { hidden: false, removeEventListener: vi.fn() });
  vi.spyOn(engine, 'getRenderingCanvas').mockReturnValue({
    removeAttribute(name: string) {
      if (name === 'data-title') delete canvas.dataset.title;
    },
  } as HTMLCanvasElement);
  // Exercise the actual scene-ownership methods with Babylon's nonrendering engine;
  // constructing a second WebGL engine is unrelated to the title-loading races.
  const runtime = Object.assign(Object.create(GameRuntime.prototype), {
    engine,
    canvas,
    settings: { ...DEFAULT_SETTINGS, quality: 'low' },
    paused: true,
    resize: () => {},
  }) as GameRuntime;
  return { runtime, canvas };
}

function pendingReady() {
  let finish!: () => void;
  const ready = new Promise<void>((resolve) => (finish = resolve));
  const loading = vi.spyOn(TitleView.prototype, 'load').mockReturnValue(ready);
  return { finish, loading };
}

describe('welcome scene', () => {
  it.each([
    { renderer: 'Metal', quality: 'low' as const },
    { renderer: 'SwiftShader', quality: 'high' as const },
  ])(
    'starts a $quality welcome on $renderer without a full-size shadow allocation',
    ({ renderer, quality }) => {
      engine = new NullEngine();
      Object.assign(engine, { getGlInfo: () => ({ renderer }) });
      const targets = vi.spyOn(engine, 'createRenderTargetTexture');
      const view = new TitleView(engine, quality);
      try {
        expect(targets.mock.calls.length).toBeGreaterThan(0);
        for (const [size] of targets.mock.calls)
          expect(
            typeof size === 'number' ? size : Math.max(size.width, size.height),
          ).toBeLessThanOrEqual(16);
        expect(view.scene.shadowsEnabled).toBe(false);
        expect(view.scene.transformNodes.filter((node) => node.name === 'title-boat')).toHaveLength(
          2,
        );
      } finally {
        view.dispose();
      }
    },
  );

  it('lets no lake show through the far hills, wherever the view sways', () => {
    const { view } = studio();
    const scene = view.scene;
    const camera = scene.getCameraByName('title-camera') as ArcRotateCamera;
    const hills = scene.getMeshByName('horizon-rings')!;
    expect(hills).toBeTruthy();
    const seen: string[] = [];
    for (const [alpha, beta] of [
      [Math.PI, 1.4],
      [Math.PI - 0.035, 1.412],
      [Math.PI + 0.035, 1.388],
    ] as const) {
      camera.alpha = alpha;
      camera.beta = beta;
      camera.getViewMatrix(true);
      const eye = camera.position.clone();
      const forward = camera.getTarget().subtract(eye).normalize();
      // Lake beyond the first ring (150 m about x = 30), inside the 380 m sheet laid to x = 340.
      for (let x = 182; x <= 338; x += 4)
        for (let z = -150; z <= 150; z += 3) {
          const point = new Vector3(x, -0.12, z);
          const toward = point.subtract(eye);
          const distance = toward.length();
          const ray = new Ray(eye, toward.normalize(), distance);
          // Only what lies within the view's width matters: the title is shown wide.
          if (Vector3.Dot(ray.direction, forward) < Math.cos(0.72)) continue;
          const hit = ray.intersectsMesh(hills as Mesh);
          if (!hit.hit || hit.distance > distance - 0.05)
            seen.push(`${x},${z} @${alpha.toFixed(3)}`);
        }
    }
    expect(seen.slice(0, 6), `${seen.length} points of lake in view`).toEqual([]);
  });

  it('retains both boats in the original composition throughout a half-hour idle session', () => {
    const { view, boats, frame } = studio();
    const homes = boats.map((boat) => boat.position.clone());
    let traveled = 0;
    let previous = homes[0]!.x;
    for (let tick = 0; tick < 18_000; tick++) {
      frame();
      const distance = Math.abs(boats[0]!.position.x - previous);
      expect(distance).toBeLessThanOrEqual(0.012 + 1e-8);
      traveled += distance;
      previous = boats[0]!.position.x;
      if (tick % 600 === 0) {
        boats.forEach((boat, index) => {
          expect(Math.abs(boat.position.x - homes[index]!.x)).toBeLessThanOrEqual(1.5);
          expect(boat.position.z).toBe(homes[index]!.z);
          expect(Math.abs(boat.position.y)).toBeLessThanOrEqual(0.06);
        });
      }
    }
    expect(traveled).toBeGreaterThan(100);
    expect(view.scene.isDisposed).toBe(false);
    expect(engine.scenes).toHaveLength(1);
  });

  it.each([
    [712, 1138],
    [768, 1024],
    [820, 1180],
    [1024, 1366],
  ])('sails both boats beside the box on an upright %i×%i tablet', (width, height) => {
    const { view, boats, frame } = studio({ width, height });
    const camera = view.scene.activeCamera!;
    for (let tick = 0; tick < 3000; tick++) {
      frame();
      if (tick % 50) continue;
      const seen = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
      const [near, far] = boats.map(
        (boat) => (Vector3.TransformCoordinates(boat.position, seen).x + 1) / 2,
      );
      // The box is 410px wide, in the middle; each hull's middle keeps to the water beside it.
      const edge = 205 / width;
      expect(near).toBeGreaterThan(0.5 + edge);
      expect(near).toBeLessThan(0.92);
      expect(far).toBeGreaterThan(0.05);
      expect(far).toBeLessThan(0.5 - edge);
    }
  });

  it.each([
    // The welcome box as it stands at each of these sizes, and the sides the boats have for sailing.
    { width: 1280, height: 720, left: 416, right: 864, far: 'left' },
    { width: 1024, height: 768, left: 288, right: 736, far: 'left' },
    { width: 2200, height: 640, left: 876, right: 1324, far: 'left' },
    { width: 960, height: 640, left: 58, right: 470, far: 'right' },
  ])(
    'sails both boats clear of the welcome box at $width by $height',
    ({ width, height, left, right, far }) => {
      const at = { left: left / width, right: right / width };
      let standing: typeof at | undefined = at;
      const { view, boats, frame } = studio({ width, height }, () => standing);
      const camera = view.scene.activeCamera!;
      const across = (boat: (typeof boats)[number]) => {
        boat.computeWorldMatrix(true);
        const matrix = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
        const xs = boat.getChildMeshes().flatMap((mesh) => {
          mesh.computeWorldMatrix(true);
          return mesh
            .getBoundingInfo()
            .boundingBox.vectorsWorld.map(
              (corner) => (Vector3.TransformCoordinates(corner, matrix).x + 1) / 2,
            );
        });
        return { from: Math.min(...xs), to: Math.max(...xs) };
      };
      const clear = () => {
        const near = across(boats[0]!),
          distant = across(boats[1]!);
        expect(near.from).toBeGreaterThan(at.right);
        expect(near.to).toBeLessThan(1);
        if (far === 'left') {
          expect(distant.to).toBeLessThan(at.left);
          expect(distant.from).toBeGreaterThan(0);
        } else {
          expect(distant.from).toBeGreaterThan(at.right);
          expect(distant.to < near.from || distant.from > near.to).toBe(true);
        }
      };
      for (let k = 0; k < 900; k++) {
        frame();
        if (k % 30 === 0) clear();
      }
      // A window opened in the box's place leaves them where they are.
      standing = undefined;
      for (let k = 0; k < 20; k++) frame();
      clear();
    },
  );

  it('holds the live pose while paused, hidden or reduced and resumes without catching up', () => {
    const { view, boats, frame, document } = studio();
    for (let tick = 0; tick < 30; tick++) frame();
    const pose = () =>
      boats.map((boat) => ({
        position: boat.position.asArray(),
        rotation: boat.rotation.asArray(),
      }));
    const before = pose();
    view.setPaused(true);
    frame(60_000);
    expect(pose()).toEqual(before);
    view.setPaused(false);
    document.hidden = true;
    frame(60_000);
    document.hidden = false;
    frame(60_000);
    expect(pose()).toEqual(before);
    view.applySettings({ ...DEFAULT_SETTINGS, quality: 'low', reducedMotion: true });
    frame(60_000);
    expect(pose()).toEqual(before);
    view.applySettings({ ...DEFAULT_SETTINGS, quality: 'low' });
    frame();
    expect(Math.abs(boats[0]!.position.x - before[0]!.position[0]!)).toBeLessThanOrEqual(
      0.012 + 1e-8,
    );
    expect(pose()).not.toEqual(before);
  });

  it('repaints a still welcome view at the existing paused cadence and resumes animated drawing', () => {
    const { view, frame } = studio();
    const render = vi.mocked(view.scene.render);
    for (const mode of ['reduced', 'paused'] as const) {
      view.applySettings({
        ...DEFAULT_SETTINGS,
        quality: 'low',
        reducedMotion: mode === 'reduced',
      });
      view.setPaused(mode === 'paused');
      render.mockClear();
      for (let tick = 0; tick < 60; tick++) frame(1000 / 60);
      expect(render.mock.calls.length).toBeGreaterThan(3);
      expect(render.mock.calls.length).toBeLessThanOrEqual(10);
    }
    view.applySettings({ ...DEFAULT_SETTINGS, quality: 'low' });
    view.setPaused(false);
    render.mockClear();
    for (let tick = 0; tick < 60; tick++) frame(1000 / 60);
    expect(render).toHaveBeenCalledTimes(60);
  });

  it('redraws a still backdrop immediately after foreground return without treating idle time as GPU work', () => {
    const { view, frame, boats } = studio();
    view.applySettings({ ...DEFAULT_SETTINGS, quality: 'low', reducedMotion: true });
    const pose = boats.map((boat) => boat.position.asArray());
    const render = vi.mocked(view.scene.render);
    render.mockClear();
    // No engine callbacks arrive during a background minute. Runtime invalidates on return.
    view.refreshFrame();
    frame(60_000);
    expect(render).toHaveBeenCalledOnce();
    expect(boats.map((boat) => boat.position.asArray())).toEqual(pose);
    render.mockClear();
    for (let tick = 0; tick < 60; tick++) frame(1000 / 60);
    expect(render.mock.calls.length).toBeGreaterThan(3);
    expect(render.mock.calls.length).toBeLessThanOrEqual(10);
  });

  it('releases a title that fails to become ready and allows the next attempt', async () => {
    const { runtime, canvas } = runtimeStudio();
    vi.spyOn(TitleView.prototype, 'load')
      .mockRejectedValueOnce(new Error('Title readiness failed'))
      .mockResolvedValue(undefined);
    await expect(runtime.showTitle()).rejects.toThrow('Title readiness failed');
    expect(engine.scenes).toHaveLength(0);
    expect(canvas.dataset.title).toBeUndefined();
    await runtime.showTitle();
    expect(engine.scenes).toHaveLength(1);
    expect(canvas.dataset.title).toBe('true');
    runtime.dispose();
    expect(engine.scenes).toHaveLength(0);
    expect(canvas.dataset.title).toBeUndefined();
  });

  it('shares an unfinished title load instead of allocating overlapping scenes', async () => {
    const { runtime } = runtimeStudio();
    const { finish, loading } = pendingReady();
    const first = runtime.showTitle();
    const second = runtime.showTitle();
    try {
      expect(engine.scenes).toHaveLength(1);
      expect(loading).toHaveBeenCalledTimes(1);
    } finally {
      finish();
      await Promise.allSettled([first, second]);
    }
    expect(engine.scenes).toHaveLength(1);
    await runtime.showTitle();
    expect(engine.scenes).toHaveLength(1);
    runtime.dispose();
    expect(engine.scenes).toHaveLength(0);
  });

  it('uses the preferences chosen while its scene is still loading', async () => {
    const { runtime } = runtimeStudio();
    const { finish } = pendingReady();
    const preferences = vi.spyOn(TitleView.prototype, 'applySettings');
    const task = runtime.showTitle();
    const latest = { ...DEFAULT_SETTINGS, quality: 'low' as const, reducedMotion: true };
    runtime.applySettings(latest);
    finish();
    await task;
    expect(preferences).toHaveBeenLastCalledWith(latest);
    runtime.dispose();
    expect(engine.scenes).toHaveLength(0);
  });

  it('settles real scene readiness when an unfinished title is disposed', async () => {
    const { view } = studio();
    vi.spyOn(view.scene, 'whenReadyAsync').mockReturnValue(new Promise(() => {}));
    const task = view.load();
    const cancelled = expect(task).rejects.toThrow('Title loading was cancelled');
    expect(view.scene.onDisposeObservable.observers).toHaveLength(1);
    view.dispose();
    await cancelled;
    view.dispose();
    expect(engine.scenes).toHaveLength(0);
    expect(view.scene.onDisposeObservable.observers).toHaveLength(0);
  });

  it('retires an unfinished backdrop when the runtime closes without publishing it later', async () => {
    const { runtime, canvas } = runtimeStudio();
    const { finish } = pendingReady();
    const task = runtime.showTitle();
    expect(engine.scenes).toHaveLength(1);
    runtime.dispose();
    expect(engine.scenes).toHaveLength(0);
    finish();
    await task;
    expect(engine.scenes).toHaveLength(0);
    expect(canvas.dataset.title).toBeUndefined();
    await runtime.showTitle();
    expect(engine.scenes).toHaveLength(0);
  });

  it('lets the first region retire an unfinished backdrop without waiting for title readiness', async () => {
    const { runtime, canvas } = runtimeStudio();
    vi.spyOn(Scene.prototype, 'whenReadyAsync').mockReturnValue(new Promise(() => {}));
    const title = runtime.showTitle();
    const titleScene = engine.scenes[0]!;
    const scene = new Scene(engine);
    const region = {
      scene,
      load: vi.fn().mockResolvedValue(undefined),
      update: vi.fn(),
      applySettings: vi.fn(),
      activate: vi.fn(),
      setPaused: vi.fn(),
      dispose: () => scene.dispose(),
    };
    // Keep region construction out of this ownership check; load commits a real Babylon scene.
    vi.spyOn(worlds, 'World').mockImplementation(function () {
      return region as unknown as worlds.World;
    });
    await runtime.load(newGame(), () => {});
    await title;
    expect(titleScene.isDisposed).toBe(true);
    expect(scene.isDisposed).toBe(false);
    expect(engine.scenes).toEqual([scene]);
    expect(region.activate).toHaveBeenCalledOnce();
    expect(canvas.dataset.region).toBe('capernaum');
    expect(canvas.dataset.title).toBeUndefined();
    await runtime.showTitle();
    expect(engine.scenes).toEqual([scene]);
    runtime.dispose();
    expect(engine.scenes).toHaveLength(0);
  });
});
