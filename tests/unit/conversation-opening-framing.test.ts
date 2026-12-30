import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { AssetLibrary } from '../../src/scene/assets';
import { Actor } from '../../src/scene/actors/actor';
import { ConversationPresentation } from '../../src/scene/presentation/conversation';
import { frameSubject, type CameraPose } from '../../src/scene/presentation/framing';
import { World } from '../../src/scene/world';
import { PausedCadence } from '../../src/scene/presentation/cadence';
import { houseLayout } from '../../src/content/campaign/layouts';
import { newGame } from '../../src/game/types';
import { posedVertices } from '../helpers/posed-geometry';

// Intended canonical destination: tests/unit/conversation-opening-framing.test.ts.
// Only transport is replaced: the genuine importer and packed model bytes remain.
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

let engine: NullEngine,
  scene: Scene,
  library: AssetLibrary,
  serial = 0;
beforeAll(async () => {
  engine = new NullEngine({
    renderWidth: 320,
    renderHeight: 568,
    textureSize: 256,
    deterministicLockstep: false,
    lockstepMaxSteps: 4,
  });
  engine.getCaps().maxVertexUniformVectors = 1024;
  scene = new Scene(engine);
  library = new AssetLibrary(scene);
  await library.load(['miriam', 'traveler'], () => {});
}, 60_000);
afterEach(() => vi.unstubAllGlobals());
afterAll(() => {
  library.dispose();
  scene.dispose();
  engine.dispose();
});

