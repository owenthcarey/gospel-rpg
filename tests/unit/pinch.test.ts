import { expect, it, vi } from 'vitest';
import { bindPinch } from '../../src/scene/pinch';

/** The world's canvas, as far as its listeners go: no page is needed to hear an event. */
const surface = () => new EventTarget() as unknown as HTMLElement;
const gesture = (type: string, scale?: number) =>
  Object.assign(new Event(type, { cancelable: true }), { scale });
const wheel = (deltaY: number, ctrlKey = false) =>
  Object.assign(new Event('wheel', { cancelable: true }), { deltaY, ctrlKey });

it('a pinch sent as a Ctrl wheel moves the camera, and a plain wheel is left to the camera', () => {
  const canvas = surface();
  const steps: number[] = [];
  const unbind = bindPinch(canvas, (step) => steps.push(step));
  // The camera's own wheel input is bound later, and must not answer the pinch as well.
  const camera = vi.fn();
  canvas.addEventListener('wheel', camera);
  // Spreading the fingers to twice the width comes as small turns adding up to about -69.
  const turns = Array.from({ length: 10 }, () => wheel((-100 * Math.LN2) / 10, true));
  for (const turn of turns) canvas.dispatchEvent(turn);
  expect(turns.every((turn) => turn.defaultPrevented)).toBe(true);
  expect(camera).not.toHaveBeenCalled();
  expect(steps).toHaveLength(10);
  expect(steps.reduce((sum, step) => sum + step, 0)).toBeCloseTo(-4);
  // A real wheel notch with Ctrl held is one bounded step, not half the camera's range.
  canvas.dispatchEvent(wheel(120, true));
  expect(steps.at(-1)).toBe(1.5);
  canvas.dispatchEvent(Object.assign(wheel(-3, true), { deltaMode: 1 }));
  expect(steps.at(-1)).toBe(-1.5);
  // A plain turn of the wheel is the camera's, and the page's answer to it is not declined.
  const turn = wheel(-120);
  canvas.dispatchEvent(turn);
  expect(turn.defaultPrevented).toBe(false);
  expect(camera).toHaveBeenCalledTimes(1);
  expect(steps).toHaveLength(12);
  unbind();
  const after = wheel(-12, true);
  canvas.dispatchEvent(after);
  expect(after.defaultPrevented).toBe(false);
  expect(steps).toHaveLength(12);
});

it('a pinch sent as a gesture moves the camera by how far the fingers spread', () => {
  const canvas = surface();
  const steps: number[] = [];
  bindPinch(canvas, (step) => steps.push(step));
  const start = gesture('gesturestart', 1);
  canvas.dispatchEvent(start);
  expect(start.defaultPrevented).toBe(true);
  // Spreading to twice the width, in two moves, draws the camera in four steps in all.
  const first = gesture('gesturechange', Math.SQRT2);
  canvas.dispatchEvent(first);
  canvas.dispatchEvent(gesture('gesturechange', 2));
  expect(first.defaultPrevented).toBe(true);
  expect(steps).toHaveLength(2);
  expect(steps[0]).toBeCloseTo(-2);
  expect(steps[0]! + steps[1]!).toBeCloseTo(-4);
  canvas.dispatchEvent(gesture('gestureend', 2));
  // A new pinch starts from its own first spread, and closing the fingers draws back.
  canvas.dispatchEvent(gesture('gesturestart', 1));
  canvas.dispatchEvent(gesture('gesturechange', 0.5));
  expect(steps.at(-1)).toBeCloseTo(4);
  // A gesture that says nothing of its spread moves nothing.
  canvas.dispatchEvent(gesture('gesturechange'));
  canvas.dispatchEvent(gesture('gesturechange', 0));
  canvas.dispatchEvent(gesture('gesturechange', Number.NaN));
  expect(steps).toHaveLength(3);
});
