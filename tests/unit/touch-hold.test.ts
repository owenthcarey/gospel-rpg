import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, touchHold } from '../../src/ui/touch-hold';

const control = (disabled = false) =>
  Object.assign(new EventTarget(), {
    isConnected: true,
    hasAttribute: (name: string) => disabled && name === 'disabled',
  });
const pointer = (type: string, at: { x: number; y: number }, extra: object = {}) =>
  Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    pointerType: 'touch',
    isPrimary: true,
    pointerId: 1,
    clientX: at.x,
    clientY: at.y,
    ...extra,
  });
const click = (detail = 1) =>
  Object.assign(new Event('click', { bubbles: true, cancelable: true }), { detail });

describe('a finger held on a control', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens its menu where it rests after the world’s own half second, and once', () => {
    const orb = control(),
      root = new EventTarget(),
      opened: number[][] = [];
    touchHold(orb, (x, y) => opened.push([x, y]), root);
    orb.dispatchEvent(pointer('pointerdown', { x: 40, y: 60 }));
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(opened).toEqual([]);
    // A few pixels of tremor is still a hold.
    orb.dispatchEvent(pointer('pointermove', { x: 44, y: 63 }));
    vi.advanceTimersByTime(1);
    expect(opened).toEqual([[40, 60]]);
    vi.advanceTimersByTime(5000);
    expect(opened).toHaveLength(1);
    expect(HOLD_MS).toBe(500);
  });

  it('takes the release for neither a tap on the control nor a choice from the menu', () => {
    const orb = control(),
      root = new EventTarget(),
      taps: string[] = [];
    touchHold(orb, () => taps.push('menu'), root);
    root.addEventListener('click', () => taps.push('tap'));
    root.dispatchEvent(pointer('pointerdown', { x: 40, y: 60 }));
    orb.dispatchEvent(pointer('pointerdown', { x: 40, y: 60 }));
    vi.advanceTimersByTime(HOLD_MS);
    orb.dispatchEvent(pointer('pointerup', { x: 40, y: 60 }));
    const release = click();
    root.dispatchEvent(release);
    expect(taps).toEqual(['menu']);
    expect(release.defaultPrevented).toBe(true);
    // The next touch is the choice, and it goes through.
    root.dispatchEvent(pointer('pointerdown', { x: 50, y: 90 }));
    root.dispatchEvent(click());
    expect(taps).toEqual(['menu', 'tap']);
  });

  it('lets the next tap through when the release made no click at all', () => {
    const orb = control(),
      root = new EventTarget(),
      taps: string[] = [];
    touchHold(orb, () => taps.push('menu'), root);
    root.addEventListener('click', () => taps.push('tap'));
    orb.dispatchEvent(pointer('pointerdown', { x: 40, y: 60 }));
    vi.advanceTimersByTime(HOLD_MS);
    // The finger slid off before lifting: no click followed. A fresh touch is a new intention.
    root.dispatchEvent(pointer('pointerdown', { x: 50, y: 90 }));
    root.dispatchEvent(click());
    expect(taps).toEqual(['menu', 'tap']);
  });

  it('leaves the keyboard’s activation alone', () => {
    const orb = control(),
      root = new EventTarget(),
      taps: string[] = [];
    touchHold(orb, () => taps.push('menu'), root);
    root.addEventListener('click', () => taps.push('tap'));
    orb.dispatchEvent(pointer('pointerdown', { x: 40, y: 60 }));
    vi.advanceTimersByTime(HOLD_MS);
    root.dispatchEvent(click(0));
    expect(taps).toEqual(['menu', 'tap']);
  });

  it.each([
    [
      'a quick tap',
      (orb: EventTarget) => orb.dispatchEvent(pointer('pointerup', { x: 40, y: 60 })),
    ],
    ['a drag', (orb: EventTarget) => orb.dispatchEvent(pointer('pointermove', { x: 40, y: 75 }))],
    [
      'a finger that leaves',
      (orb: EventTarget) => orb.dispatchEvent(pointer('pointerleave', { x: 90, y: 60 })),
    ],
    [
      'a cancelled touch',
      (orb: EventTarget) => orb.dispatchEvent(pointer('pointercancel', { x: 40, y: 60 })),
    ],
  ])('opens nothing for %s, and takes no click for it', (_name, end) => {
    const orb = control(),
      root = new EventTarget(),
      taps: string[] = [];
    touchHold(orb, () => taps.push('menu'), root);
    root.addEventListener('click', () => taps.push('tap'));
    orb.dispatchEvent(pointer('pointerdown', { x: 40, y: 60 }));
    vi.advanceTimersByTime(200);
    end(orb);
    vi.advanceTimersByTime(2000);
    root.dispatchEvent(click());
    expect(taps).toEqual(['tap']);
  });

  it('answers a finger only: not a mouse, a second finger or a disabled control', () => {
    const opened: string[] = [];
    const orb = control(),
      root = new EventTarget();
    touchHold(orb, () => opened.push('orb'), root);
    orb.dispatchEvent(pointer('pointerdown', { x: 1, y: 1 }, { pointerType: 'mouse' }));
    vi.advanceTimersByTime(HOLD_MS);
    orb.dispatchEvent(pointer('pointerdown', { x: 1, y: 1 }, { isPrimary: false, pointerId: 2 }));
    vi.advanceTimersByTime(HOLD_MS);
    const off = control(true);
    touchHold(off, () => opened.push('disabled'), root);
    off.dispatchEvent(pointer('pointerdown', { x: 1, y: 1 }));
    vi.advanceTimersByTime(HOLD_MS);
    expect(opened).toEqual([]);
  });

  it('opens nothing once released, or once the control has left the page', () => {
    const opened: string[] = [];
    const orb = control(),
      root = new EventTarget();
    const release = touchHold(orb, () => opened.push('orb'), root);
    orb.dispatchEvent(pointer('pointerdown', { x: 1, y: 1 }));
    release();
    vi.advanceTimersByTime(HOLD_MS);
    orb.dispatchEvent(pointer('pointerdown', { x: 1, y: 1 }));
    vi.advanceTimersByTime(HOLD_MS);
    const gone = control();
    touchHold(gone, () => opened.push('gone'), root);
    gone.dispatchEvent(pointer('pointerdown', { x: 1, y: 1 }));
    gone.isConnected = false;
    vi.advanceTimersByTime(HOLD_MS);
    expect(opened).toEqual([]);
  });
});