// Genuine stable Home/Large320x568 DOM rectangle from rejected native08 last frame.
// The opacity-only entrance candidate must publish these final bounds at first paint.
const panel = { left: 10, right: 310, top: 168, bottom: 558 };
type Rect = typeof panel;
function fixture(observedCamera = false) {
  vi.stubGlobal('document', { hidden: false });
  const nav = new TransformNode('opening-nav-' + serial++, scene),
    speaker = new Actor(library.instantiate('miriam', 'opening-miriam-' + serial++)),
    listener = new Actor(library.instantiate('traveler', 'opening-traveler-' + serial++));
  speaker.root.position.set(-6, 0, 0);
  nav.position.set(-5, 0, -1);
  listener.root.parent = nav;
  const camera = new ArcRotateCamera(
    'opening-camera-' + serial++,
    -Math.PI / 2 - 0.45,
    observedCamera ? 1.015546121742352 : 0.78,
    observedCamera ? 30.13190656086474 : 33,
    observedCamera
      ? new Vector3(-6.136387532232347, -3.0941002916774467, -1.6745904671654996)
      : new Vector3(0, 0, 2),
    scene,
  );
  camera.fov = 0.7;
  camera.lowerRadiusLimit = 16;
  camera.upperRadiusLimit = 46;
  camera.lowerBetaLimit = 0.42;
  camera.upperBetaLimit = 1.32;
  scene.activeCamera = camera;
  const canvas = { clientWidth: 320, clientHeight: 568, dataset: {} } as HTMLCanvasElement,
    view = new ConversationPresentation(camera, canvas);
  // No getAbsolutePosition, getViewMatrix, posedVertices, prepare or forced world
  // matrix calls before the genuine first presentation tick and Scene.render.
  return {
    nav,
    speaker,
    listener,
    camera,
    canvas,
    view,
    dispose: () => {
      view.dispose();
      for (const actor of [speaker, listener]) if (!actor.root.isDisposed()) actor.dispose();
      if (!nav.isDisposed()) nav.dispose();
      if (!camera.isDisposed()) camera.dispose();
    },
  };
}
type Fixture = ReturnType<typeof fixture>;
function cameraState(f: Fixture) {
  return {
    alpha: f.camera.alpha,
    beta: f.camera.beta,
    radius: f.camera.radius,
    target: f.camera.target.asArray(),
    min: f.camera.lowerRadiusLimit,
    max: f.camera.upperRadiusLimit,
    betaMin: f.camera.lowerBetaLimit,
    betaMax: f.camera.upperBetaLimit,
  };
}
function navigation(f: Fixture) {
  return [f.nav, f.speaker.root, f.listener.root].map((root) => ({
    root,
    parent: root.parent,
    position: root.position.asArray(),
    scaling: root.scaling.asArray(),
    // Actor headings legitimately turn; the navigation parent's complete local pose stays fixed.
    rotation: root === f.nav ? root.rotation.asArray() : null,
  }));
}
function clock(f: Fixture) {
  return (f.view as unknown as { clock: { elapsed: number } }).clock.elapsed;
}
function render(f: Fixture, dt: number, reduced = false) {
  f.view.tick(dt, reduced);
  scene.render();
}
function wholeBodies(f: Fixture, bounds: Rect) {
  // Unit oracle ONLY, after the real tick/render. This helper force-prepares skin
  // and cannot serve as native cached-submission evidence or a pre-tick cache primer.
  for (const [actor, asset, expectedCount] of [
    [f.speaker, 'miriam', 3096],
    [f.listener, 'traveler', 3032],
  ] as const) {
    const meshes = actor.model.root.getChildMeshes().filter((mesh) => mesh.getTotalVertices());
    expect(meshes.length).toBeGreaterThan(0);
    expect(
      meshes.every((mesh) => mesh.metadata?.assetId === asset && mesh.skeleton && mesh.isEnabled()),
    ).toBe(true);
    expect(meshes.reduce((count, mesh) => count + mesh.getTotalVertices(), 0)).toBe(expectedCount);
    const vertices = posedVertices(actor.model.root);
    expect(vertices).toHaveLength(expectedCount);
    const failures = { xMin: 0, xMax: 0, yMin: 0, yMax: 0, outsidePanel: 0 };
    let checkedVertices = 0;
    for (const vertex of vertices) {
      const p = Vector3.Project(
        vertex,
        Matrix.Identity(),
        scene.getTransformMatrix(),
        f.camera.viewport.toGlobal(320, 568),
      );
      checkedVertices++;
      // The exact original five inclusive predicates, for EVERY genuine skin vertex.
      failures.xMin += Number(!(typeof p.x === 'number' && p.x >= 0));
      failures.xMax += Number(!(typeof p.x === 'number' && p.x <= 320));
      failures.yMin += Number(!(typeof p.y === 'number' && p.y >= 0));
      failures.yMax += Number(!(typeof p.y === 'number' && p.y <= 568));
      failures.outsidePanel += Number(
        !(p.x <= bounds.left || p.x >= bounds.right || p.y <= bounds.top || p.y >= bounds.bottom),
      );
    }
    expect(checkedVertices).toBe(expectedCount);
    expect(failures, asset + ' complete original five predicates').toEqual({
      xMin: 0,
      xMax: 0,
      yMin: 0,
      yMax: 0,
      outsidePanel: 0,
    });
  }
}

it.each([
  [0, false],
  [1 / 60, false],
  [0, true],
  [1 / 60, true],
] as const)(
  'fits both complete normal-opening skins on the first tick dt=%s, retained camera=%s',
  (dt, observedCamera) => {
    const f = fixture(observedCamera);
    try {
      const before = navigation(f);
      f.view.select('miriam', f.speaker, f.listener, panel);
      render(f, dt);
      wholeBodies(f, panel);
      expect(navigation(f)).toEqual(before);
      expect(clock(f)).toBe(dt);
    } finally {
      f.dispose();
    }
  },
);

