/** How long a finger rests on a control before its menu opens: the world's own long press. */
export const HOLD_MS = 500;
/** A finger that strays this far, in CSS pixels, was a drag or a scroll and not a hold. */
const STRAY = 8;

interface HoldControl extends EventTarget {
  readonly isConnected: boolean;
  hasAttribute(name: string): boolean;
}

/**
 * A finger held on a control opens what a right-click on it would, as a long press on the
 * world does: a phone has no other way to a control's second option. The release that follows
 * is neither a tap on the control nor a choice from the menu now under the finger; the next
 * touch is the choice.
 */
export function touchHold(
  control: HoldControl,
  open: (x: number, y: number) => void,
  root: EventTarget = document,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: { id: number; x: number; y: number } | undefined;
  let held = false;
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    start = undefined;
  };
  const down = (event: Event) => {
    const e = event as PointerEvent;
    cancel();
    if (e.pointerType !== 'touch' || !e.isPrimary || control.hasAttribute('disabled')) return;
    start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      const at = start;
      cancel();
      if (!at || !control.isConnected || control.hasAttribute('disabled')) return;
      held = true;
      open(at.x, at.y);
    }, HOLD_MS);
  };
  const move = (event: Event) => {
    const e = event as PointerEvent;
    if (start?.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) > STRAY)
      cancel();
  };
  const up = (event: Event) => {
    if (start?.id === (event as PointerEvent).pointerId) cancel();
  };
  // A fresh touch anywhere is a new intention, whether or not the hold's release made a click.
  const fresh = () => {
    held = false;
  };
  const click = (event: Event) => {
    // Keyboard activation has no pointer behind it and is never the release of a hold.
    if (!held || (event as MouseEvent).detail === 0) return;
    held = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  control.addEventListener('pointerdown', down);
  control.addEventListener('pointermove', move);
  control.addEventListener('pointerup', up);
  control.addEventListener('pointercancel', up);
  control.addEventListener('pointerleave', up);
  root.addEventListener('pointerdown', fresh, true);
  root.addEventListener('click', click, true);
  return () => {
    cancel();
    control.removeEventListener('pointerdown', down);
    control.removeEventListener('pointermove', move);
    control.removeEventListener('pointerup', up);
    control.removeEventListener('pointercancel', up);
    control.removeEventListener('pointerleave', up);
    root.removeEventListener('pointerdown', fresh, true);
    root.removeEventListener('click', click, true);
  };
}
