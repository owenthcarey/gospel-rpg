import { afterEach, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PickingInfo } from '@babylonjs/core/Collisions/pickingInfo';
import { PointerInfo, PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
import { bindExplorationInput } from '../../src/scene/input';

afterEach(() => vi.unstubAllGlobals());

it('cancels canonical taps without clearing movement keys and accepts a fresh gesture', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const floor = new Mesh('ground', scene);
  floor.metadata = { ground: true };
  const pick = new PickingInfo();
  pick.hit = true;
  pick.pickedMesh = floor;
  pick.pickedPoint = new Vector3(4, 0, 7);
  const surface = new EventTarget();
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  const keys = new Set(['w']);
  const walk = vi.fn();
  const binding = bindExplorationInput({
    scene,
    canvas: surface as HTMLCanvasElement,
    keys,
    paused: () => false,
    navigate: vi.fn(),
    walk,
    nearest: () => undefined,
    resetCamera: vi.fn(),
    notice: vi.fn(),
  });
  const pointer = (type: string, pointerId: number) =>
    Object.assign(new Event(type), { pointerId, clientX: 10, clientY: 10, button: 0 });
  const down = (id: number) => surface.dispatchEvent(pointer('pointerdown', id));
  const up = (id: number) => {
    const event = pointer('pointerup', id);
    events.dispatchEvent(event);
    scene.onPointerObservable.notifyObservers(
      new PointerInfo(PointerEventTypes.POINTERTAP, event as unknown as PointerInfo['event'], pick),
    );
  };
  try {
    down(1);
    binding.cancelTap();
    down(2);
    up(1);
    up(2);
    expect(walk).not.toHaveBeenCalled();
    expect(keys).toEqual(new Set(['w']));
    down(3);
    up(3);
    expect(walk).toHaveBeenCalledExactlyOnceWith({ x: 4, z: 7 }, { x: 10, y: 10 }, false);
    down(4);
    binding.clear();
    up(4);
    expect(walk).toHaveBeenCalledTimes(1);
    expect(keys.size).toBe(0);
    keys.add('w');
    down(5);
    binding.dispose();
    up(5);
    down(6);
    up(6);
    expect(walk).toHaveBeenCalledTimes(1);
    expect(keys.size).toBe(0);
  } finally {
    binding.dispose();
    engine.dispose();
  }
});

it('offers a tap to whatever living thing is under it before walking, and never ahead of a place', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const floor = new Mesh('ground', scene);
  floor.metadata = { ground: true };
  const door = new Mesh('door', scene);
  door.metadata = { interactionId: 'door' };
  const hit = (mesh: Mesh, distance: number) => {
    const pick = new PickingInfo();
    pick.hit = true;
    pick.pickedMesh = mesh;
    pick.pickedPoint = new Vector3(4, 0, 7);
    pick.distance = distance;
    return pick;
  };
  const surface = new EventTarget();
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  const walk = vi.fn();
  const navigate = vi.fn();
  let animal = true;
  const touch = vi.fn(() => animal);
  const binding = bindExplorationInput({
    scene,
    canvas: surface as HTMLCanvasElement,
    keys: new Set(),
    paused: () => false,
    navigate,
    walk,
    touch,
    nearest: () => undefined,
    resetCamera: vi.fn(),
    notice: vi.fn(),
  });
  let id = 0;
  const tap = (pick: PickingInfo) => {
    id++;
    const at = { pointerId: id, clientX: 10, clientY: 10, button: 0 };
    surface.dispatchEvent(Object.assign(new Event('pointerdown'), at));
    const event = Object.assign(new Event('pointerup'), at);
    events.dispatchEvent(event);
    scene.onPointerObservable.notifyObservers(
      new PointerInfo(PointerEventTypes.POINTERTAP, event as unknown as PointerInfo['event'], pick),
    );
  };
  try {
    tap(hit(floor, 12));
    expect(touch).toHaveBeenCalledExactlyOnceWith({ x: 10, y: 10 }, 12);
    expect(walk).not.toHaveBeenCalled();
    // Nothing living there: the same tap walks.
    animal = false;
    tap(hit(floor, 12));
    expect(walk).toHaveBeenCalledExactlyOnceWith({ x: 4, z: 7 }, { x: 10, y: 10 }, false);
    // A place under the pointer keeps its own action.
    animal = true;
    tap(hit(door, 5));
    expect(navigate).toHaveBeenCalledExactlyOnceWith('door', { x: 10, y: 10 });
    expect(touch).toHaveBeenCalledTimes(2);
    // An animal seen against open sky has no ground behind it to measure against.
    tap(new PickingInfo());
    expect(touch).toHaveBeenLastCalledWith({ x: 10, y: 10 }, undefined);
    expect(walk).toHaveBeenCalledTimes(1);
  } finally {
    binding.dispose();
    engine.dispose();
  }
});