it('fits a changed live panel immediately and keeps ordinary easing on subsequent anchor movement', () => {
  const f = fixture();
  try {
    f.view.select('miriam', f.speaker, f.listener, panel);
    render(f, 0);
    const before = navigation(f),
      changed = { ...panel, top: 240 },
      firstCamera = cameraState(f);
    f.view.select('miriam', f.speaker, f.listener, changed);
    render(f, 1 / 60);
    wholeBodies(f, changed);
    expect(cameraState(f)).not.toEqual(firstCamera);
    expect(navigation(f)).toEqual(before);
    const from = f.camera.target.clone();
    f.nav.position.z += 0.1; // Genuine controlled relocation, with no layout publication or cache priming.
    render(f, 1 / 60);
    const a = f.speaker.root.getAbsolutePosition(),
      b = f.listener.root.getAbsolutePosition();
    const desired = frameSubject(
      f.camera,
      320,
      568,
      a
        .add(b)
        .scale(0.5)
        .add(new Vector3(0, 0.95, 0)),
      Math.max(1.4, Vector3.Distance(a, b) * 0.5 + 0.8),
      f.camera.alpha,
      1.12,
      changed,
    );
    // A behavioral between-poses control, without mirroring the exponential implementation.
    expect(Vector3.Distance(f.camera.target, from)).toBeGreaterThan(0);
    expect(Vector3.Distance(f.camera.target, desired.target)).toBeGreaterThan(0);
    expect(Vector3.Distance(f.camera.target, desired.target)).toBeLessThan(
      Vector3.Distance(from, desired.target),
    );
    wholeBodies(f, changed);
  } finally {
    f.dispose();
  }
});

it('glides when the panel grows under a shot already being watched, and cuts for a new view size', () => {
  const f = fixture(),
    short = { ...panel, top: 268 },
    noticed = { ...panel, top: 240 };
  try {
    f.view.select('miriam', f.speaker, f.listener, short);
    for (let i = 0; i < 90; i++) render(f, 1 / 60);
    const from = f.camera.target.clone();
    // A notice takes its row in the dialogue, and the panel's top edge moves for it.
    f.view.select('miriam', f.speaker, f.listener, noticed);
    const steps: number[] = [];
    for (let i = 0; i < 120; i++) {
      const last = f.camera.target.clone();
      render(f, 1 / 60);
      steps.push(Vector3.Distance(f.camera.target, last));
    }
    const whole = Vector3.Distance(f.camera.target, from);
    expect(whole).toBeGreaterThan(0.01);
    expect(Math.max(...steps)).toBeLessThan(whole * 0.2);
    expect(steps.at(-1)).toBeLessThan(whole * 0.001);
    wholeBodies(f, noticed);

    // Turned to its side, the page is a new picture, fitted at once.
    const size = { width: f.canvas.clientWidth, height: f.canvas.clientHeight };
    Object.defineProperty(f.canvas, 'clientHeight', { value: size.height + 40, writable: true });
    f.view.select('miriam', f.speaker, f.listener, short);
    render(f, 1 / 60);
    const fitted = f.camera.target.clone();
    render(f, 1 / 60);
    expect(Vector3.Distance(f.camera.target, fitted)).toBeLessThan(whole * 0.001);
  } finally {
    f.dispose();
  }
});

it('freezes an unchanged paused view and fits changed paused layout without advancing either actor', () => {
  const f = fixture();
  try {
    f.view.select('miriam', f.speaker, f.listener, panel);
    render(f, 1 / 60);
    f.view.setPaused(true);
    const before = {
      camera: cameraState(f),
      clock: clock(f),
      poses: [f.speaker.snapshotPose(), f.listener.snapshotPose()],
      nav: navigation(f),
    };
    render(f, 0.1);
    expect({
      camera: cameraState(f),
      clock: clock(f),
      poses: [f.speaker.snapshotPose(), f.listener.snapshotPose()],
      nav: navigation(f),
    }).toEqual(before);
    const changed = { ...panel, top: 240 };
    f.view.select('miriam', f.speaker, f.listener, changed);
    render(f, 0);
    wholeBodies(f, changed);
    expect(cameraState(f)).not.toEqual(before.camera);
    expect(clock(f)).toBe(before.clock);
    expect([f.speaker.snapshotPose(), f.listener.snapshotPose()]).toEqual(before.poses);
    expect(navigation(f)).toEqual(before.nav);
  } finally {
    f.dispose();
  }
});

