import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { World } from '../../src/scene/world';
import { WorkPresentation } from '../../src/scene/work';
import { workTarget } from '../../src/content/exploration/work';
import { campaignLayout, groundHeight } from '../../src/content/campaign/layouts';
import { at } from '../helpers/campaign';
import { preparedSpring } from '../helpers/galilee';
import { bindExplorationInput } from '../../src/scene/input';
import { PausedCadence } from '../../src/scene/presentation/cadence';
import { newGame } from '../../src/game/types';
import { installClassicCameraInput } from '../../src/scene/classic-camera-input';
import { PointerInfo, PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
import type { IPointerEvent } from '@babylonjs/core/Events/deviceInputEvents';
import { PointerInput } from '@babylonjs/core/DeviceInput/InputDevices/deviceEnums';

const engines: NullEngine[] = [];
const bindings: (() => void)[] = [];
afterEach(() => {
  bindings.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
  engines.splice(0).forEach((engine) => engine.dispose());
});

class ElementStub extends EventTarget {
  closest() {
    return null;
  }
}
class InputStub extends ElementStub {}
class SelectStub extends ElementStub {}
class TextareaStub extends ElementStub {}

function studio() {
  const engine = new NullEngine();
  engines.push(engine);
  const scene = new Scene(engine);
  const camera = new ArcRotateCamera(
    'Q handoff',
    -Math.PI / 2 - 0.45,
    0.8,
    24,
    new Vector3(0, 0, 2),
    scene,
  );
  camera.inertia = 0.72;
  camera.lowerBetaLimit = 0.3;
  camera.upperBetaLimit = 1.3;
  camera.lowerRadiusLimit = 10;
  camera.upperRadiusLimit = 54;
  const events = new EventTarget();
  const canvas = Object.assign(new ElementStub(), { dataset: {} });
  let now = 1000;
  vi.stubGlobal('window', events);
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('HTMLElement', ElementStub);
  vi.stubGlobal('HTMLInputElement', InputStub);
  vi.stubGlobal('HTMLSelectElement', SelectStub);
  vi.stubGlobal('HTMLTextAreaElement', TextareaStub);
  const keys = new Set<string>();
  const fixture = Object.assign(Object.create(World.prototype), {
    engine,
    scene,
    camera,
    canvas,
    state: newGame(),
    position: { x: 0, z: 0 },
    player: new TransformNode('traveler', scene),
    actors: new Map(),
    actorPlayer: { setStrideSpeed() {}, playback: { clip: 'Idle', frame: 0, action: '' } },
    keys,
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
    reducedMotion: false,
    pendingRotation: 0,
    pendingTilt: 0,
    pendingZoom: 0,
    resetting: false,
    cameraAspectScale: 1,
    time: 0,
    lastRender: now,
    following: { due: () => false },
  });
  const world = fixture as World;
  const binding = bindExplorationInput({
    scene,
    canvas: canvas as unknown as HTMLCanvasElement,
    keys,
    paused: () => fixture.paused,
    navigate() {},
    walk() {},
    nearest: () => undefined,
    resetCamera: () => world.resetCamera(),
    notice() {},
  });
  fixture.explorationInput = binding;
  bindings.push(() => {
    vi.stubGlobal('window', events);
    binding.dispose();
  });
  const key = (type: 'keydown' | 'keyup') =>
    events.dispatchEvent(
      Object.assign(new Event(type), {
        key: 'q',
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
      }),
    );
  const render = (milliseconds = 100) => {
    now += milliseconds;
    world.renderFrame();
  };
  const returning = () => {
    const to = {
      alpha: camera.alpha,
      beta: camera.beta,
      radius: camera.radius,
      target: camera.target.clone(),
    };
    const from = { ...to, alpha: -0.2, target: new Vector3(-2, 2, 4) };
    camera.alpha = from.alpha;
    camera.target.copyFrom(from.target);
    fixture.cameraReturn = { from, to, t: 0 };
  };
  const pose = () => ({ alpha: camera.alpha, beta: camera.beta, radius: camera.radius });
  const context = () => ({
    target: camera.target.clone(),
    limits: [
      camera.lowerBetaLimit,
      camera.upperBetaLimit,
      camera.lowerRadiusLimit,
      camera.upperRadiusLimit,
    ],
    inertia: camera.inertia,
  });
  return { camera, fixture, world, keys, key, render, returning, pose, context };
}

function nativeGestures(camera: ArcRotateCamera, enabled: () => boolean) {
  const scene = camera.getScene();
  installClassicCameraInput(camera, { enabled });
  camera.attachControl(true);
  const pointer = (
    type: number,
    id: number,
    x: number,
    y: number,
    button: number,
    pointerType = 'mouse',
  ) => {
    const event: IPointerEvent = {
      type: 'pointer',
      inputIndex: PointerInput.Move,
      pointerId: id,
      pointerType,
      button,
      buttons: type === PointerEventTypes.POINTERUP ? 0 : button === 2 ? 2 : 1,
      clientX: x,
      clientY: y,
      pageX: x,
      pageY: y,
      offsetX: x,
      offsetY: y,
      x,
      y,
      movementX: 0,
      movementY: 0,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      target: null,
      preventDefault() {},
    };
    scene.onPointerObservable.notifyObservers(new PointerInfo(type, event, null), type);
  };
  return {
    orbit: () => {
      pointer(PointerEventTypes.POINTERDOWN, 1, 100, 100, 2);
      pointer(PointerEventTypes.POINTERMOVE, 1, 160, 130, 2);
      pointer(PointerEventTypes.POINTERUP, 1, 160, 130, 2);
    },
    pinch: () => {
      pointer(PointerEventTypes.POINTERDOWN, 1, 100, 100, 0, 'touch');
      pointer(PointerEventTypes.POINTERDOWN, 2, 200, 100, 0, 'touch');
      pointer(PointerEventTypes.POINTERMOVE, 1, 100, 100, 0, 'touch');
      pointer(PointerEventTypes.POINTERMOVE, 1, 90, 100, 0, 'touch');
      pointer(PointerEventTypes.POINTERMOVE, 2, 210, 100, 0, 'touch');
      pointer(PointerEventTypes.POINTERUP, 1, 90, 100, 0, 'touch');
      pointer(PointerEventTypes.POINTERUP, 2, 210, 100, 0, 'touch');
    },
  };
}

function workHandoffStudio() {
  const s = studio(),
    state = at(preparedSpring(), 'channel-entry'),
    target = workTarget(state, 'channel-entry')!;
  Object.assign(s.fixture.canvas, { clientWidth: 1440, clientHeight: 900 });
  s.fixture.state = state;
  s.fixture.position = { ...state.position };
  s.fixture.player.position.set(
    state.position.x,
    groundHeight(state.region, state.position),
    state.position.z,
  );
  const work = new WorkPresentation(
    s.camera.getScene(),
    s.camera,
    s.fixture.canvas as unknown as HTMLCanvasElement,
  );
  work.setBounds({ left: 1050, right: 1440, top: 80, bottom: 900 });
  s.fixture.workView = work;
  expect(target.near).toBe(true);
  const framed = () => ({
    ...s.pose(),
    target: s.camera.target.asArray(),
    limits: s.context().limits,
    viewport: [
      s.camera.viewport.x,
      s.camera.viewport.y,
      s.camera.viewport.width,
      s.camera.viewport.height,
    ],
  });
  return { ...s, work, target, framed };
}

describe('command camera timing', () => {
  it.each([0, 300])(
    'hands an unfinished dialogue return to actual Work after %s ms without losing its fit or bookmark',
    (delay) => {
      // A direct opening supplies the actual Work frame and close bookmark. This
      // retains the same camera-return fixture used by the original timing cases.
      const control = workHandoffStudio(),
        ordinary = control.framed(),
        expected: ReturnType<typeof control.framed>[] = [];
      control.world.setWorkFocus(control.target);
      for (const dt of [0, 100, 600, 100]) {
        control.render(dt);
        expected.push(control.framed());
      }
      control.world.setWorkFocus();
      control.world.zoom(0);
      expect(control.framed()).toEqual(ordinary);

      const actual = workHandoffStudio(),
        saved = structuredClone(actual.fixture.state),
        nav = { ...actual.fixture.position },
        player = actual.fixture.player.position.clone();
      try {
        actual.returning();
        if (delay) actual.render(delay);
        expect(actual.fixture.cameraReturn).toBeDefined();
        // Home has gone on following the traveler meanwhile, as the ordinary view would.
        const home = { ...ordinary, target: actual.fixture.cameraReturn.to.target.asArray() };
        actual.world.setWorkFocus(actual.target);
        for (const [i, dt] of [0, 100, 600, 100].entries()) {
          actual.render(dt);
          expect(actual.framed()).toEqual(expected[i]);
          expect(actual.fixture.cameraReturn).toBeUndefined();
        }
        actual.world.setWorkFocus();
        actual.world.zoom(0);
        expect(actual.framed()).toEqual(home);
        expect(actual.fixture.state).toEqual(saved);
        expect(actual.fixture.position).toEqual(nav);
        expect(actual.fixture.player.position.equals(player)).toBe(true);
      } finally {
        actual.work.dispose();
        control.work.dispose();
      }
    },
  );

  /**
   * The work's own view was let go in a single frame, where a talk's is glided out of. It begins
   * from the very picture the work was seen in, which its panel had pushed to one side.
   */
  it.each([
    ['a window', false],
    // Where the ordinary view is raised above the prompts, and the work's own is not.
    ['a phone held sideways', true],
  ])('draws back from work in one movement, from the picture it was seen in: %s', (_, low) => {
    const { world, camera, fixture, work, target, render, framed } = workHandoffStudio(),
      scene = camera.getScene();
    fixture.shortLandscape = { matches: low };
    if (low) fixture.layout = campaignLayout(fixture.state.region);
    const picture = () => {
      camera.getViewMatrix(true);
      scene.updateTransformMatrix(true);
      return [new Vector3(0, 0, 0), new Vector3(3, 1, 2), new Vector3(-2, 0, 4)].map((point) =>
        Vector3.TransformCoordinates(point, scene.getTransformMatrix()),
      );
    };
    const moved = (a: Vector3[], b: Vector3[]) =>
      Math.max(...a.map((point, i) => Math.hypot(point.x - b[i]!.x, point.y - b[i]!.y)));
    try {
      const home = framed();
      world.setWorkFocus(target);
      render(0);
      // Cut to whole: the aim did not follow the rest across.
      expect(camera.target.asArray()).toEqual(work.focusPoint!.asArray());
      render(300);
      const seen = picture();
      expect(camera.targetScreenOffset.x).not.toBe(0);
      world.setWorkFocus();
      expect(moved(picture(), seen)).toBeLessThan(0.0005);
      let last = seen;
      for (let k = 0; k < 34; k++) {
        render(20);
        const now = picture();
        expect(moved(now, last), `${k}`).toBeLessThan(0.1);
        last = now;
      }
      render(20);
      if (low) expect(camera.targetScreenOffset.y).toBeGreaterThan(0);
      // The aim has already begun to follow the traveler again.
      expect({ ...framed(), target: home.target }).toEqual(home);
    } finally {
      work.dispose();
    }
  });

  it('preserves an ordinary return on an empty Work publication and retains reduced Work ownership', () => {
    const actual = workHandoffStudio();
    try {
      actual.returning();
      const pending = actual.fixture.cameraReturn,
        pose = actual.framed();
      actual.world.setWorkFocus();
      expect(actual.fixture.cameraReturn).toBe(pending);
      expect(actual.framed()).toEqual(pose);
      actual.world.zoom(0);
      const ordinary = actual.framed();
      expect(actual.fixture.cameraReturn).toBeUndefined();
      actual.fixture.reducedMotion = true;
      actual.world.setWorkFocus(actual.target);
      actual.render(0);
      const reduced = actual.framed();
      expect(reduced.target).toEqual(actual.work.focusPoint!.asArray());
      actual.render(100);
      expect(actual.framed()).toEqual(reduced);
      actual.world.setWorkFocus();
      actual.world.zoom(0);
      expect(actual.framed()).toEqual(ordinary);
    } finally {
      actual.work.dispose();
    }
  });

  it('settles Face north on a slow visible frame while keeping simulation catch-up capped', () => {
    const { camera, fixture, world, render } = studio();
    world.faceNorth();
    render(700);
    const bearing = Math.abs(((camera.alpha + Math.PI / 2) * 180) / Math.PI);
    expect(bearing).toBeLessThan(0.04);
    expect(fixture.time).toBeCloseTo(0.25, 12);
  });

  it('gives a button turn the same progress across one slow frame or normal frames', () => {
    const slow = studio();
    slow.world.rotate(1);
    slow.render(500);
    const alpha = slow.camera.alpha,
      pending = slow.fixture.pendingRotation;

    const normal = studio();
    normal.world.rotate(1);
    for (let i = 0; i < 5; i++) normal.render();
    expect(normal.camera.alpha).toBeCloseTo(alpha, 12);
    expect(normal.fixture.pendingRotation).toBeCloseTo(pending, 12);
  });

  it('glides nearer for the zoom button, counts each press, and ends exactly there', () => {
    const { camera, world, render } = studio();
    const radius = camera.radius;
    world.zoom(-1, true);
    expect(camera.radius).toBe(radius);
    render(16);
    // The first frame is a small part of the way, not the three meters at once.
    expect(radius - camera.radius).toBeGreaterThan(0);
    expect(radius - camera.radius).toBeLessThan(0.6);
    world.zoom(-1, true);
    for (let i = 0; i < 90; i++) render(16);
    expect(camera.radius).toBeCloseTo(radius - 6, 10);
    // Past the nearest view there is nothing left to give, so the way out starts at once.
    for (let i = 0; i < 40; i++) world.zoom(-1, true);
    for (let i = 0; i < 90; i++) render(16);
    const nearest = camera.radius;
    world.zoom(1, true);
    for (let i = 0; i < 90; i++) render(16);
    expect(camera.radius).toBeCloseTo(nearest + 3, 10);
  });

  it('glides back to the place’s own view, and is seen through when a window opens', () => {
    const own = studio();
    own.world.resetCamera();
    const { alpha, beta, radius } = own.pose();
    for (const interrupted of [false, true]) {
      const { camera, world, render } = studio();
      camera.alpha = alpha + 1;
      camera.beta = beta - 0.2;
      camera.radius = radius - 6;
      world.resetCamera(true);
      render(16);
      expect(Math.abs(camera.alpha - alpha)).toBeGreaterThan(0.8);
      expect(Math.abs(camera.radius - radius)).toBeGreaterThan(4.5);
      if (interrupted) world.setPaused(true);
      else for (let i = 0; i < 90; i++) render(16);
      expect(camera.alpha).toBeCloseTo(alpha, 10);
      expect(camera.beta).toBeCloseTo(beta, 10);
      expect(camera.radius).toBeCloseTo(radius, 10);
      // A turn asked for afterwards is no part of the reset: a window stops it where it is.
      world.setPaused(false);
      world.rotate(1);
      render(16);
      const turned = camera.alpha;
      world.setPaused(true);
      expect(camera.alpha).toBe(turned);
    }
  });

  it('jumps to a zoom or a reset where motion is reduced', () => {
    const { camera, fixture, world } = studio();
    fixture.reducedMotion = true;
    const radius = camera.radius;
    world.zoom(-1, true);
    expect(camera.radius).toBe(radius - 3);
    world.resetCamera(true);
    expect(camera.alpha).toBe(-Math.PI / 2 - 0.45);
  });

  /**
   * A first journey opens on a wide view that comes down to the traveler. The first step taken
   * meanwhile threw it the rest of the way, up to thirty meters, in a single frame.
   */
  it.each([200, 1600, 3000])('hurries down to a traveler who sets off after %s ms', (after) => {
    const { camera, fixture, world, render, pose, context } = studio(),
      home = pose(),
      { limits } = context();
    // Walking itself is not what is looked at here, only that they have set off.
    fixture.grid = { walkable: () => false, nearest: () => undefined };
    world.playArrival();
    for (let shown = 0; shown < after; shown += 20) render(20);
    fixture.keys.add('w');
    let last = camera.radius;
    for (let shown = 0; shown < 760; shown += 20) {
      render(20);
      expect(Math.abs(camera.radius - last), `${shown} ms`).toBeLessThan(1.7);
      last = camera.radius;
    }
    expect(pose()).toEqual(home);
    expect(context().limits).toEqual(limits);
  });

  it('finishes a conversation camera return after its visible 700ms duration', () => {
    const { camera, fixture, render, returning } = studio();
    returning();
    const to = fixture.cameraReturn.to;
    render(700);
    expect(fixture.cameraReturn).toBeUndefined();
    expect(camera.alpha).toBe(to.alpha);
    expect(camera.beta).toBe(to.beta);
    expect(camera.radius).toBe(to.radius);
    expect(camera.target).toEqual(to.target);
  });

  it('gives a camera return the same progress across one slow frame or normal frames', () => {
    const slow = studio();
    slow.returning();
    slow.render(500);
    const pose = slow.pose(),
      progress = slow.fixture.cameraReturn.t;

    const normal = studio();
    normal.returning();
    for (let i = 0; i < 5; i++) normal.render();
    expect(normal.camera.alpha).toBeCloseTo(pose.alpha, 12);
    expect(normal.camera.beta).toBeCloseTo(pose.beta, 12);
    expect(normal.camera.radius).toBeCloseTo(pose.radius, 12);
    expect(normal.fixture.cameraReturn.t).toBeCloseTo(progress, 12);
  });

  it('discards suspension time before continuing a queued compass turn', () => {
    const { camera, fixture, world, render } = studio();
    world.faceNorth();
    const alpha = camera.alpha,
      pending = fixture.pendingRotation;
    world.refreshFrame();
    render(60_000);
    expect(camera.alpha).toBe(alpha);
    expect(fixture.pendingRotation).toBe(pending);
    expect(fixture.time).toBe(0);
    render(700);
    expect(Math.abs(((camera.alpha + Math.PI / 2) * 180) / Math.PI)).toBeLessThan(0.04);
  });

  it('discards suspension time before continuing a conversation camera return', () => {
    const { fixture, world, render, returning, pose } = studio();
    returning();
    const held = pose(),
      bookmark = fixture.cameraReturn;
    world.refreshFrame();
    render(60_000);
    expect(pose()).toEqual(held);
    expect(fixture.cameraReturn).toBe(bookmark);
    expect(bookmark.t).toBe(0);
    expect(fixture.time).toBe(0);
    render(700);
    expect(fixture.cameraReturn).toBeUndefined();
  });
});

describe('Work camera motion ownership', () => {
  for (const gesture of ['orbit', 'pinch', 'button'] as const)
    for (const phase of ['queued', 'coasting'] as const)
      it('retires old ' + phase + ' ' + gesture + ' motion when actual Work frames', () => {
        const control = workHandoffStudio();
        let actualWork: WorkPresentation | undefined;
        try {
          // studio installs one global clock: finish this reference before constructing actual.
          if (phase === 'coasting') control.render();
          control.world.setWorkFocus(control.target);
          const expected: ReturnType<typeof control.framed>[] = [];
          for (const dt of [0, 100, 300, 600]) {
            control.render(dt);
            expected.push(control.framed());
          }
          const actual = workHandoffStudio();
          actualWork = actual.work;
          const gestures = nativeGestures(actual.camera, () => !actual.fixture.paused),
            initial = actual.framed();
          if (gesture === 'button') {
            actual.world.rotate(0.9);
            expect(actual.fixture.pendingRotation).toBeGreaterThan(0);
          } else {
            gestures[gesture]();
            expect(
              gesture === 'orbit'
                ? actual.camera.movement.rotationAccumulatedPixels.lengthSquared()
                : actual.camera.movement.zoomAccumulatedPixels,
            ).toBeGreaterThan(0);
          }
          if (phase === 'coasting') {
            actual.render();
            expect(actual.framed()).not.toEqual(initial);
          }
          const ordinary = actual.framed(),
            state = structuredClone(actual.fixture.state),
            position = { ...actual.fixture.position },
            player = actual.fixture.player.position.clone(),
            time = actual.fixture.time;

          // Runtime.cancelNavigation delegates to this actual World stop before Work selection.
          actual.world.stop();
          actual.world.setWorkFocus(actual.target);
          expect(actual.fixture.time).toBe(time);
          for (const [i, dt] of [0, 100, 300, 600].entries()) {
            actual.render(dt);
            expect(actual.framed()).toEqual(expected[i]);
            expect(actual.fixture.pendingRotation).toBe(0);
            expect(actual.fixture.state).toEqual(state);
            expect(actual.fixture.position).toEqual(position);
            expect(actual.fixture.player.position.equals(player)).toBe(true);
          }
          actual.world.setWorkFocus();
          actual.world.zoom(0);
          expect(actual.framed()).toEqual(ordinary);
        } finally {
          actualWork?.dispose();
          control.work.dispose();
        }
      });

  it('retains fresh Work camera input on same-target refresh and reduced re-entry', () => {
    const actual = workHandoffStudio();
    try {
      const ordinary = actual.framed();
      actual.world.setWorkFocus(actual.target);
      actual.render(0);
      const framed = actual.framed();
      actual.world.rotate(0.9);
      const pending = actual.fixture.pendingRotation;
      actual.world.setWorkFocus(actual.target);
      expect(actual.fixture.pendingRotation).toBe(pending);
      actual.render(100);
      expect(actual.camera.alpha).toBeGreaterThan(framed.alpha);
      expect(actual.camera.beta).toBe(framed.beta);
      expect(actual.camera.radius).toBe(framed.radius);
      expect(actual.framed().viewport).toEqual(framed.viewport);
      const held = actual.framed(),
        remaining = actual.fixture.pendingRotation;
      actual.world.setWorkFocus(actual.target);
      expect(actual.framed()).toEqual(held);
      expect(actual.fixture.pendingRotation).toBe(remaining);
      actual.world.setWorkFocus();
      expect(actual.fixture.pendingRotation).toBe(0);
      actual.world.zoom(0);
      expect(actual.framed()).toEqual(ordinary);

      actual.fixture.reducedMotion = true;
      actual.world.setWorkFocus(actual.target);
      actual.render(0);
      expect(actual.fixture.pendingRotation).toBe(0);
      const reduced = actual.framed();
      actual.world.rotate(0.9);
      const direct = actual.framed();
      expect(direct.alpha).toBeGreaterThan(reduced.alpha);
      actual.world.setWorkFocus(actual.target);
      actual.render(100);
      expect(actual.framed()).toEqual(direct);
    } finally {
      actual.work.dispose();
    }
  });
});

describe('explicit Work camera framing', () => {
  for (const command of ['frameWork', 'resetCamera'] as const)
    for (const gesture of ['orbit', 'pinch', 'button'] as const)
      for (const phase of ['queued', 'coasting'] as const)
        it(
          command + ' retires ' + phase + ' ' + gesture + ' motion for the actual Work frame',
          () => {
            const control = workHandoffStudio();
            let actualWork: WorkPresentation | undefined;
            try {
              // Reference completes before actual takes ownership of studio's global clock.
              control.world.setWorkFocus(control.target);
              control.render(0);
              if (phase === 'coasting') control.render();
              control.world[command]();
              const expected: ReturnType<typeof control.framed>[] = [];
              for (const dt of [0, 100, 300, 600]) {
                control.render(dt);
                expected.push(control.framed());
              }

              const actual = workHandoffStudio();
              actualWork = actual.work;
              const ordinary = actual.framed(),
                state = structuredClone(actual.fixture.state),
                nav = { ...actual.fixture.position },
                player = actual.fixture.player.position.clone();
              actual.world.setWorkFocus(actual.target);
              actual.render(0);
              const gestures = nativeGestures(actual.camera, () => !actual.fixture.paused),
                initial = actual.pose();
              if (gesture === 'button') {
                actual.world.rotate(0.9);
                expect(actual.fixture.pendingRotation).toBeGreaterThan(0);
              } else {
                gestures[gesture]();
                expect(
                  gesture === 'orbit'
                    ? actual.camera.movement.rotationAccumulatedPixels.lengthSquared()
                    : actual.camera.movement.zoomAccumulatedPixels,
                ).toBeGreaterThan(0);
              }
              if (phase === 'coasting') {
                actual.render();
                expect(actual.pose()).not.toEqual(initial);
              }
              const before = actual.framed(),
                time = actual.fixture.time;
              actual.world[command]();
              expect(actual.framed()).toEqual(before);
              expect(actual.fixture.time).toBe(time);
              for (const [i, dt] of [0, 100, 300, 600].entries()) {
                actual.render(dt);
                expect(actual.framed()).toEqual(expected[i]);
                expect(actual.fixture.state).toEqual(state);
                expect(actual.fixture.position).toEqual(nav);
                expect(actual.fixture.player.position.equals(player)).toBe(true);
              }
              expect(actual.fixture.pendingRotation).toBe(0);
              actual.world.setWorkFocus();
              actual.world.zoom(0);
              expect(actual.framed()).toEqual(ordinary);
            } finally {
              actualWork?.dispose();
              control.work.dispose();
            }
          },
        );

  it.each(['frameWork', 'resetCamera'] as const)(
    '%s keeps fresh Work input and same-target refresh usable after framing',
    (command) => {
      const actual = workHandoffStudio();
      try {
        actual.world.setWorkFocus(actual.target);
        actual.render(0);
        actual.world[command]();
        actual.render(0);
        const framed = actual.framed();
        actual.world.rotate(0.9);
        const pending = actual.fixture.pendingRotation;
        actual.world.setWorkFocus(actual.target);
        expect(actual.fixture.pendingRotation).toBe(pending);
        actual.render(100);
        expect(actual.camera.alpha).toBeGreaterThan(framed.alpha);
        expect(actual.camera.beta).toBe(framed.beta);
        expect(actual.camera.radius).toBe(framed.radius);
        expect(actual.framed().viewport).toEqual(framed.viewport);

        actual.fixture.reducedMotion = true;
        actual.world[command]();
        actual.render(0);
        expect(actual.fixture.pendingRotation).toBe(0);
        const reduced = actual.framed();
        actual.world.rotate(0.9);
        const direct = actual.framed();
        expect(direct.alpha).toBeGreaterThan(reduced.alpha);
        actual.world.setWorkFocus(actual.target);
        actual.render(100);
        expect(actual.framed()).toEqual(direct);
      } finally {
        actual.work.dispose();
      }
    },
  );

  it('leaves an ordinary return and turn untouched when Frame Work has no active target', () => {
    const actual = workHandoffStudio();
    try {
      actual.world.rotate(0.9);
      actual.returning();
      const pending = actual.fixture.pendingRotation,
        returning = actual.fixture.cameraReturn,
        pose = actual.framed();
      actual.world.frameWork();
      expect(actual.framed()).toEqual(pose);
      expect(actual.fixture.pendingRotation).toBe(pending);
      expect(actual.fixture.cameraReturn).toBe(returning);
      actual.render(100);
      expect(actual.fixture.pendingRotation).toBeGreaterThan(0);
      expect(actual.fixture.pendingRotation).toBeLessThan(pending);
      expect(actual.fixture.cameraReturn).toBe(returning);
      expect(returning.t).toBeGreaterThan(0);
      actual.fixture.workView = undefined;
      const withoutWork = actual.framed(),
        remaining = actual.fixture.pendingRotation;
      actual.world.frameWork();
      expect(actual.framed()).toEqual(withoutWork);
      expect(actual.fixture.pendingRotation).toBe(remaining);
      expect(actual.fixture.cameraReturn).toBe(returning);
    } finally {
      actual.work.dispose();
    }
  });
});

describe('Work close camera motion ownership', () => {
  for (const gesture of ['orbit', 'pinch', 'button'] as const)
    for (const phase of ['queued', 'coasting'] as const)
      it('restores the Work close bookmark after ' + phase + ' ' + gesture + ' motion', () => {
        const control = workHandoffStudio();
        let actualWork: WorkPresentation | undefined;
        try {
          // Finish the reference before actual replaces studio's global performance clock.
          control.world.setWorkFocus(control.target);
          control.render(0);
          if (phase === 'coasting') control.render();
          control.world.setWorkFocus();
          control.world.zoom(0);
          const expected: ReturnType<typeof control.framed>[] = [];
          for (const dt of [0, 100, 300, 600]) {
            control.render(dt);
            expected.push(control.framed());
          }

          const actual = workHandoffStudio();
          actualWork = actual.work;
          const ordinary = actual.framed(),
            state = structuredClone(actual.fixture.state),
            nav = { ...actual.fixture.position },
            player = actual.fixture.player.position.clone();
          actual.world.setWorkFocus(actual.target);
          actual.render(0);
          const gestures = nativeGestures(actual.camera, () => !actual.fixture.paused),
            initial = actual.pose();
          if (gesture === 'button') {
            actual.world.rotate(0.9);
            expect(actual.fixture.pendingRotation).toBeGreaterThan(0);
          } else {
            gestures[gesture]();
            expect(
              gesture === 'orbit'
                ? actual.camera.movement.rotationAccumulatedPixels.lengthSquared()
                : actual.camera.movement.zoomAccumulatedPixels,
            ).toBeGreaterThan(0);
          }
          if (phase === 'coasting') {
            actual.render();
            expect(actual.pose()).not.toEqual(initial);
          }
          const time = actual.fixture.time;
          actual.world.setWorkFocus();
          actual.world.zoom(0);
          expect(actual.framed()).toEqual(ordinary);
          expect(actual.fixture.time).toBe(time);
          for (const [i, dt] of [0, 100, 300, 600].entries()) {
            actual.render(dt);
            expect(actual.framed()).toEqual(expected[i]);
            expect(actual.fixture.state).toEqual(state);
            expect(actual.fixture.position).toEqual(nav);
            expect(actual.fixture.player.position.equals(player)).toBe(true);
          }
          expect(actual.fixture.pendingRotation).toBe(0);
        } finally {
          actualWork?.dispose();
          control.work.dispose();
        }
      });

  it.each([false, true])(
    'accepts a fresh ordinary camera step after Work closes with reduced motion %s',
    (reduced) => {
      const control = workHandoffStudio();
      let actualWork: WorkPresentation | undefined;
      try {
        control.fixture.reducedMotion = reduced;
        control.world.rotate(0.9);
        // The step and the way home are taken together, so they are compared once both are done.
        for (let k = 0; k < 20; k++) control.render(100);
        const expected = control.pose(),
          { limits } = control.context();

        const actual = workHandoffStudio();
        actualWork = actual.work;
        actual.fixture.reducedMotion = reduced;
        actual.world.setWorkFocus(actual.target);
        actual.render(0);
        actual.world.rotate(0.9);
        actual.world.setWorkFocus(actual.target);
        actual.world.setWorkFocus();
        const before = actual.camera.radius;
        actual.world.rotate(0.9);
        actual.render(20);
        if (!reduced) expect(Math.abs(actual.camera.radius - before)).toBeLessThan(1);
        for (let k = 0; k < 20; k++) actual.render(100);
        const { alpha, beta, radius } = actual.pose();
        expect(alpha).toBeCloseTo(expected.alpha, 3);
        expect(beta).toBeCloseTo(expected.beta, 10);
        expect(radius).toBeCloseTo(expected.radius, 10);
        expect(actual.context().limits).toEqual(limits);
      } finally {
        actualWork?.dispose();
        control.work.dispose();
      }
    },
  );

  it.each(['inactive', 'absent'] as const)(
    'preserves an ordinary return and turn on an empty %s Work publication',
    (kind) => {
      const actual = workHandoffStudio();
      try {
        if (kind === 'absent') actual.fixture.workView = undefined;
        actual.world.rotate(0.9);
        actual.returning();
        const before = actual.framed(),
          pending = actual.fixture.pendingRotation,
          returning = actual.fixture.cameraReturn;
        actual.world.setWorkFocus();
        expect(actual.framed()).toEqual(before);
        expect(actual.fixture.pendingRotation).toBe(pending);
        expect(actual.fixture.cameraReturn).toBe(returning);
        actual.render(100);
        expect(actual.fixture.pendingRotation).toBeGreaterThan(0);
        expect(actual.fixture.pendingRotation).toBeLessThan(pending);
        expect(actual.fixture.cameraReturn).toBe(returning);
        expect(returning.t).toBeGreaterThan(0);
      } finally {
        actual.work.dispose();
      }
    },
  );
});

describe('keyboard camera ownership', () => {
  it('keeps active motion through resize but discards suspension time on foreground return', () => {
    const { camera, world, key, render } = studio();
    const initial = camera.alpha;
    key('keydown');
    render();
    world.refreshFrame(false);
    render();
    expect(camera.alpha).toBeCloseTo(initial + 0.16, 12);
    world.refreshFrame();
    const held = camera.alpha;
    render(60_000);
    expect(camera.alpha).toBe(held);
    render();
    expect(camera.alpha).toBeCloseTo(held + 0.08, 12);
  });

  it('keeps the Q rotation rate and stops rotating after keyup', () => {
    const { camera, key, render, context } = studio();
    const initial = camera.alpha;
    const originalContext = context();
    key('keydown');
    for (let frame = 0; frame < 10; frame++) {
      render();
      expect(context()).toEqual(originalContext);
    }
    expect(camera.alpha).toBeCloseTo(initial + 0.8, 12);
    key('keyup');
    const released = camera.alpha;
    for (let frame = 0; frame < 4; frame++) {
      render();
      expect(camera.alpha).toBe(released);
      expect(context()).toEqual(originalContext);
    }
  });

  it('rejects paused Q and accepts a fresh press after resume', () => {
    const { camera, world, keys, key, render, context } = studio();
    const originalContext = context();
    world.setPaused(true);
    const paused = camera.alpha;
    key('keydown');
    render(250);
    expect(keys.has('q')).toBe(false);
    expect(camera.alpha).toBe(paused);
    expect(context()).toEqual(originalContext);
    key('keyup');
    world.setPaused(false);
    key('keydown');
    render();
    expect(camera.alpha).toBeGreaterThan(paused);
    expect(context()).toEqual(originalContext);
  });

  /**
   * Turned, tilted or drawn by hand on its way home, the view was thrown the rest of the way at
   * once: twenty meters, for a wheel rolled just after a talk.
   */
  it.each([
    ['a held key', 'key', { alpha: 0.24, beta: 0, radius: 0 }],
    ['the wheel or a drag', 'hand', { alpha: 0.1, beta: 0.06, radius: 24 * 0.2 }],
    ['the buttons', 'buttons', { alpha: 0.3, beta: 0, radius: 3 }],
  ] as const)('adds %s to a way home, and leaps nowhere', (_, how, given) => {
    const { camera, fixture, world, key, render, pose, context } = studio(),
      home = pose(),
      { limits } = context();
    const away = { ...home, alpha: home.alpha + 0.4, beta: 1.12, radius: 9 };
    (world as unknown as { glideHome(from: typeof away & { target: Vector3 }): void }).glideHome({
      ...away,
      target: new Vector3(3, 1, -2),
    });
    let last = pose();
    const smooth = (most: number) => {
      const now = pose();
      expect(Math.abs(now.radius - last.radius)).toBeLessThan(most);
      expect(Math.abs(now.alpha - last.alpha)).toBeLessThan(0.12);
      expect(Math.abs(now.beta - last.beta)).toBeLessThan(0.08);
      last = now;
    };
    for (let k = 0; k < 10; k++) {
      render(20);
      smooth(1);
    }
    if (how === 'key') key('keydown');
    if (how === 'buttons') {
      world.rotate(1);
      world.zoom(1, true);
    }
    for (let k = 0; k < 3; k++) {
      if (how === 'hand') {
        camera.alpha += given.alpha / 3;
        camera.beta += given.beta / 3;
        // The wheel's own step is a share of the distance, however near it is given.
        camera.radius *= 1.2 ** (1 / 3);
        last = pose();
      }
      render(100);
      smooth(5);
    }
    if (how === 'key') key('keyup');
    expect(fixture.cameraReturn).toBeDefined();
    for (let k = 0; k < 15; k++) render(100);
    expect(fixture.cameraReturn).toBeUndefined();
    expect(camera.alpha).toBeCloseTo(home.alpha + given.alpha, 3);
    expect(camera.beta).toBeCloseTo(home.beta + given.beta, 10);
    expect(camera.radius).toBeCloseTo(home.radius + given.radius, 2);
    expect(context().limits).toEqual(limits);
  });

  it('draws a view nearer from the first moment of its way home', () => {
    const { camera, world, render, pose } = studio(),
      home = pose();
    (world as unknown as { glideHome(from: typeof home & { target: Vector3 }): void }).glideHome({
      ...home,
      radius: 9,
      target: new Vector3(3, 1, -2),
    });
    // As the camera does with what the wheel asks of it: within whatever limits stand then.
    camera.radius = Math.max(9 * 0.8, camera.lowerRadiusLimit!);
    for (let k = 0; k < 10; k++) render(100);
    expect(camera.radius).toBeCloseTo(home.radius * 0.8, 10);
  });

  it('keeps a view drawn too far on its way home within the ordinary limits', () => {
    const { camera, world, render, pose, context } = studio(),
      home = pose(),
      { limits } = context();
    (world as unknown as { glideHome(from: typeof home & { target: Vector3 }): void }).glideHome({
      ...home,
      radius: 9,
      target: new Vector3(3, 1, -2),
    });
    for (let k = 0; k < 40; k++) {
      const before = camera.radius;
      render(20);
      expect(camera.radius - before).toBeLessThan(6);
      if (k > 4 && k < 20) camera.radius = Math.min(camera.radius + 4, 54);
    }
    expect(camera.radius).toBeCloseTo(54, 10);
    expect(context().limits).toEqual(limits);
  });

  it('cancels an unfinished button rotation before the first Q frame', () => {
    const actual = studio();
    const originalContext = actual.context();
    actual.world.rotate(1);
    actual.key('keydown');
    actual.render();
    const actualFirst = actual.pose();
    expect(actual.fixture.pendingRotation).toBe(0);
    expect(actual.context()).toEqual(originalContext);
    actual.key('keyup');
    actual.render();
    expect(actual.pose()).toEqual(actualFirst);

    const control = studio();
    control.key('keydown');
    control.render();
    expect(actualFirst).toEqual(control.pose());
    expect(control.context()).toEqual(originalContext);
  });

  it('turns a returning view under held Q only as time passes', () => {
    const { fixture, key, render, returning } = studio();
    returning();
    const bookmark = fixture.cameraReturn,
      home = bookmark.to.alpha;
    key('keydown');
    render(0);
    expect(fixture.cameraReturn).toBe(bookmark);
    expect(bookmark.to.alpha).toBe(home);
    render();
    render(0);
    expect(fixture.cameraReturn).toBe(bookmark);
    expect(bookmark.to.alpha).toBeCloseTo(home + 0.08, 10);
  });

  it('lets a return and button rotation continue without held Q', () => {
    const { fixture, world, render, returning, camera } = studio();
    returning();
    const bookmark = fixture.cameraReturn;
    const initial = camera.alpha;
    world.rotate(1);
    // Start a fresh return while the existing button step remains queued.
    returning();
    render();
    expect(fixture.cameraReturn).not.toBeUndefined();
    expect(fixture.cameraReturn).not.toBe(bookmark);
    expect(fixture.cameraReturn.t).toBeGreaterThan(0);
    expect(fixture.pendingRotation).toBeGreaterThan(0);
    expect(fixture.pendingRotation).toBeLessThan(0.3);
    expect(camera.alpha).not.toBe(initial);
  });
});

describe('reading camera ownership', () => {
  for (const gesture of ['orbit', 'pinch', 'button'] as const)
    for (const phase of ['queued', 'coasting'] as const)
      it(
        'stops ' + phase + ' ' + gesture + ' motion at the current pose when reading begins',
        () => {
          const { camera, fixture, world, render, pose, context } = studio();
          const gestures = nativeGestures(camera, () => !fixture.paused);
          const initial = pose();
          if (gesture === 'button') {
            world.rotate(1);
            expect(fixture.pendingRotation).toBeGreaterThan(0);
          } else {
            gestures[gesture]();
            expect(
              gesture === 'orbit'
                ? camera.movement.rotationAccumulatedPixels.lengthSquared()
                : camera.movement.zoomAccumulatedPixels,
            ).toBeGreaterThan(0);
          }
          if (phase === 'coasting') {
            render();
            expect(pose()).not.toEqual(initial);
          }
          const before = pose();
          const originalContext = context();
          world.setPaused(true);
          expect(pose()).toEqual(before);
          for (let frame = 0; frame < 12; frame++) {
            render(250);
            expect(pose()).toEqual(before);
            expect(context()).toEqual(originalContext);
          }
          world.setPaused(false);
          for (let frame = 0; frame < 4; frame++) {
            render();
            expect(pose()).toEqual(before);
            expect(context()).toEqual(originalContext);
          }
        },
      );

  for (const gesture of ['orbit', 'pinch'] as const)
    it('accepts a fresh native ' + gesture + ' after reading without resuming old input', () => {
      const { camera, fixture, world, render, pose, context } = studio();
      const gestures = nativeGestures(camera, () => !fixture.paused);
      gestures[gesture]();
      render();
      const before = pose();
      const originalContext = context();
      world.setPaused(true);
      gestures[gesture]();
      render(250);
      expect(pose()).toEqual(before);
      world.setPaused(false);
      render();
      expect(pose()).toEqual(before);
      gestures[gesture]();
      render();
      if (gesture === 'orbit') {
        expect(camera.alpha).not.toBe(before.alpha);
        expect(camera.beta).not.toBe(before.beta);
        expect(camera.radius).toBe(before.radius);
      } else {
        expect(camera.radius).toBeLessThan(before.radius);
        expect(camera.alpha).toBe(before.alpha);
        expect(camera.beta).toBe(before.beta);
      }
      expect(context()).toEqual(originalContext);
    });
});
