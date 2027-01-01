import { TapGesture } from '../game/gestures';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
import type { Scene } from '@babylonjs/core/scene';
import type { Point } from '../game/types';
import { gameKey } from '../game/keys';
export interface ScreenClick {
  x: number;
  y: number;
}
export interface ExplorationInputBinding {
  dispose: () => void;
  clear: () => void;
  cancelTap: () => void;
}
export interface ExplorationInput {
  scene: Scene;
  canvas: HTMLCanvasElement;
  keys: Set<string>;
  paused: () => boolean;
  navigate: (id: string, click?: ScreenClick) => void;
  /** `shore` is a click on the water beside land, which walks to the bank or quietly not at all. */
  walk: (point: Point, click?: ScreenClick, shore?: boolean) => void;
  /** Reach for whatever living thing is under a tap; true when the tap has been answered. */
  touch?: (click: ScreenClick, within?: number) => boolean;
  nearest: () => string | undefined;
  resetCamera: () => void;
  manualMove?: () => void;
  notice: (message: string) => void;
}
const movementKeys = new Set([
  'w',
  'a',
  's',
  'd',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
]);
const explorationKeys = new Set([...movementKeys, 'q', 'e', 'r']);
/** Every listener/observer installed here has a matching region-disposal cleanup. */
export function bindExplorationInput(input: ExplorationInput): ExplorationInputBinding {
  const { keys, canvas, scene } = input;
  const gesture = new TapGesture();
  /** Whether the player has gone from control to control with Tab since the mouse was last used. */
  let tabbing = false;
  const byMouse = () => (tabbing = false);
  const down = (event: KeyboardEvent) => {
    if (event.key === 'Tab') tabbing = true;
    // Walking answers to where a key sits, so it is the same on every keyboard.
    const key = gameKey(event);
    if (
      input.paused() ||
      event.defaultPrevented ||
      event.isComposing ||
      !explorationKeys.has(key) ||
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    const control =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>('button,a,summary')
        : null;
    // Nothing on the frame answers a letter: after a window is closed the player walks on,
    // though its tab still holds the focus. A focused control keeps the arrows, but for a menu's
    // tab, or the satchel beside the world, that the mouse has left the focus on.
    const arrows = !tabbing && !!control?.closest('.toolbar, .beside-world');
    if (
      control &&
      ((key.startsWith('arrow') && !arrows) || !control.closest('#hud, .beside-world'))
    )
      return;
    event.preventDefault();
    if (movementKeys.has(key)) input.manualMove?.();
    keys.add(key);
    if (key === 'e' && !event.repeat) {
      const nearest = input.nearest();
      if (nearest) input.navigate(nearest);
      else
        input.notice(
          'Move closer to a person or place to interact, or choose a destination in the map.',
        );
    }
    if (key === 'r' && !event.repeat) input.resetCamera();
  };
  const up = (event: KeyboardEvent) => keys.delete(gameKey(event));
  const clear = () => {
    keys.clear();
    gesture.clear();
  };
  const context = (event: Event) => event.preventDefault();
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', clear);
  window.addEventListener('pointerdown', byMouse, true);
  canvas.addEventListener('contextmenu', context);
  const pointerDown = (e: PointerEvent) => {
    // Keep the scroll button available for orbiting instead of browser autoscroll.
    if (e.button === 1) e.preventDefault();
    if (input.paused()) {
      clear();
      return;
    }
    gesture.down(e.pointerId, e.clientX, e.clientY, e.button);
  };
  const pointerMove = (e: PointerEvent) => gesture.move(e.pointerId, e.clientX, e.clientY);
  const pointerUp = (e: PointerEvent) => {
    if (input.paused()) clear();
    else gesture.up(e.pointerId, e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerdown', pointerDown, true);
  window.addEventListener('pointermove', pointerMove, true);
  window.addEventListener('pointerup', pointerUp, true);
  window.addEventListener('pointercancel', clear, true);
  const pointer = scene.onPointerObservable.add((info) => {
    if (input.paused() || info.type !== PointerEventTypes.POINTERTAP || info.event.button !== 0)
      return;
    if (!gesture.consume((info.event as PointerEvent).pointerId)) return;
    const pick = info.pickInfo;
    const id = pick?.pickedMesh?.metadata?.interactionId as string | undefined;
    const click = { x: info.event.clientX, y: info.event.clientY };
    if (pick?.hit && id) input.navigate(id, click);
    else if (input.touch?.(click, pick?.hit ? pick.distance : undefined)) return;
    else if (pick?.hit && pick.pickedPoint && pick.pickedMesh?.metadata?.ground)
      input.walk(
        { x: pick.pickedPoint.x, z: pick.pickedPoint.z },
        click,
        pick.pickedMesh.metadata.shore === true,
      );
  });
  const dispose = () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', clear);
    window.removeEventListener('pointerdown', byMouse, true);
    canvas.removeEventListener('contextmenu', context);
    canvas.removeEventListener('pointerdown', pointerDown, true);
    window.removeEventListener('pointermove', pointerMove, true);
    window.removeEventListener('pointerup', pointerUp, true);
    window.removeEventListener('pointercancel', clear, true);
    scene.onPointerObservable.remove(pointer);
    clear();
  };
  return { dispose, clear, cancelTap: () => gesture.reject() };
}