it.each([0, 1 / 60])(
  'retains immediate reduced opening and zero presentation clock at dt=%s',
  (dt) => {
    const f = fixture();
    try {
      const before = navigation(f);
      f.view.select('miriam', f.speaker, f.listener, panel);
      render(f, dt, true);
      wholeBodies(f, panel);
      expect(clock(f)).toBe(0);
      expect(f.canvas.dataset.conversationTime).toBe('0.00');
      expect(navigation(f)).toEqual(before);
    } finally {
      f.dispose();
    }
  },
);

it('does not fit or advance while hidden and fits the first visible zero-time tick', () => {
  const f = fixture();
  try {
    f.view.select('miriam', f.speaker, f.listener, panel);
    const before = {
      camera: cameraState(f),
      clock: clock(f),
      poses: [f.speaker.snapshotPose(), f.listener.snapshotPose()],
      nav: navigation(f),
    };
    vi.stubGlobal('document', { hidden: true });
    f.view.tick(9, false);
    expect({
      camera: cameraState(f),
      clock: clock(f),
      poses: [f.speaker.snapshotPose(), f.listener.snapshotPose()],
      nav: navigation(f),
    }).toEqual(before);
    vi.stubGlobal('document', { hidden: false });
    render(f, 0);
    wholeBodies(f, panel);
    expect(clock(f)).toBe(0);
    expect(navigation(f)).toEqual(before.nav);
  } finally {
    f.dispose();
  }
});

it.each(['disabled', 'disposed', 'nonfinite'] as const)(
  'does not fit an opening with a %s participant',
  (kind) => {
    const f = fixture();
    try {
      f.view.select('miriam', f.speaker, f.listener, panel);
      if (kind === 'disabled') f.speaker.root.setEnabled(false);
      if (kind === 'disposed') f.speaker.dispose();
      if (kind === 'nonfinite') f.speaker.root.position.x = Infinity;
      const before = cameraState(f);
      f.view.tick(1 / 60, false);
      expect(cameraState(f)).toEqual(before);
      expect(clock(f)).toBe(0);
      expect(f.canvas.dataset.conversation).toBeUndefined();
    } finally {
      f.dispose();
    }
  },
);

it('restores the exact camera limits, heading and pose bookmarks while keeping navigation roots fixed', () => {
  const f = fixture();
  try {
    const before = {
      camera: cameraState(f),
      nav: navigation(f),
      headings: [f.speaker.root.rotation.y, f.listener.root.rotation.y],
      poses: [f.speaker.snapshotPose(), f.listener.snapshotPose()],
    };
    f.view.select('miriam', f.speaker, f.listener, panel);
    render(f, 1 / 60);
    wholeBodies(f, panel);
    f.view.clear();
    expect(cameraState(f)).toEqual(before.camera);
    expect(navigation(f)).toEqual(before.nav);
    expect([f.speaker.root.rotation.y, f.listener.root.rotation.y]).toEqual(before.headings);
    expect([f.speaker.snapshotPose(), f.listener.snapshotPose()]).toEqual(before.poses);
    expect(f.view.active).toBe(false);
    expect(f.canvas.dataset.conversation).toBeUndefined();
  } finally {
    f.dispose();
  }
});

/** Actual World camera/return ordering with the same imported dialogue participants.
 * NullEngine has no DOM-backed resize: only its viewport-size boundary follows this
 * test canvas. World and ConversationPresentation still own all camera/rig writes.
 */