class ControlBoundary extends EventTarget {
  constructor(
    private interactive = false,
    private hud = false,
    readonly dataset: { action?: string; value?: string } = {},
  ) {
    super();
  }
  closest(selector: string) {
    if (selector === 'button,a,summary') return this.interactive ? this : null;
    if (selector === '#hud, .beside-world') return this.hud ? this : null;
    if (selector === '.toolbar, .beside-world')
      return this.dataset.action === 'journal' ? this : null;
    return null;
  }
}
class InputBoundary extends ControlBoundary {}
class SelectBoundary extends ControlBoundary {}
class TextareaBoundary extends ControlBoundary {}

function keyboardStudio(paused = false) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  vi.stubGlobal('HTMLElement', ControlBoundary);
  vi.stubGlobal('HTMLInputElement', InputBoundary);
  vi.stubGlobal('HTMLSelectElement', SelectBoundary);
  vi.stubGlobal('HTMLTextAreaElement', TextareaBoundary);
  const keys = new Set<string>();
  const manualMove = vi.fn();
  const navigate = vi.fn();
  const resetCamera = vi.fn();
  const binding = bindExplorationInput({
    scene,
    canvas: new ControlBoundary() as unknown as HTMLCanvasElement,
    keys,
    paused: () => paused,
    navigate,
    manualMove,
    walk: vi.fn(),
    nearest: () => 'simon',
    resetCamera,
    notice: vi.fn(),
  });
  const send = (
    key: string,
    target: ControlBoundary,
    options: { type?: string; prevented?: boolean; ctrlKey?: boolean; isComposing?: boolean } = {},
  ) => {
    const { type = 'keydown', prevented, ...modifiers } = options;
    const event = Object.assign(new Event(type, { cancelable: true }), {
      key,
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      ...modifiers,
    });
    Object.defineProperty(event, 'target', { value: target });
    if (prevented) event.preventDefault();
    events.dispatchEvent(event);
    return event;
  };
  const dispose = () => {
    binding.dispose();
    engine.dispose();
  };
  return { keys, manualMove, navigate, resetCamera, send, dispose };
}

it.each([
  'rotate-left',
  'navigate',
  'follow-story',
  'route-resume',
  'quick-action',
  'cancel-navigation',
  // A closed window gives the focus back to its tab, and the player walks on from there.
  'journal',
  'objective-toggle',
])(
  'keeps the letter controls available on the frame’s %s button without taking its own keys',
  (action) => {
    const { keys, manualMove, navigate, resetCamera, send, dispose } = keyboardStudio();
    const control = new ControlBoundary(true, true, { action });
    try {
      for (const key of ['w', 'a', 's', 'd', 'q', 'e', 'r'])
        expect(send(key, control).defaultPrevented).toBe(true);
      expect(keys).toEqual(new Set(['w', 'a', 's', 'd', 'q', 'e', 'r']));
      expect(manualMove).toHaveBeenCalledTimes(4);
      expect(navigate).toHaveBeenCalledExactlyOnceWith('simon');
      expect(resetCamera).toHaveBeenCalledTimes(1);
      // A menu's tab has no use for the arrows until the player goes about the frame with Tab.
      expect(send('ArrowUp', control).defaultPrevented).toBe(action === 'journal');
      expect(keys.delete('arrowup')).toBe(action === 'journal');
      send('Tab', control);
      for (const key of ['ArrowUp', 'Enter', ' '])
        expect(send(key, control).defaultPrevented).toBe(false);
      expect(keys.has('arrowup')).toBe(false);
      send('w', control, { type: 'keyup' });
      expect(keys.has('w')).toBe(false);
    } finally {
      dispose();
    }
  },
);

it('leaves physical commands inside reading overlays and paused HUD controls with their owners', () => {
  for (const paused of [false, true]) {
    const { keys, manualMove, navigate, resetCamera, send, dispose } = keyboardStudio(paused);
    try {
      const controls = [
        new ControlBoundary(true, false, { action: 'navigate' }),
        new ControlBoundary(true, false, { action: 'quick-action' }),
      ];
      if (paused)
        for (const action of ['journal', 'objective-toggle', 'route-resume'])
          controls.push(new ControlBoundary(true, true, { action }));
      for (const control of controls)
        for (const key of ['w', 'q', 'r', 'e', 'ArrowUp'])
          expect(send(key, control).defaultPrevented).toBe(false);
      expect(keys.size).toBe(0);
      expect(manualMove).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(resetCamera).not.toHaveBeenCalled();
    } finally {
      dispose();
    }
  }
});

it('leaves reading controls, context options, typing and reserved key events to their owners', () => {
  const { keys, manualMove, navigate, resetCamera, send, dispose } = keyboardStudio();
  try {
    for (const control of [
      new ControlBoundary(true),
      new InputBoundary(),
      new SelectBoundary(),
      new TextareaBoundary(),
    ]) {
      for (const key of ['w', 'q', 'r', 'e', 'ArrowUp'])
        expect(send(key, control).defaultPrevented).toBe(false);
    }
    const world = new ControlBoundary(true, true);
    send('w', world, { prevented: true });
    send('q', world, { ctrlKey: true });
    send('e', world, { isComposing: true });
    expect(send('j', world).defaultPrevented).toBe(false);
    expect(keys.size).toBe(0);
    expect(manualMove).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(resetCamera).not.toHaveBeenCalled();
  } finally {
    dispose();
  }
});

it('walks toward the bank from a click on shore water, marked so it can go unanswered', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const lake = new Mesh('lake', scene);
  lake.metadata = { ground: true, waterPresentation: true, shore: true };
  const pick = new PickingInfo();
  pick.hit = true;
  pick.pickedMesh = lake;
  pick.pickedPoint = new Vector3(12, -0.18, 3);
  const surface = new EventTarget();
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  const walk = vi.fn();
  const binding = bindExplorationInput({
    scene,
    canvas: surface as HTMLCanvasElement,
    keys: new Set(),
    paused: () => false,
    navigate: vi.fn(),
    walk,
    nearest: () => undefined,
    resetCamera: vi.fn(),
    notice: vi.fn(),
  });
  try {
    const pointer = (type: string) =>
      Object.assign(new Event(type), { pointerId: 1, clientX: 10, clientY: 10, button: 0 });
    surface.dispatchEvent(pointer('pointerdown'));
    const event = pointer('pointerup');
    events.dispatchEvent(event);
    scene.onPointerObservable.notifyObservers(
      new PointerInfo(PointerEventTypes.POINTERTAP, event as unknown as PointerInfo['event'], pick),
    );
    expect(walk).toHaveBeenCalledExactlyOnceWith({ x: 12, z: 3 }, { x: 10, y: 10 }, true);
  } finally {
    binding.dispose();
    engine.dispose();
  }
});