function returningDialogue(reduced = false) {
  const f = fixture(),
    size = { width: 568, height: 320 },
    state = newGame();
  let now = 1000;
  state.region = 'gathering-house';
  state.position = { x: f.nav.position.x, z: f.nav.position.z };
  Object.defineProperties(f.canvas, {
    clientWidth: { get: () => size.width },
    clientHeight: { get: () => size.height },
  });
  const width = vi.spyOn(engine, 'getRenderWidth').mockImplementation(() => size.width),
    height = vi.spyOn(engine, 'getRenderHeight').mockImplementation(() => size.height);
  vi.stubGlobal('performance', { now: () => now });
  f.camera.radius = houseLayout.camera.radius;
  f.camera.beta = houseLayout.camera.beta;
  f.camera.lowerRadiusLimit = houseLayout.camera.min;
  f.camera.upperRadiusLimit = houseLayout.camera.max;
  f.camera.target.setAll(0);
  const world = Object.assign(Object.create(World.prototype), {
    lookLift: 0,
    pendingTilt: 0,
    pendingZoom: 0,
    resetting: false,
    engine,
    scene,
    camera: f.camera,
    canvas: f.canvas,
    layout: houseLayout,
    state,
    position: { ...state.position },
    player: f.nav,
    actorPlayer: f.listener,
    actors: new Map([['miriam', f.speaker]]),
    conversationView: f.view,
    cameraAspectScale: 1,
    keys: new Set<string>(),
    path: [],
    routeDots: [],
    marker: { setEnabled() {} },
    boats: [],
    cutaways: [],
    occluders: [],
    destinations: [],
    dataCache: new Map(),
    stage: { setView() {}, tick() {} },
    cadence: new PausedCadence(),
    callbacks: { frame() {} },
    active: true,
    paused: false,
    reducedMotion: reduced,
    pendingRotation: 0,
    time: 0,
    lastRender: now,
    following: { due: () => false },
    // The camera fixture has no playerModel, as in camera-keyboard.test.ts;
    // unrelated traveler support is not part of this camera regression.
  }) as World;
  const internal = world as unknown as {
    cameraAspectScale: number;
    cameraReturn?: {
      from: CameraPose;
      to: CameraPose;
      t: number;
      limits?: { min: number | null; max: number | null };
    };
    time: number;
  };
  const draw = (milliseconds = 0) => {
    now += milliseconds;
    world.renderFrame();
  };
  const bounds = () => ({
    left: 10,
    right: size.width - 10,
    top: size.height === 568 ? 240 : 192,
    bottom: size.height - 10,
  });
  const reading = () => world.setConversation('miriam', bounds());
  const resize = (portrait: boolean) => {
    size.width = portrait ? 320 : 568;
    size.height = portrait ? 568 : 320;
    world.refreshFrame(false);
  };
  world.setPaused(true);
  reading();
  draw();
  return {
    f,
    world,
    internal,
    state,
    draw,
    reading,
    resize,
    bounds,
    close: () => {
      // Interface.close publishes the cleared presentation before main.syncPause resumes.
      world.setConversation();
      world.setPaused(false);
    },
    dispose: () => {
      try {
        f.dispose();
      } finally {
        width.mockRestore();
        height.mockRestore();
      }
    },
  };
}

it('returns to the resized layout after a portrait dialogue while preserving reading ownership', async () => {
  await scene.whenReadyAsync();
  const s = returningDialogue();
  try {
    const nav = navigation(s.f),
      state = structuredClone(s.state),
      originalClock = clock(s.f);
    for (const portrait of [true, false, true]) {
      s.resize(portrait);
      s.reading();
      s.draw();
      // Existing complete skins/five inclusive predicates, at their original320x568 viewport.
      if (portrait) wholeBodies(s.f, s.bounds());
      expect(s.internal.cameraAspectScale).toBe(1);
      expect(s.f.camera.lowerRadiusLimit).toBe(3);
      expect(s.f.camera.upperRadiusLimit).toBe(100);
      expect(clock(s.f)).toBe(originalClock);
      expect(navigation(s.f)).toEqual(nav);
    }
    const readingCamera = cameraState(s.f);
    s.close();
    expect(s.f.view.active).toBe(false);
    expect(cameraState(s.f)).toMatchObject({
      alpha: readingCamera.alpha,
      beta: readingCamera.beta,
      radius: readingCamera.radius,
      target: readingCamera.target,
    });
    expect(s.internal.cameraReturn?.t).toBe(0);
    // The reading source was already fitted to portrait; closing must not scale it twice.
    expect(s.internal.cameraReturn?.from.radius).toBe(readingCamera.radius);
    expect(s.internal.cameraReturn?.to.radius).toBeCloseTo(23 * 1.5975, 12);
    // The ordinary limits, resized, wait until it is back from nearer than they let it come.
    expect(s.internal.cameraReturn?.limits?.min).toBeCloseTo(16 * 1.5975, 12);
    expect(s.internal.cameraReturn?.limits?.max).toBeCloseTo(28 * 1.5975, 12);
    s.draw(699);
    expect(s.internal.cameraReturn).toBeDefined();
    s.draw(1);
    expect(s.internal.cameraReturn).toBeUndefined();
    expect(s.f.camera.lowerRadiusLimit).toBeCloseTo(16 * 1.5975, 12);
    expect(s.f.camera.upperRadiusLimit).toBeCloseTo(28 * 1.5975, 12);
    expect(s.f.camera.radius).toBeCloseTo(23 * 1.5975, 12);
    expect(s.f.camera.beta).toBe(houseLayout.camera.beta);
    expect(s.f.camera.target).toEqual(Vector3.Zero());
    expect(navigation(s.f)).toEqual(nav);
    expect(s.state).toEqual(state);
  } finally {
    s.dispose();
  }
});

it.each([100, 350])(
  'keeps the same return timeline through repeated orientation changes after %s ms',
  async (elapsed) => {
    await scene.whenReadyAsync();
    const s = returningDialogue();
    try {
      const nav = navigation(s.f),
        state = structuredClone(s.state);
      s.close();
      s.draw(elapsed);
      const r = s.internal.cameraReturn!;
      const original = {
        t: r.t,
        from: { ...r.from, target: r.from.target.clone() },
        to: { ...r.to, target: r.to.target.clone() },
        time: s.internal.time,
      };
      for (const portrait of [true, false, true, false, true]) {
        s.resize(portrait);
        s.draw();
        const scale = portrait ? 1.5975 : 1;
        expect(s.internal.cameraReturn).toBe(r);
        expect(r.t).toBe(original.t);
        expect(s.internal.time).toBe(original.time);
        expect(r.from.radius).toBeCloseTo(original.from.radius * scale, 12);
        expect(r.to.radius).toBeCloseTo(original.to.radius * scale, 12);
        expect({ ...r.from, radius: original.from.radius }).toEqual(original.from);
        expect({ ...r.to, radius: original.to.radius }).toEqual(original.to);
        expect(r.limits?.min).toBeCloseTo(16 * scale, 12);
        expect(r.limits?.max).toBeCloseTo(28 * scale, 12);
        // Wherever along the way it is, nothing holds it off its course.
        expect(s.f.camera.lowerRadiusLimit).toBeLessThanOrEqual(r.from.radius);
        expect(s.f.camera.upperRadiusLimit).toBeGreaterThanOrEqual(r.from.radius);
        expect(navigation(s.f)).toEqual(nav);
        expect(s.state).toEqual(state);
      }
      s.draw(699 - elapsed);
      expect(s.internal.cameraReturn).toBe(r);
      s.draw(1);
      expect(s.internal.cameraReturn).toBeUndefined();
      expect(s.f.camera.radius).toBeCloseTo(23 * 1.5975, 12);
      expect(s.f.camera.lowerRadiusLimit).toBeCloseTo(16 * 1.5975, 12);
      expect(s.f.camera.upperRadiusLimit).toBeCloseTo(28 * 1.5975, 12);
      expect(s.f.camera.beta).toBe(houseLayout.camera.beta);
      expect(s.f.camera.target).toEqual(Vector3.Zero());
      expect(navigation(s.f)).toEqual(nav);
      expect(s.state).toEqual(state);
    } finally {
      s.dispose();
    }
  },
);

/**
 * A talk is seen from nearer than the ordinary view may come. As it closed the view leapt back
 * to the nearest that view allows, ten meters in one frame, and hung there.
 */
it('leaves a talk without a leap, and goes home even when another begins on the way', async () => {
  await scene.whenReadyAsync();
  const s = returningDialogue();
  try {
    s.reading();
    s.draw();
    const home = { ...houseLayout.camera };
    s.close();
    const from = s.f.camera.radius;
    expect(from).toBeLessThan(home.min);
    let last = from;
    for (let shown = 0; shown < 340; shown += 20) {
      s.draw(20);
      expect(s.f.camera.radius - last, `${shown} ms`).toBeLessThan(1);
      expect(s.f.camera.radius).toBeGreaterThanOrEqual(last);
      last = s.f.camera.radius;
    }
    expect(s.internal.cameraReturn).toBeDefined();
    s.reading();
    s.draw(20);
    s.close();
    expect(s.internal.cameraReturn?.to.radius).toBeCloseTo(home.radius, 12);
    expect(s.internal.cameraReturn?.to.beta).toBeCloseTo(home.beta, 12);
    s.draw(700);
    expect(s.f.camera.radius).toBeCloseTo(home.radius, 12);
    expect(s.f.camera.lowerRadiusLimit).toBe(home.min);
    expect(s.f.camera.upperRadiusLimit).toBe(home.max);
  } finally {
    s.dispose();
  }
});

it('restores the current portrait layout immediately after reduced dialogue without a return', async () => {
  await scene.whenReadyAsync();
  const s = returningDialogue(true);
  try {
    const nav = navigation(s.f),
      state = structuredClone(s.state);
    s.resize(true);
    s.reading();
    s.draw();
    wholeBodies(s.f, s.bounds());
    expect(clock(s.f)).toBe(0);
    expect(s.internal.cameraAspectScale).toBe(1);
    s.close();
    expect(s.internal.cameraReturn).toBeUndefined();
    expect(s.f.camera.radius).toBeCloseTo(23 * 1.5975, 12);
    expect(s.f.camera.lowerRadiusLimit).toBeCloseTo(16 * 1.5975, 12);
    expect(s.f.camera.upperRadiusLimit).toBeCloseTo(28 * 1.5975, 12);
    s.draw();
    expect(s.f.camera.radius).toBeCloseTo(23 * 1.5975, 12);
    expect(navigation(s.f)).toEqual(nav);
    expect(s.state).toEqual(state);
  } finally {
    s.dispose();
  }
});

/**
 * Each page of a talk is as tall as its words. The view made room for every one afresh, and so
 * swung nearer and farther with each answer.
 */
it('holds the view still from page to page once it has made room for the tallest', async () => {
  await scene.whenReadyAsync();
  const f = fixture();
  try {
    const page = (top: number, left = panel.left) =>
      f.view.select('miriam', f.speaker, f.listener, { ...panel, top, left });
    const settle = () => {
      for (let k = 0; k < 90; k++) render(f, 1 / 30);
      return { ...cameraState(f), alpha: 0 };
    };
    const near = (a: ReturnType<typeof settle>, b: ReturnType<typeof settle>) =>
      Math.max(
        Math.abs(a.radius - b.radius),
        ...a.target.map((v, i) => Math.abs(v - b.target[i]!)),
      );
    page(400);
    const short = settle();
    page(300);
    const tall = settle();
    expect(near(short, tall)).toBeGreaterThan(0.1);
    for (const top of [400, 350, 300, 420]) {
      page(top);
      expect(near(settle(), tall), `${top}`).toBeLessThan(0.001);
    }
    // Another kind of window is another matter, and so is another talk.
    page(400, 60);
    expect(near(settle(), tall)).toBeGreaterThan(0.1);
    f.view.clear();
    page(400);
    expect(near(settle(), short)).toBeLessThan(0.001);
  } finally {
    f.dispose();
  }
});

it('cuts to a talk whole, and does not go on turning to it afterwards', async () => {
  await scene.whenReadyAsync();
  for (const alpha of [-3, -2.4, -1.2, -0.4]) {
    const f = fixture();
    try {
      f.camera.alpha = alpha;
      f.view.select('miriam', f.speaker, f.listener, panel);
      render(f, 1 / 60);
      const first = cameraState(f);
      for (let k = 0; k < 60; k++) render(f, 1 / 60);
      expect(cameraState(f).alpha, `${alpha}`).toBeCloseTo(first.alpha, 4);
      expect(cameraState(f).radius, `${alpha}`).toBeCloseTo(first.radius, 1);
    } finally {
      f.dispose();
    }
  }
});
